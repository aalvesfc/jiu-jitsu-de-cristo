-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0014
-- Consolidação de segurança: nenhuma tabela aceita mais escrita direta do
-- papel "authenticated". Toda gravação passa por funções security definer que
-- validam a permissão (_exigir), os campos permitidos e registram auditoria.
--
-- Tabelas revisadas (antes com política de INSERT/UPDATE/ALL):
--   alunos_observacoes        -> aluno_observacao_adicionar
--   academias                 -> configuracoes_salvar_academia
--   configuracoes_academia    -> configuracoes_salvar_academia / _formulario
--   faixas                    -> faixa_salvar
--   documentos_legais_versoes -> documento_nova_versao (já existia) / documento_editar_rascunho
--   perfis                    -> perfil_atualizar_proprio
--   usuarios_funcoes          -> usuario_definir_acesso (endurecida)
--   usuarios_permissoes       -> usuario_definir_acesso (endurecida)
-- Storage: o bucket público academia-marca perde as políticas de envio (a logo
-- é fixa no sistema e não é alterada pelo painel).
--
-- Nada é apagado: só políticas e privilégios mudam. Leituras continuam iguais.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Interno: o usuário logado é Administrador (função ativa) da academia?
-- -----------------------------------------------------------------------------

create or replace function public._eh_administrador(p_academia_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (select 1 from public.perfis p where p.id = auth.uid() and p.ativo)
    and exists (
      select 1
      from public.usuarios_funcoes uf
      join public.funcoes f on f.id = uf.funcao_id and f.codigo = 'administrador'
      where uf.usuario_id = auth.uid() and uf.academia_id = p_academia_id and uf.ativo
    )
$$;

-- -----------------------------------------------------------------------------
-- 1. Observações internas do aluno
-- -----------------------------------------------------------------------------

create or replace function public.aluno_observacao_adicionar(p_aluno_id uuid, p_texto text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_texto text := btrim(coalesce(p_texto, ''));
  v_id uuid;
begin
  select * into a from public.alunos where id = p_aluno_id;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.observacoes');
  if a.anonimizado_em is not null then
    raise exception 'Cadastro anonimizado: não aceita novas observações.' using errcode = 'P0001';
  end if;
  if char_length(v_texto) not between 1 and 2000 then
    raise exception 'Escreva a observação (até 2000 caracteres).' using errcode = 'P0001';
  end if;
  insert into public.alunos_observacoes (aluno_id, academia_id, texto, criado_por)
  values (a.id, a.academia_id, v_texto, auth.uid())
  returning id into v_id;
  -- O texto não vai para a auditoria (pode conter informação sensível).
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (a.academia_id, auth.uid(), 'aluno.observacao_adicionada', 'alunos_observacoes', v_id,
    jsonb_build_object('aluno_id', a.id));
  return v_id;
end
$$;

-- -----------------------------------------------------------------------------
-- 2. Dados da academia (academias + contato em configuracoes_academia)
-- -----------------------------------------------------------------------------

create or replace function public.configuracoes_salvar_academia(p_academia_id uuid, p_dados jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := btrim(coalesce(p_dados ->> 'nome', ''));
  v_abrev text := btrim(coalesce(p_dados ->> 'nome_abreviado', ''));
begin
  perform public._exigir(p_academia_id, 'configuracoes.gerenciar');
  if char_length(v_nome) not between 3 and 160 then
    raise exception 'Informe o nome da academia.' using errcode = 'P0001';
  end if;
  if char_length(v_abrev) not between 2 and 40 then
    raise exception 'Informe o nome abreviado.' using errcode = 'P0001';
  end if;

  update public.academias set nome = v_nome, nome_abreviado = v_abrev, atualizado_em = now()
  where id = p_academia_id;

  update public.configuracoes_academia set
    telefone = nullif(btrim(p_dados ->> 'telefone'), ''),
    email = nullif(btrim(p_dados ->> 'email'), ''),
    cep = nullif(btrim(p_dados ->> 'cep'), ''),
    logradouro = left(nullif(btrim(p_dados ->> 'logradouro'), ''), 160),
    numero = left(nullif(btrim(p_dados ->> 'numero'), ''), 20),
    complemento = left(nullif(btrim(p_dados ->> 'complemento'), ''), 80),
    bairro = left(nullif(btrim(p_dados ->> 'bairro'), ''), 80),
    cidade = left(nullif(btrim(p_dados ->> 'cidade'), ''), 80),
    estado = nullif(upper(btrim(p_dados ->> 'estado')), ''),
    atualizado_por = auth.uid()
  where academia_id = p_academia_id;

  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), 'configuracoes.academia_alterada', 'academias', p_academia_id, '{}'::jsonb);
end
$$;

-- -----------------------------------------------------------------------------
-- 3. Formulário público
-- -----------------------------------------------------------------------------

create or replace function public.configuracoes_salvar_formulario(
  p_academia_id uuid,
  p_inscricoes_abertas boolean,
  p_mensagem_boas_vindas text,
  p_mensagem_confirmacao text,
  p_campos_opcionais jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campos jsonb;
begin
  perform public._exigir(p_academia_id, 'configuracoes.gerenciar');
  -- Só as chaves conhecidas, sempre booleanas.
  select coalesce(jsonb_object_agg(k, coalesce((p_campos_opcionais ->> k)::boolean, true)), '{}'::jsonb)
  into v_campos
  from unnest(array['sexo', 'cpf', 'email', 'endereco', 'peso_altura']) k;

  update public.configuracoes_academia set
    inscricoes_abertas = coalesce(p_inscricoes_abertas, false),
    mensagem_boas_vindas = btrim(coalesce(p_mensagem_boas_vindas, '')),
    mensagem_confirmacao = btrim(coalesce(p_mensagem_confirmacao, '')),
    campos_opcionais = v_campos,
    atualizado_por = auth.uid()
  where academia_id = p_academia_id;

  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), 'configuracoes.formulario_alterado', 'configuracoes_academia', p_academia_id,
    jsonb_build_object('inscricoes_abertas', coalesce(p_inscricoes_abertas, false), 'campos_opcionais', v_campos));
end
$$;

-- -----------------------------------------------------------------------------
-- 4. Faixas (limite de graus e ativação)
-- -----------------------------------------------------------------------------

create or replace function public.faixa_salvar(p_faixa_id uuid, p_max_graus int, p_ativa boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.faixas%rowtype;
begin
  select * into f from public.faixas where id = p_faixa_id;
  if f.id is null then raise exception 'Faixa não encontrada.' using errcode = 'P0001'; end if;
  perform public._exigir(f.academia_id, 'configuracoes.gerenciar');
  if p_max_graus is null or p_max_graus not between 0 and 10 then
    raise exception 'O limite de graus vai de 0 a 10.' using errcode = 'P0001';
  end if;
  -- O gatilho validar_max_graus_faixa continua impedindo limite abaixo dos graus já registrados.
  update public.faixas set max_graus = p_max_graus, ativa = coalesce(p_ativa, f.ativa) where id = f.id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (f.academia_id, auth.uid(), 'configuracoes.faixa_alterada', 'faixas', f.id,
    jsonb_build_object('max_graus', p_max_graus, 'ativa', coalesce(p_ativa, f.ativa)));
end
$$;

-- -----------------------------------------------------------------------------
-- 5. Documentos legais: edição de rascunho (versão aprovada é imutável)
-- -----------------------------------------------------------------------------

create or replace function public.documento_editar_rascunho(p_versao_id uuid, p_titulo text, p_conteudo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.documentos_legais_versoes%rowtype;
begin
  select * into v from public.documentos_legais_versoes where id = p_versao_id for update;
  if v.id is null then raise exception 'Versão não encontrada.' using errcode = 'P0001'; end if;
  perform public._exigir(v.academia_id, 'documentos_legais.gerenciar');
  if v.status <> 'rascunho' then
    raise exception 'Somente rascunhos podem ser editados.' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_titulo, ''))) not between 3 and 200
     or char_length(btrim(coalesce(p_conteudo, ''))) not between 10 and 50000 then
    raise exception 'Informe o título e o texto do documento.' using errcode = 'P0001';
  end if;
  update public.documentos_legais_versoes set titulo = btrim(p_titulo), conteudo = btrim(p_conteudo)
  where id = v.id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (v.academia_id, auth.uid(), 'documento.rascunho_editado', 'documentos_legais_versoes', v.id,
    jsonb_build_object('versao', v.versao));
end
$$;

-- -----------------------------------------------------------------------------
-- 6. Perfil próprio (nome e telefone)
-- -----------------------------------------------------------------------------

create or replace function public.perfil_atualizar_proprio(p_academia_id uuid, p_nome text, p_telefone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := btrim(coalesce(p_nome, ''));
  v_tel text := nullif(btrim(coalesce(p_telefone, '')), '');
begin
  if auth.uid() is null or not public.eh_membro_academia(p_academia_id) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if char_length(v_nome) not between 3 and 120 then
    raise exception 'Informe seu nome completo.' using errcode = 'P0001';
  end if;
  update public.perfis set nome = v_nome, telefone = v_tel where id = auth.uid();
  -- Sem os valores: a auditoria registra só que houve alteração.
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), 'usuario.perfil_alterado', 'perfis', auth.uid(), '{}'::jsonb);
end
$$;

-- -----------------------------------------------------------------------------
-- 7. Acessos: sem elevação de privilégio
--   * funções e permissões desconhecidas ou indisponíveis são recusadas;
--   * financeiro.* não é concedido individualmente (exclusivo do Administrador);
--   * quem não é Administrador não concede a função Administrador, não mexe no
--     acesso de um Administrador e não concede o que ele mesmo não tem.
-- -----------------------------------------------------------------------------

create or replace function public.usuario_definir_acesso(
  p_academia_id uuid, p_usuario_id uuid, p_funcoes text[], p_extras text[], p_revogadas text[], p_ativo boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_funcoes text[] := coalesce(p_funcoes, '{}');
  v_extras text[] := coalesce(p_extras, '{}');
  v_revogadas text[] := coalesce(p_revogadas, '{}');
  v_admin boolean;
  v_codigo text;
begin
  perform public._exigir(p_academia_id, 'usuarios.gerenciar');
  if p_usuario_id is null or p_ativo is null then
    raise exception 'Dados inválidos.' using errcode = 'P0001';
  end if;
  if p_usuario_id = auth.uid() and not p_ativo then
    raise exception 'Você não pode desativar o próprio acesso.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.perfis where id = p_usuario_id) then
    raise exception 'Usuário não encontrado.' using errcode = 'P0001';
  end if;

  select c into v_codigo from unnest(v_funcoes) c
  where not exists (select 1 from public.funcoes f where f.codigo = c) limit 1;
  if v_codigo is not null then
    raise exception 'Função desconhecida.' using errcode = 'P0001';
  end if;
  -- Conceder exige permissão disponível; revogar aceita qualquer permissão existente.
  select x.c into v_codigo from (
    select c from unnest(v_extras) c
    where not exists (select 1 from public.permissoes pe where pe.codigo = c and pe.disponivel)
    union all
    select c from unnest(v_revogadas) c
    where not exists (select 1 from public.permissoes pe where pe.codigo = c)
  ) x limit 1;
  if v_codigo is not null then
    raise exception 'Permissão desconhecida ou indisponível.' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(v_extras) c where c like 'financeiro.%') then
    raise exception 'O financeiro é exclusivo do Administrador e não é concedido individualmente.' using errcode = 'P0001';
  end if;

  v_admin := public._eh_administrador(p_academia_id);
  if not v_admin then
    if 'administrador' = any (v_funcoes) then
      raise exception 'Somente um Administrador pode conceder a função Administrador.' using errcode = '42501';
    end if;
    if exists (
      select 1 from public.usuarios_funcoes uf
      join public.funcoes f on f.id = uf.funcao_id and f.codigo = 'administrador'
      where uf.usuario_id = p_usuario_id and uf.academia_id = p_academia_id and uf.ativo
    ) then
      raise exception 'Somente um Administrador pode alterar o acesso de outro Administrador.' using errcode = '42501';
    end if;
    if exists (
      select 1 from public.funcoes f
      join public.funcoes_permissoes fp on fp.funcao_id = f.id
      join public.permissoes pe on pe.id = fp.permissao_id
      where f.codigo = any (v_funcoes) and not public.tem_permissao(p_academia_id, pe.codigo)
    ) or exists (
      select 1 from unnest(v_extras) c where not public.tem_permissao(p_academia_id, c)
    ) then
      raise exception 'Você não pode conceder permissões que não possui.' using errcode = '42501';
    end if;
  end if;

  -- Funções: ativa as escolhidas, desativa as demais.
  insert into public.usuarios_funcoes (usuario_id, academia_id, funcao_id, ativo, criado_por)
  select p_usuario_id, p_academia_id, f.id, p_ativo, auth.uid()
  from public.funcoes f where f.codigo = any (v_funcoes)
  on conflict (usuario_id, academia_id, funcao_id) do update set ativo = excluded.ativo;
  update public.usuarios_funcoes uf set ativo = false
  from public.funcoes f
  where f.id = uf.funcao_id and uf.usuario_id = p_usuario_id and uf.academia_id = p_academia_id
    and (not (f.codigo = any (v_funcoes)) or not p_ativo) and uf.ativo;

  delete from public.usuarios_permissoes where usuario_id = p_usuario_id and academia_id = p_academia_id;
  insert into public.usuarios_permissoes (usuario_id, academia_id, permissao_id, concedida, criado_por)
  select p_usuario_id, p_academia_id, pe.id, true, auth.uid()
  from public.permissoes pe where pe.codigo = any (v_extras);
  insert into public.usuarios_permissoes (usuario_id, academia_id, permissao_id, concedida, criado_por)
  select p_usuario_id, p_academia_id, pe.id, false, auth.uid()
  from public.permissoes pe where pe.codigo = any (v_revogadas)
  on conflict (usuario_id, academia_id, permissao_id) do nothing;

  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), 'usuario.acesso_alterado', 'perfis', p_usuario_id,
    jsonb_build_object('funcoes', to_jsonb(v_funcoes), 'ativo', p_ativo,
      'extras', to_jsonb(v_extras), 'revogadas', to_jsonb(v_revogadas)));
end
$$;

-- -----------------------------------------------------------------------------
-- 8. registrar_auditoria: só as ações que a aplicação registra por fora das
--    funções (visualizações e exportações). Evita registros forjados.
-- -----------------------------------------------------------------------------

create or replace function public.registrar_auditoria(
  p_academia_id uuid, p_acao text, p_entidade text, p_entidade_id uuid, p_detalhes jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_membro_academia(p_academia_id) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_acao is null or p_acao not in (
    'alunos.exportacao', 'alunos.exportacao_completa', 'professores.exportacao',
    'documento.visualizado', 'saude.visualizada', 'professor.documento_visualizado',
    'usuario.senha_alterada', 'usuario.convidado', 'usuario.convite_reenviado'
  ) then
    raise exception 'Ação de auditoria não permitida.' using errcode = 'P0001';
  end if;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), p_acao, left(p_entidade, 60), p_entidade_id,
          coalesce(p_detalhes, '{}'::jsonb));
end
$$;

-- -----------------------------------------------------------------------------
-- 9. Retirar a escrita direta (políticas e privilégios)
-- -----------------------------------------------------------------------------

drop policy if exists alunos_observacoes_inserir on public.alunos_observacoes;
revoke insert on public.alunos_observacoes from authenticated;

drop policy if exists academias_editar on public.academias;
revoke update on public.academias from authenticated;

drop policy if exists configuracoes_editar on public.configuracoes_academia;
revoke update on public.configuracoes_academia from authenticated;

drop policy if exists faixas_editar on public.faixas;
revoke update on public.faixas from authenticated;

drop policy if exists documentos_versoes_criar on public.documentos_legais_versoes;
drop policy if exists documentos_versoes_editar on public.documentos_legais_versoes;
revoke insert, update on public.documentos_legais_versoes from authenticated;

drop policy if exists perfis_editar_proprio on public.perfis;
revoke update on public.perfis from authenticated;

-- Gestor continua LENDO os acessos da equipe (necessário para a política
-- perfis_gestor e para a tela), mas não grava mais direto.
drop policy if exists usuarios_funcoes_gestor on public.usuarios_funcoes;
create policy usuarios_funcoes_gestor_ler on public.usuarios_funcoes for select to authenticated
  using (public.tem_permissao(academia_id, 'usuarios.gerenciar'));
revoke insert, update, delete on public.usuarios_funcoes from authenticated;

drop policy if exists usuarios_permissoes_gestor on public.usuarios_permissoes;
create policy usuarios_permissoes_gestor_ler on public.usuarios_permissoes for select to authenticated
  using (public.tem_permissao(academia_id, 'usuarios.gerenciar'));
revoke insert, update, delete on public.usuarios_permissoes from authenticated;

-- Privilégios por coluna concedidos antes também saem (revoke na tabela não os remove).
do $$
declare
  r record;
begin
  for r in
    select table_name, column_name, privilege_type
    from information_schema.column_privileges
    where table_schema = 'public' and grantee = 'authenticated'
      and privilege_type in ('INSERT', 'UPDATE')
  loop
    execute format('revoke %s (%I) on public.%I from authenticated', r.privilege_type, r.column_name, r.table_name);
  end loop;
end
$$;

-- Storage: a logo é fixa; ninguém envia arquivos ao bucket público pelo painel.
drop policy if exists academia_marca_enviar on storage.objects;
drop policy if exists academia_marca_atualizar on storage.objects;

-- -----------------------------------------------------------------------------
-- 10. Execução
-- -----------------------------------------------------------------------------

revoke execute on function
  public._eh_administrador(uuid),
  public.aluno_observacao_adicionar(uuid, text),
  public.configuracoes_salvar_academia(uuid, jsonb),
  public.configuracoes_salvar_formulario(uuid, boolean, text, text, jsonb),
  public.faixa_salvar(uuid, int, boolean),
  public.documento_editar_rascunho(uuid, text, text),
  public.perfil_atualizar_proprio(uuid, text, text)
from public, anon;

grant execute on function
  public.aluno_observacao_adicionar(uuid, text),
  public.configuracoes_salvar_academia(uuid, jsonb),
  public.configuracoes_salvar_formulario(uuid, boolean, text, text, jsonb),
  public.faixa_salvar(uuid, int, boolean),
  public.documento_editar_rascunho(uuid, text, text),
  public.perfil_atualizar_proprio(uuid, text, text)
to authenticated;
