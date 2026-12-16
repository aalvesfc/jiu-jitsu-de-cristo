-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0005
-- Storage: documentos e fotos de alunos em bucket PRIVADO (acesso só por URL
-- assinada e temporária); logo da academia em bucket público.
-- Caminho dos arquivos de alunos: {academia_id}/{aluno_id}/{arquivo}
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('alunos-documentos', 'alunos-documentos', false, 10485760,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('academia-marca', 'academia-marca', true, 2097152,
    array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public._storage_academia(p_nome text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return split_part(p_nome, '/', 1)::uuid;
exception when others then
  return null;
end
$$;
grant execute on function public._storage_academia(text) to authenticated;

create policy alunos_documentos_ler on storage.objects for select to authenticated
  using (bucket_id = 'alunos-documentos'
    and (public.tem_permissao(public._storage_academia(name), 'alunos.documentos.ver')
         or public.tem_permissao(public._storage_academia(name), 'alunos.ver') and name like '%/foto-%'));

create policy alunos_documentos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'alunos-documentos'
    and (public.tem_permissao(public._storage_academia(name), 'alunos.documentos.enviar')
         or public.tem_permissao(public._storage_academia(name), 'alunos.editar') and name like '%/foto-%'));

create policy alunos_documentos_remover on storage.objects for delete to authenticated
  using (bucket_id = 'alunos-documentos'
    and public.tem_permissao(public._storage_academia(name), 'alunos.documentos.enviar'));

create policy academia_marca_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'academia-marca'
    and public.tem_permissao(public._storage_academia(name), 'configuracoes.gerenciar'));

create policy academia_marca_atualizar on storage.objects for update to authenticated
  using (bucket_id = 'academia-marca'
    and public.tem_permissao(public._storage_academia(name), 'configuracoes.gerenciar'));

-- Foto do aluno
create or replace function public.aluno_definir_foto(p_aluno_id uuid, p_storage_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
begin
  select * into a from public.alunos where id = p_aluno_id for update;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.editar');
  if p_storage_path is not null
     and p_storage_path not like a.academia_id::text || '/' || a.id::text || '/foto-%' then
    raise exception 'Caminho de arquivo inválido.' using errcode = 'P0001';
  end if;
  update public.alunos set foto_path = p_storage_path, atualizado_por = auth.uid() where id = p_aluno_id;
  perform public._historico(p_aluno_id, a.academia_id, 'foto',
    case when p_storage_path is null then 'Foto removida.' else 'Foto atualizada.' end, '{}'::jsonb);
  return a.foto_path;
end
$$;
revoke execute on function public.aluno_definir_foto(uuid, text) from public, anon;
grant execute on function public.aluno_definir_foto(uuid, text) to authenticated;
