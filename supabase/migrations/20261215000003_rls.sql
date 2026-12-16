-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0003
-- Row Level Security: negação por padrão. "anon" não tem acesso a nenhuma
-- tabela. "authenticated" só enxerga o que a permissão efetiva permite.
-- Não há política de DELETE em dados de alunos: nada é apagado pela interface.
-- =============================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'academias', 'unidades', 'configuracoes_academia', 'perfis', 'funcoes', 'permissoes',
    'funcoes_permissoes', 'usuarios_funcoes', 'usuarios_permissoes', 'faixas',
    'objetivos_esportivos', 'responsaveis', 'alunos', 'alunos_enderecos',
    'alunos_perfil_esportivo', 'alunos_objetivos', 'alunos_saude', 'alunos_contatos_emergencia',
    'alunos_responsaveis', 'alunos_observacoes', 'documentos_legais', 'documentos_legais_versoes',
    'alunos_aceites', 'autorizacoes_responsavel', 'alunos_documentos', 'alunos_historico',
    'logs_auditoria', 'limites_requisicoes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end
$$;

-- -----------------------------------------------------------------------------
-- Acesso básico
-- -----------------------------------------------------------------------------

grant select on public.academias, public.unidades, public.funcoes, public.permissoes,
  public.funcoes_permissoes to authenticated;

create policy academias_membro on public.academias for select to authenticated
  using (public.eh_membro_academia(id));
create policy academias_editar on public.academias for update to authenticated
  using (public.tem_permissao(id, 'configuracoes.gerenciar'))
  with check (public.tem_permissao(id, 'configuracoes.gerenciar'));
grant update (nome, nome_abreviado) on public.academias to authenticated;

create policy unidades_membro on public.unidades for select to authenticated
  using (public.eh_membro_academia(academia_id));

create policy funcoes_leitura on public.funcoes for select to authenticated using (true);
create policy permissoes_leitura on public.permissoes for select to authenticated using (true);
create policy funcoes_permissoes_leitura on public.funcoes_permissoes for select to authenticated using (true);

grant select, update on public.configuracoes_academia to authenticated;
create policy configuracoes_ler on public.configuracoes_academia for select to authenticated
  using (public.eh_membro_academia(academia_id));
create policy configuracoes_editar on public.configuracoes_academia for update to authenticated
  using (public.tem_permissao(academia_id, 'configuracoes.gerenciar'))
  with check (public.tem_permissao(academia_id, 'configuracoes.gerenciar'));

-- Perfil: cada um vê e edita o próprio; gestores de usuários veem os da academia.
grant select on public.perfis to authenticated;
grant update (nome, telefone, avatar_path) on public.perfis to authenticated;
create policy perfis_proprio on public.perfis for select to authenticated
  using (id = auth.uid());
create policy perfis_gestor on public.perfis for select to authenticated
  using (exists (
    select 1 from public.usuarios_funcoes uf
    where uf.usuario_id = perfis.id
      and public.tem_permissao(uf.academia_id, 'usuarios.gerenciar')
  ));
create policy perfis_editar_proprio on public.perfis for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

grant select, insert, update on public.usuarios_funcoes to authenticated;
create policy usuarios_funcoes_proprias on public.usuarios_funcoes for select to authenticated
  using (usuario_id = auth.uid());
create policy usuarios_funcoes_gestor on public.usuarios_funcoes for all to authenticated
  using (public.tem_permissao(academia_id, 'usuarios.gerenciar'))
  with check (public.tem_permissao(academia_id, 'usuarios.gerenciar'));

grant select, insert, update, delete on public.usuarios_permissoes to authenticated;
create policy usuarios_permissoes_proprias on public.usuarios_permissoes for select to authenticated
  using (usuario_id = auth.uid());
create policy usuarios_permissoes_gestor on public.usuarios_permissoes for all to authenticated
  using (public.tem_permissao(academia_id, 'usuarios.gerenciar'))
  with check (public.tem_permissao(academia_id, 'usuarios.gerenciar'));

-- -----------------------------------------------------------------------------
-- Referências
-- -----------------------------------------------------------------------------

grant select on public.faixas, public.objetivos_esportivos to authenticated;
grant update (nome, max_graus, ativa, cor_principal, cor_secundaria, cor_ponteira, padrao)
  on public.faixas to authenticated;
create policy faixas_ler on public.faixas for select to authenticated
  using (public.eh_membro_academia(academia_id));
create policy faixas_editar on public.faixas for update to authenticated
  using (public.tem_permissao(academia_id, 'configuracoes.gerenciar'))
  with check (public.tem_permissao(academia_id, 'configuracoes.gerenciar'));
create policy objetivos_ler on public.objetivos_esportivos for select to authenticated
  using (public.eh_membro_academia(academia_id));

-- -----------------------------------------------------------------------------
-- Alunos e satélites (somente leitura direta; escrita passa por funções
-- transacionais que validam permissão, campos e histórico)
-- -----------------------------------------------------------------------------

grant select on public.alunos, public.alunos_enderecos, public.alunos_perfil_esportivo,
  public.alunos_objetivos, public.responsaveis, public.alunos_responsaveis,
  public.alunos_aceites, public.alunos_historico to authenticated;

create policy alunos_ler on public.alunos for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.ver'));
create policy alunos_enderecos_ler on public.alunos_enderecos for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.ver'));
create policy alunos_perfil_ler on public.alunos_perfil_esportivo for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.ver'));
create policy alunos_objetivos_ler on public.alunos_objetivos for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.ver'));
create policy responsaveis_ler on public.responsaveis for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.ver'));
create policy alunos_responsaveis_ler on public.alunos_responsaveis for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.ver'));
create policy alunos_aceites_ler on public.alunos_aceites for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.documentos.ver'));
create policy alunos_historico_ler on public.alunos_historico for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.ver'));

-- Saúde e emergência: permissão específica.
grant select on public.alunos_saude, public.alunos_contatos_emergencia to authenticated;
create policy alunos_saude_ler on public.alunos_saude for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.saude.ver'));
create policy alunos_contatos_emergencia_ler on public.alunos_contatos_emergencia for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.saude.ver'));

-- Observações internas
grant select, insert on public.alunos_observacoes to authenticated;
create policy alunos_observacoes_ler on public.alunos_observacoes for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.observacoes'));
create policy alunos_observacoes_inserir on public.alunos_observacoes for insert to authenticated
  with check (public.tem_permissao(academia_id, 'alunos.observacoes') and criado_por = auth.uid());

-- Arquivos
grant select on public.alunos_documentos to authenticated;
create policy alunos_documentos_ler on public.alunos_documentos for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.documentos.ver'));

-- Autorizações do responsável: só metadados (o hash nunca sai para o cliente).
grant select (id, aluno_id, academia_id, responsavel_id, status, expira_em, confirmada_em, criado_em, criado_por)
  on public.autorizacoes_responsavel to authenticated;
create policy autorizacoes_ler on public.autorizacoes_responsavel for select to authenticated
  using (public.tem_permissao(academia_id, 'alunos.ver'));

-- Documentos legais
grant select on public.documentos_legais, public.documentos_legais_versoes to authenticated;
grant insert (documento_id, academia_id, versao, titulo, conteudo, criado_por)
  on public.documentos_legais_versoes to authenticated;
grant update (titulo, conteudo) on public.documentos_legais_versoes to authenticated;
create policy documentos_ler on public.documentos_legais for select to authenticated
  using (public.eh_membro_academia(academia_id));
create policy documentos_versoes_ler on public.documentos_legais_versoes for select to authenticated
  using (public.eh_membro_academia(academia_id));
create policy documentos_versoes_criar on public.documentos_legais_versoes for insert to authenticated
  with check (public.tem_permissao(academia_id, 'documentos_legais.gerenciar') and criado_por = auth.uid());
create policy documentos_versoes_editar on public.documentos_legais_versoes for update to authenticated
  using (status = 'rascunho' and public.tem_permissao(academia_id, 'documentos_legais.gerenciar'))
  with check (status = 'rascunho' and public.tem_permissao(academia_id, 'documentos_legais.gerenciar'));

-- Auditoria: só leitura para quem tem a permissão; escrita por função.
grant select on public.logs_auditoria to authenticated;
create policy logs_auditoria_ler on public.logs_auditoria for select to authenticated
  using (public.tem_permissao(academia_id, 'auditoria.ver'));

-- limites_requisicoes: sem política nenhuma (só funções security definer).

-- -----------------------------------------------------------------------------
-- View de listagem (respeita o RLS de quem consulta)
-- -----------------------------------------------------------------------------

create view public.alunos_listagem
with (security_invoker = true)
as
select
  a.id,
  a.academia_id,
  a.matricula,
  a.nome,
  a.nome_normalizado,
  a.data_nascimento,
  extract(year from age(current_date, a.data_nascimento))::int as idade,
  (a.data_nascimento > (current_date - interval '18 years')) as menor_idade,
  a.sexo,
  a.cpf,
  a.whatsapp,
  a.email,
  a.foto_path,
  a.situacao,
  a.criado_em,
  a.canal_cadastro,
  a.origem_conhecimento,
  a.correcao_solicitada,
  a.duplicidade_status,
  a.autorizacao_responsavel,
  a.data_entrada,
  coalesce(pe.faixa_validada_id, pe.faixa_declarada_id) as faixa_id,
  (pe.faixa_validada_id is not null) as graduacao_validada,
  coalesce(pe.graus_validados, pe.graus_declarados, 0) as graus,
  f.nome as faixa_nome,
  f.cor_principal as faixa_cor_principal,
  f.cor_secundaria as faixa_cor_secundaria,
  f.padrao as faixa_padrao,
  f.cor_ponteira as faixa_cor_ponteira,
  f.ordem as faixa_ordem,
  -- Contato para WhatsApp: o do aluno ou, se não houver, o do responsável principal.
  coalesce(a.whatsapp, (
    select r.whatsapp from public.alunos_responsaveis ar
    join public.responsaveis r on r.id = ar.responsavel_id
    where ar.aluno_id = a.id and r.whatsapp is not null
    order by ar.principal desc, ar.criado_em
    limit 1
  )) as whatsapp_contato
from public.alunos a
left join public.alunos_perfil_esportivo pe on pe.aluno_id = a.id
left join public.faixas f on f.id = coalesce(pe.faixa_validada_id, pe.faixa_declarada_id);

grant select on public.alunos_listagem to authenticated;
