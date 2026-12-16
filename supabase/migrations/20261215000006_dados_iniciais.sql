-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0006
-- Dados de referência necessários em qualquer ambiente (inclusive produção):
-- academia e unidade iniciais, funções, permissões, faixas, objetivos e
-- documentos legais com TEXTO PROVISÓRIO (rascunho, não aprovado).
-- Nenhum aluno ou dado fictício é criado aqui.
-- =============================================================================

do $$
declare
  v_academia uuid;
begin
  insert into public.academias (slug, nome, nome_abreviado, sigla_matricula)
  values ('cjj', 'CJJ | Jiu-Jitsu de Cristo', 'CJJ', 'CJJ')
  on conflict (slug) do nothing;
  select id into v_academia from public.academias where slug = 'cjj';

  insert into public.unidades (academia_id, nome, principal)
  select v_academia, 'Unidade principal', true
  where not exists (select 1 from public.unidades where academia_id = v_academia);

  insert into public.configuracoes_academia (academia_id) values (v_academia)
  on conflict (academia_id) do nothing;

  -- Faixas adultas e infantis (configuráveis por academia)
  insert into public.faixas (academia_id, codigo, nome, categoria, ordem, cor_principal, cor_secundaria, padrao, cor_ponteira, max_graus)
  values
    (v_academia, 'adulta_branca', 'Branca', 'adulta', 10, '#F4F4F2', null, 'solida', '#111111', 4),
    (v_academia, 'adulta_azul', 'Azul', 'adulta', 20, '#1E4FD8', null, 'solida', '#111111', 4),
    (v_academia, 'adulta_roxa', 'Roxa', 'adulta', 30, '#6B2FC9', null, 'solida', '#111111', 4),
    (v_academia, 'adulta_marrom', 'Marrom', 'adulta', 40, '#6B3A1E', null, 'solida', '#111111', 4),
    (v_academia, 'adulta_preta', 'Preta', 'adulta', 50, '#111111', null, 'solida', '#C81E1E', 6),
    (v_academia, 'adulta_coral_vermelha_preta', 'Coral vermelha e preta', 'adulta', 60, '#C81E1E', '#111111', 'blocos', '#F4F4F2', 0),
    (v_academia, 'adulta_coral_vermelha_branca', 'Coral vermelha e branca', 'adulta', 70, '#C81E1E', '#F4F4F2', 'blocos', '#F4F4F2', 0),
    (v_academia, 'adulta_vermelha', 'Vermelha', 'adulta', 80, '#C81E1E', null, 'solida', '#F4F4F2', 0),
    (v_academia, 'infantil_branca', 'Branca', 'infantil', 110, '#F4F4F2', null, 'solida', '#111111', 4),
    (v_academia, 'infantil_cinza_branca', 'Cinza e branca', 'infantil', 120, '#8A8F98', '#F4F4F2', 'listra', '#111111', 4),
    (v_academia, 'infantil_cinza', 'Cinza', 'infantil', 130, '#8A8F98', null, 'solida', '#111111', 4),
    (v_academia, 'infantil_cinza_preta', 'Cinza e preta', 'infantil', 140, '#8A8F98', '#111111', 'listra', '#111111', 4),
    (v_academia, 'infantil_amarela_branca', 'Amarela e branca', 'infantil', 150, '#E8B90F', '#F4F4F2', 'listra', '#111111', 4),
    (v_academia, 'infantil_amarela', 'Amarela', 'infantil', 160, '#E8B90F', null, 'solida', '#111111', 4),
    (v_academia, 'infantil_amarela_preta', 'Amarela e preta', 'infantil', 170, '#E8B90F', '#111111', 'listra', '#111111', 4),
    (v_academia, 'infantil_laranja_branca', 'Laranja e branca', 'infantil', 180, '#E8620C', '#F4F4F2', 'listra', '#111111', 4),
    (v_academia, 'infantil_laranja', 'Laranja', 'infantil', 190, '#E8620C', null, 'solida', '#111111', 4),
    (v_academia, 'infantil_laranja_preta', 'Laranja e preta', 'infantil', 200, '#E8620C', '#111111', 'listra', '#111111', 4),
    (v_academia, 'infantil_verde_branca', 'Verde e branca', 'infantil', 210, '#15803D', '#F4F4F2', 'listra', '#111111', 4),
    (v_academia, 'infantil_verde', 'Verde', 'infantil', 220, '#15803D', null, 'solida', '#111111', 4),
    (v_academia, 'infantil_verde_preta', 'Verde e preta', 'infantil', 230, '#15803D', '#111111', 'listra', '#111111', 4)
  on conflict (academia_id, codigo) do nothing;

  insert into public.objetivos_esportivos (academia_id, codigo, nome, ordem)
  values
    (v_academia, 'atividade_fisica', 'Atividade física', 1),
    (v_academia, 'defesa_pessoal', 'Defesa pessoal', 2),
    (v_academia, 'competicao', 'Competição', 3),
    (v_academia, 'qualidade_vida', 'Qualidade de vida', 4),
    (v_academia, 'disciplina', 'Disciplina', 5),
    (v_academia, 'desenvolvimento_pessoal', 'Desenvolvimento pessoal', 6),
    (v_academia, 'socializacao', 'Socialização', 7),
    (v_academia, 'outros', 'Outros', 8)
  on conflict (academia_id, codigo) do nothing;

  -- Documentos legais. Os textos abaixo são PROVISÓRIOS e ficam como
  -- rascunho: o formulário público não funciona em produção até que cada
  -- documento obrigatório tenha uma versão revisada e aprovada.
  insert into public.documentos_legais (academia_id, codigo, nome, descricao, obrigatorio, aplica_a, aceite_menor_por, ordem)
  values
    (v_academia, 'termo_participacao', 'Termo de participação', 'Regras e riscos da prática esportiva.', true, 'todos', 'responsavel', 1),
    (v_academia, 'aviso_privacidade', 'Aviso de privacidade', 'Como os dados pessoais são tratados (LGPD).', true, 'todos', 'responsavel', 2),
    (v_academia, 'declaracao_veracidade', 'Declaração de veracidade', 'Declaração de que as informações são verdadeiras.', true, 'todos', 'aluno', 3),
    (v_academia, 'autorizacao_menor', 'Autorização de participação de menor', 'Autorização do responsável legal.', true, 'menores', 'responsavel', 4),
    (v_academia, 'uso_imagem', 'Autorização de uso de imagem', 'Opcional. A recusa não impede a inscrição.', false, 'todos', 'responsavel', 5)
  on conflict (academia_id, codigo) do nothing;

  insert into public.documentos_legais_versoes (documento_id, academia_id, versao, titulo, conteudo, status, provisorio)
  select d.id, v_academia, 1, d.nome,
    '[TEXTO PROVISÓRIO — NÃO APROVADO JURIDICAMENTE. Substitua por texto revisado antes de publicar.]' || E'\n\n' ||
    case d.codigo
      when 'termo_participacao' then
        'Declaro estar ciente de que o Jiu-Jitsu é uma atividade esportiva de contato, que envolve esforço físico e risco de lesões, e me comprometo a seguir as orientações dos professores e as regras de conduta do CJJ.'
      when 'aviso_privacidade' then
        'O CJJ coleta os dados deste formulário para realizar a inscrição, organizar as aulas, contatar o aluno ou responsável e garantir a segurança durante os treinos. Os dados de saúde são acessados somente por pessoas autorizadas. O titular pode solicitar acesso, correção ou exclusão dos dados pelos canais oficiais do CJJ.'
      when 'declaracao_veracidade' then
        'Declaro que as informações prestadas neste cadastro são verdadeiras e me comprometo a comunicar qualquer alteração.'
      when 'autorizacao_menor' then
        'Na condição de responsável legal, autorizo a participação do menor nas atividades do CJJ, estando ciente das regras e dos riscos inerentes à prática esportiva.'
      when 'uso_imagem' then
        'Autorizo, de forma gratuita, o uso de imagem em fotos e vídeos de treinos e eventos do CJJ, para divulgação institucional. Esta autorização pode ser revogada a qualquer momento.'
    end,
    'rascunho', true
  from public.documentos_legais d
  where d.academia_id = v_academia
    and not exists (select 1 from public.documentos_legais_versoes v where v.documento_id = d.id);
end
$$;

-- Funções (papéis)
insert into public.funcoes (codigo, nome, descricao, acessa_painel, ordem) values
  ('administrador', 'Administrador', 'Acesso total à academia, inclusive usuários e LGPD.', true, 1),
  ('administrativo', 'Administrativo', 'Gestão de cadastros e inscrições de alunos.', true, 2),
  ('professor', 'Professor', 'Preparado para o portal do professor (fase futura).', false, 3),
  ('aluno', 'Aluno', 'Preparado para o portal do aluno (fase futura).', false, 4),
  ('responsavel', 'Responsável legal', 'Preparado para o portal dos responsáveis (fase futura).', false, 5)
on conflict (codigo) do nothing;

-- Permissões
insert into public.permissoes (codigo, nome, descricao, modulo, sensivel, ordem) values
  ('painel.acessar', 'Acessar o painel administrativo', null, 'painel', false, 1),
  ('alunos.ver', 'Ver alunos', 'Listar e consultar cadastros.', 'alunos', false, 10),
  ('alunos.criar', 'Cadastrar alunos', null, 'alunos', false, 11),
  ('alunos.editar', 'Editar alunos', null, 'alunos', false, 12),
  ('alunos.aprovar', 'Aprovar, rejeitar e pedir correção', 'Inclui registrar aceites presenciais.', 'alunos', false, 13),
  ('alunos.situacao', 'Alterar situação', 'Ativar, inativar, suspender e arquivar.', 'alunos', false, 14),
  ('alunos.observacoes', 'Observações internas', 'Ler e escrever observações da equipe.', 'alunos', false, 15),
  ('alunos.saude.ver', 'Ver saúde e emergência', 'Dados sensíveis de saúde.', 'alunos', true, 16),
  ('alunos.saude.editar', 'Editar saúde e emergência', 'Dados sensíveis de saúde.', 'alunos', true, 17),
  ('alunos.documentos.ver', 'Ver documentos e aceites', null, 'alunos', true, 18),
  ('alunos.documentos.enviar', 'Anexar documentos', null, 'alunos', true, 19),
  ('alunos.exportar', 'Exportar lista de alunos', 'Campos padrão, sem dados sensíveis.', 'alunos', false, 20),
  ('alunos.exportar_sensivel', 'Exportar dados adicionais', 'CPF, e-mail e endereço. Registrado em auditoria.', 'alunos', true, 21),
  ('graduacao.validar', 'Validar graduação', 'Confirmar faixa e graus declarados.', 'alunos', false, 30),
  ('documentos_legais.gerenciar', 'Editar documentos legais', 'Criar novas versões em rascunho.', 'configuracoes', false, 40),
  ('documentos_legais.aprovar', 'Aprovar documentos legais', 'Publicar versões dos termos.', 'configuracoes', true, 41),
  ('configuracoes.gerenciar', 'Gerenciar configurações', null, 'configuracoes', false, 42),
  ('usuarios.gerenciar', 'Gerenciar usuários e acessos', null, 'configuracoes', true, 43),
  ('lgpd.gerenciar', 'Anonimizar dados (LGPD)', 'Exclusão de dados pessoais a pedido do titular.', 'configuracoes', true, 44),
  ('auditoria.ver', 'Ver auditoria', null, 'configuracoes', true, 45)
on conflict (codigo) do nothing;

-- Administrador: tudo
insert into public.funcoes_permissoes (funcao_id, permissao_id)
select f.id, p.id from public.funcoes f cross join public.permissoes p
where f.codigo = 'administrador'
on conflict do nothing;

-- Administrativo: cadastros, sem saúde, sem dados sensíveis, sem usuários/LGPD
insert into public.funcoes_permissoes (funcao_id, permissao_id)
select f.id, p.id from public.funcoes f join public.permissoes p on p.codigo in (
  'painel.acessar', 'alunos.ver', 'alunos.criar', 'alunos.editar', 'alunos.aprovar', 'alunos.situacao',
  'alunos.observacoes', 'alunos.documentos.ver', 'alunos.documentos.enviar', 'alunos.exportar'
)
where f.codigo = 'administrativo'
on conflict do nothing;

-- Professor: preparado para a fase futura (sem acesso ao painel nesta fase)
insert into public.funcoes_permissoes (funcao_id, permissao_id)
select f.id, p.id from public.funcoes f join public.permissoes p on p.codigo in (
  'alunos.ver', 'alunos.saude.ver', 'graduacao.validar'
)
where f.codigo = 'professor'
on conflict do nothing;
