-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0007
-- Nomes dos membros da equipe para exibir "quem fez" no histórico e nos
-- aceites, sem expor e-mail nem demais dados do perfil.
-- =============================================================================

create or replace function public.nomes_usuarios(p_academia_id uuid, p_ids uuid[])
returns table (id uuid, nome text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, coalesce(nullif(p.nome, ''), 'Usuário')
  from public.perfis p
  where p.id = any (p_ids)
    and public.tem_permissao(p_academia_id, 'alunos.ver')
    and exists (select 1 from public.usuarios_funcoes uf where uf.usuario_id = p.id and uf.academia_id = p_academia_id)
$$;

revoke execute on function public.nomes_usuarios(uuid, uuid[]) from public, anon;
grant execute on function public.nomes_usuarios(uuid, uuid[]) to authenticated;
