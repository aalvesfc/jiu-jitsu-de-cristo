-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0010 (Fase 02)
-- Domínio de professores: referências (funções técnicas e modalidades),
-- professores e satélites (perfil técnico, modalidades, disponibilidade,
-- documentos e histórico), código PROF-0001 e listagem.
--
-- Decisões:
--   * O professor tem cadastro próprio (nem todo professor é aluno). Quando a
--     pessoa também é aluna, o vínculo é explícito por aluno_id (escolhido e
--     confirmado pela equipe; nunca automático por semelhança de nome).
--   * A conta de acesso é a mesma de qualquer usuário (perfis/auth.users):
--     uma única conta pode ser aluno, professor e administrador. A situação do
--     aluno, a do professor e a da conta são independentes.
--   * Função técnica (professor-chefe, instrutor...) NÃO é perfil de acesso.
-- =============================================================================

create type public.situacao_professor as enum ('ativo', 'inativo', 'arquivado');

-- Contador do código PROF-0001: incrementado com bloqueio da linha da academia,
-- nunca decrementa (um código jamais é reutilizado). Independente da matrícula.
alter table public.academias
  add column proximo_codigo_professor bigint not null default 1 check (proximo_codigo_professor >= 1);

-- -----------------------------------------------------------------------------
-- Referências por academia
-- -----------------------------------------------------------------------------

create table public.funcoes_tecnicas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete cascade,
  codigo text not null check (codigo ~ '^[a-z_]{3,40}$'),
  nome text not null check (char_length(nome) between 2 and 60),
  ordem smallint not null default 0,
  ativa boolean not null default true,
  unique (academia_id, codigo),
  unique (id, academia_id)
);

create table public.modalidades (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete cascade,
  codigo text not null check (codigo ~ '^[a-z_]{3,40}$'),
  nome text not null check (char_length(nome) between 2 and 80),
  ordem smallint not null default 0,
  ativa boolean not null default true,
  unique (academia_id, codigo),
  unique (id, academia_id)
);

-- -----------------------------------------------------------------------------
-- Professores
-- -----------------------------------------------------------------------------

create table public.professores (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete restrict,
  unidade_id uuid,
  codigo text not null check (codigo ~ '^PROF-\d{4,}$'),

  -- Mesma pessoa como aluno (opcional, explícito) e conta de acesso (opcional).
  aluno_id uuid,
  usuario_id uuid references public.perfis (id) on delete set null,

  nome text not null check (char_length(nome) between 3 and 150),
  nome_normalizado text generated always as (public.normalizar_texto(nome)) stored,
  apelido text check (char_length(apelido) <= 60),
  apelido_normalizado text generated always as (public.normalizar_texto(apelido)) stored,
  data_nascimento date not null check (data_nascimento > date '1900-01-01'),
  sexo text check (sexo in ('masculino', 'feminino', 'outro', 'nao_informado')),
  cpf text check (cpf is null or public.cpf_valido(cpf)),
  whatsapp text not null check (whatsapp ~ '^55\d{10,11}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  foto_path text,

  cep text check (cep is null or cep ~ '^\d{8}$'),
  logradouro text check (char_length(logradouro) <= 200),
  numero text check (char_length(numero) <= 20),
  complemento text check (char_length(complemento) <= 100),
  bairro text check (char_length(bairro) <= 100),
  cidade text check (char_length(cidade) <= 100),
  estado text check (estado is null or estado ~ '^[A-Z]{2}$'),

  emergencia_nome text check (char_length(emergencia_nome) between 2 and 150),
  emergencia_telefone text check (emergencia_telefone is null or emergencia_telefone ~ '^55\d{10,11}$'),
  emergencia_relacao text check (char_length(emergencia_relacao) <= 60),

  -- Vínculo profissional (sem remuneração nesta fase).
  funcao_tecnica_id uuid not null,
  tipo_vinculo text not null check (tipo_vinculo in ('voluntario', 'contratado', 'prestador_servico', 'parceiro')),
  publico text not null default 'ambos' check (publico in ('adulto', 'infantil', 'ambos')),
  data_entrada date,
  observacoes_internas text check (char_length(observacoes_internas) <= 2000),

  situacao public.situacao_professor not null default 'ativo',
  situacao_alterada_em timestamptz not null default now(),
  situacao_motivo text check (char_length(situacao_motivo) <= 500),

  -- Situação do acesso ao sistema (independente da situação do professor).
  acesso_status text not null default 'sem_acesso'
    check (acesso_status in ('sem_acesso', 'convite_enviado', 'ativo', 'suspenso')),
  convite_enviado_em timestamptz,
  acesso_ativado_em timestamptz,

  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null,

  unique (id, academia_id),
  unique (academia_id, codigo),
  foreign key (unidade_id, academia_id) references public.unidades (id, academia_id),
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id),
  foreign key (funcao_tecnica_id, academia_id) references public.funcoes_tecnicas (id, academia_id)
);
-- Controle de duplicidade (CPF nunca é chave primária).
create unique index professores_aluno_unico on public.professores (academia_id, aluno_id) where aluno_id is not null;
create unique index professores_usuario_unico on public.professores (academia_id, usuario_id) where usuario_id is not null;
create unique index professores_cpf_unico on public.professores (academia_id, cpf) where cpf is not null;
create unique index professores_email_unico on public.professores (academia_id, lower(email)) where email is not null;
create index professores_academia_situacao on public.professores (academia_id, situacao, nome_normalizado);
create index professores_nome_trgm on public.professores using gin (nome_normalizado extensions.gin_trgm_ops);
create index professores_apelido_trgm on public.professores using gin (apelido_normalizado extensions.gin_trgm_ops);
create index professores_whatsapp on public.professores (academia_id, whatsapp);
create index professores_usuario on public.professores (usuario_id) where usuario_id is not null;
create trigger professores_atualizado_em before update on public.professores
  for each row execute function public.definir_atualizado_em();

create or replace function public.validar_professor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.data_nascimento > current_date then
    raise exception 'A data de nascimento não pode ser futura.' using errcode = 'P0001';
  end if;
  if new.data_entrada is not null and new.data_entrada > current_date + 366 then
    raise exception 'A data de entrada é inválida.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.codigo is distinct from old.codigo then
    raise exception 'O código do professor não pode ser alterado.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.situacao is distinct from old.situacao then
    new.situacao_alterada_em := now();
  end if;
  return new;
end
$$;
create trigger professores_validar before insert or update on public.professores
  for each row execute function public.validar_professor();

create table public.professores_perfil_tecnico (
  professor_id uuid primary key,
  academia_id uuid not null,
  faixa_id uuid,
  graus smallint not null default 0 check (graus between 0 and 10),
  data_ultima_graduacao date,
  ano_inicio_jiu_jitsu smallint check (ano_inicio_jiu_jitsu between 1950 and 2100),
  ano_inicio_professor smallint check (ano_inicio_professor between 1950 and 2100),
  mestre_graduacao text check (char_length(mestre_graduacao) <= 150),
  equipe_origem text check (char_length(equipe_origem) <= 150),
  federacao text check (char_length(federacao) <= 150),
  registro_federacao text check (char_length(registro_federacao) <= 60),
  certificacoes text check (char_length(certificacoes) <= 2000),
  especialidades text check (char_length(especialidades) <= 1000),
  historico_esportivo text check (char_length(historico_esportivo) <= 4000),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null,
  foreign key (professor_id, academia_id) references public.professores (id, academia_id) on delete cascade,
  -- Reaproveita a tabela de faixas da academia (não há faixas exclusivas de professor).
  foreign key (faixa_id, academia_id) references public.faixas (id, academia_id),
  check (ano_inicio_professor is null or ano_inicio_jiu_jitsu is null or ano_inicio_professor >= ano_inicio_jiu_jitsu)
);
create index professores_perfil_faixa on public.professores_perfil_tecnico (faixa_id);
create trigger professores_perfil_tecnico_atualizado_em before update on public.professores_perfil_tecnico
  for each row execute function public.definir_atualizado_em();

-- Graus respeitam o máximo da faixa; datas e anos não podem estar no futuro.
create or replace function public.validar_perfil_tecnico()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_max smallint;
  v_ano smallint := extract(year from current_date)::smallint;
begin
  if new.faixa_id is null then
    new.graus := 0;
  else
    select max_graus into v_max from public.faixas where id = new.faixa_id;
    if new.graus > v_max then
      raise exception 'A faixa escolhida permite no máximo % grau(s).', v_max using errcode = 'P0001';
    end if;
  end if;
  if new.data_ultima_graduacao is not null and new.data_ultima_graduacao > current_date then
    raise exception 'A data da última graduação não pode ser futura.' using errcode = 'P0001';
  end if;
  if new.ano_inicio_jiu_jitsu > v_ano or new.ano_inicio_professor > v_ano then
    raise exception 'O ano de início não pode ser futuro.' using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger professores_perfil_validar before insert or update on public.professores_perfil_tecnico
  for each row execute function public.validar_perfil_tecnico();

create table public.professores_modalidades (
  professor_id uuid not null,
  modalidade_id uuid not null,
  academia_id uuid not null,
  primary key (professor_id, modalidade_id),
  foreign key (professor_id, academia_id) references public.professores (id, academia_id) on delete cascade,
  foreign key (modalidade_id, academia_id) references public.modalidades (id, academia_id)
);
create index professores_modalidades_modalidade on public.professores_modalidades (modalidade_id);

-- Disponibilidade semanal (1 = segunda ... 7 = domingo). Usada no futuro
-- módulo de turmas e horários; nenhuma turma é criada nesta fase.
create table public.professores_disponibilidades (
  id uuid primary key default gen_random_uuid(),
  professor_id uuid not null,
  academia_id uuid not null,
  dia_semana smallint not null check (dia_semana between 1 and 7),
  hora_inicio time not null,
  hora_fim time not null,
  criado_em timestamptz not null default now(),
  check (hora_fim > hora_inicio),
  foreign key (professor_id, academia_id) references public.professores (id, academia_id) on delete cascade
);
create index professores_disponibilidades_professor on public.professores_disponibilidades (professor_id, dia_semana, hora_inicio);

create or replace function public.validar_disponibilidade()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.professores_disponibilidades d
    where d.professor_id = new.professor_id
      and d.dia_semana = new.dia_semana
      and d.id <> new.id
      and new.hora_inicio < d.hora_fim
      and d.hora_inicio < new.hora_fim
  ) then
    raise exception 'Há horários sobrepostos em %.',
      (array['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'])[new.dia_semana]
      using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger professores_disponibilidades_validar before insert or update on public.professores_disponibilidades
  for each row execute function public.validar_disponibilidade();

-- Arquivos (Storage privado: bucket professores-documentos).
create table public.professores_documentos (
  id uuid primary key default gen_random_uuid(),
  professor_id uuid not null,
  academia_id uuid not null,
  tipo text not null default 'outro'
    check (tipo in ('certificado', 'comprovante_graduacao', 'documento_pessoal', 'outro')),
  titulo text not null check (char_length(titulo) between 2 and 150),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  tamanho_bytes integer not null check (tamanho_bytes between 1 and 10485760),
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  removido_em timestamptz,
  removido_por uuid references auth.users (id) on delete set null,
  foreign key (professor_id, academia_id) references public.professores (id, academia_id) on delete cascade
);
create index professores_documentos_professor on public.professores_documentos (professor_id) where removido_em is null;

-- Histórico (sem CPF, documentos ou dados pessoais completos).
create table public.professores_historico (
  id uuid primary key default gen_random_uuid(),
  professor_id uuid not null,
  academia_id uuid not null,
  tipo text not null check (char_length(tipo) <= 60),
  descricao text not null check (char_length(descricao) <= 1000),
  dados jsonb not null default '{}'::jsonb,
  usuario_id uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (professor_id, academia_id) references public.professores (id, academia_id) on delete cascade
);
create index professores_historico_professor on public.professores_historico (professor_id, criado_em desc);

-- -----------------------------------------------------------------------------
-- Permissões (novas) e funções de acesso
-- -----------------------------------------------------------------------------

-- Permissões preparadas para módulos futuros ficam cadastradas, mas
-- indisponíveis: não aparecem para concessão até o módulo existir.
alter table public.permissoes add column disponivel boolean not null default true;

insert into public.permissoes (codigo, nome, descricao, modulo, sensivel, ordem, disponivel) values
  ('professores.ver', 'Ver professores', 'Listar e consultar a equipe técnica.', 'professores', false, 50, true),
  ('professores.criar', 'Cadastrar professores', null, 'professores', false, 51, true),
  ('professores.editar', 'Editar professores', null, 'professores', false, 52, true),
  ('professores.situacao', 'Alterar situação de professores', 'Ativar e inativar.', 'professores', false, 53, true),
  ('professores.arquivar', 'Arquivar professores', 'Arquivar e desarquivar.', 'professores', true, 54, true),
  ('professores.documentos', 'Gerenciar documentos de professores', 'Ver e anexar certificados e comprovantes.', 'professores', true, 55, true),
  ('professores.convidar', 'Convidar professores', 'Enviar convite de acesso ao sistema.', 'professores', true, 56, true),
  ('professores.acessos', 'Gerenciar acessos de professores', 'Suspender, reativar e definir permissões técnicas.', 'professores', true, 57, true),
  ('professores.exportar', 'Exportar professores', 'Campos padrão, sem CPF ou documentos.', 'professores', false, 58, true),
  ('portal_professor.acessar', 'Acessar a área do professor', 'Página inicial do professor.', 'tecnico', false, 70, true),
  ('tecnico.alunos_autorizados', 'Ver alunos autorizados', 'Disponível com o módulo de turmas.', 'tecnico', false, 71, false),
  ('tecnico.turmas', 'Gerenciar turmas', 'Disponível em fase futura.', 'tecnico', false, 72, false),
  ('tecnico.frequencia', 'Registrar frequência', 'Disponível em fase futura.', 'tecnico', false, 73, false),
  ('tecnico.planejar_aulas', 'Planejar aulas', 'Disponível em fase futura.', 'tecnico', false, 74, false),
  ('tecnico.avaliar_alunos', 'Avaliar alunos', 'Disponível em fase futura.', 'tecnico', false, 75, false),
  ('tecnico.indicar_graduacao', 'Indicar graduação', 'Disponível em fase futura.', 'tecnico', false, 76, false),
  ('tecnico.aprovar_graduacao', 'Aprovar graduação', 'Disponível em fase futura.', 'tecnico', true, 77, false)
on conflict (codigo) do nothing;

-- Administrador: todas as permissões novas.
insert into public.funcoes_permissoes (funcao_id, permissao_id)
select f.id, p.id from public.funcoes f cross join public.permissoes p
where f.codigo = 'administrador'
on conflict do nothing;

-- Administrativo: gestão de cadastro da equipe técnica, sem contas, acessos
-- nem arquivamento.
insert into public.funcoes_permissoes (funcao_id, permissao_id)
select f.id, p.id from public.funcoes f join public.permissoes p on p.codigo in (
  'professores.ver', 'professores.criar', 'professores.editar', 'professores.situacao',
  'professores.documentos', 'professores.exportar'
)
where f.codigo = 'administrativo'
on conflict do nothing;

-- Perfil de acesso "Professor": somente a área do professor. Antes desta fase
-- ele trazia alunos.ver, saúde e validação de graduação "preparados", o que
-- daria leitura direta desses dados (pela API) sem módulo técnico nenhum.
-- Nenhuma conta usava este perfil até aqui.
delete from public.funcoes_permissoes fp
using public.funcoes f, public.permissoes p
where fp.funcao_id = f.id and fp.permissao_id = p.id and f.codigo = 'professor'
  and p.codigo in ('alunos.ver', 'alunos.saude.ver', 'graduacao.validar');
insert into public.funcoes_permissoes (funcao_id, permissao_id)
select f.id, p.id from public.funcoes f join public.permissoes p on p.codigo = 'portal_professor.acessar'
where f.codigo = 'professor'
on conflict do nothing;
update public.funcoes
   set descricao = 'Área do professor. Não dá acesso ao painel administrativo.'
 where codigo = 'professor';

-- Referências iniciais de todas as academias existentes.
insert into public.funcoes_tecnicas (academia_id, codigo, nome, ordem)
select a.id, v.codigo, v.nome, v.ordem
from public.academias a
cross join (values
  ('professor_chefe', 'Professor-chefe', 1),
  ('professor', 'Professor', 2),
  ('instrutor', 'Instrutor', 3),
  ('monitor', 'Monitor', 4),
  ('auxiliar', 'Auxiliar', 5)
) as v (codigo, nome, ordem)
on conflict (academia_id, codigo) do nothing;

insert into public.modalidades (academia_id, codigo, nome, ordem)
select a.id, v.codigo, v.nome, v.ordem
from public.academias a
cross join (values
  ('jiu_jitsu_kimono', 'Jiu-Jitsu com kimono', 1),
  ('jiu_jitsu_sem_kimono', 'Jiu-Jitsu sem kimono', 2),
  ('defesa_pessoal', 'Defesa pessoal', 3)
) as v (codigo, nome, ordem)
on conflict (academia_id, codigo) do nothing;

-- -----------------------------------------------------------------------------
-- RLS: negação por padrão; leitura por permissão; escrita só por funções.
-- -----------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'funcoes_tecnicas', 'modalidades', 'professores', 'professores_perfil_tecnico',
    'professores_modalidades', 'professores_disponibilidades', 'professores_documentos',
    'professores_historico'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end
$$;

grant select on public.funcoes_tecnicas, public.modalidades to authenticated;
create policy funcoes_tecnicas_ler on public.funcoes_tecnicas for select to authenticated
  using (public.eh_membro_academia(academia_id));
create policy modalidades_ler on public.modalidades for select to authenticated
  using (public.eh_membro_academia(academia_id));

grant select on public.professores, public.professores_perfil_tecnico, public.professores_modalidades,
  public.professores_disponibilidades, public.professores_historico, public.professores_documentos
  to authenticated;
create policy professores_ler on public.professores for select to authenticated
  using (public.tem_permissao(academia_id, 'professores.ver'));
create policy professores_perfil_ler on public.professores_perfil_tecnico for select to authenticated
  using (public.tem_permissao(academia_id, 'professores.ver'));
create policy professores_modalidades_ler on public.professores_modalidades for select to authenticated
  using (public.tem_permissao(academia_id, 'professores.ver'));
create policy professores_disponibilidades_ler on public.professores_disponibilidades for select to authenticated
  using (public.tem_permissao(academia_id, 'professores.ver'));
create policy professores_historico_ler on public.professores_historico for select to authenticated
  using (public.tem_permissao(academia_id, 'professores.ver'));
create policy professores_documentos_ler on public.professores_documentos for select to authenticated
  using (public.tem_permissao(academia_id, 'professores.documentos'));

-- Listagem (respeita o RLS de quem consulta). Idade é calculada, nunca gravada.
create view public.professores_listagem
with (security_invoker = true)
as
select
  p.id,
  p.academia_id,
  p.codigo,
  p.nome,
  p.nome_normalizado,
  p.apelido,
  p.apelido_normalizado,
  p.data_nascimento,
  extract(year from age(current_date, p.data_nascimento))::int as idade,
  p.cpf,
  p.whatsapp,
  p.email,
  p.foto_path,
  p.situacao,
  p.tipo_vinculo,
  p.publico,
  p.data_entrada,
  p.acesso_status,
  p.aluno_id,
  p.criado_em,
  ft.codigo as funcao_codigo,
  ft.nome as funcao_nome,
  ft.ordem as funcao_ordem,
  pt.faixa_id,
  coalesce(pt.graus, 0) as graus,
  f.nome as faixa_nome,
  f.cor_principal as faixa_cor_principal,
  f.cor_secundaria as faixa_cor_secundaria,
  f.padrao as faixa_padrao,
  f.cor_ponteira as faixa_cor_ponteira,
  f.ordem as faixa_ordem,
  coalesce((
    select array_agg(m.codigo order by m.ordem)
    from public.professores_modalidades pm
    join public.modalidades m on m.id = pm.modalidade_id
    where pm.professor_id = p.id
  ), '{}') as modalidades
from public.professores p
join public.funcoes_tecnicas ft on ft.id = p.funcao_tecnica_id
left join public.professores_perfil_tecnico pt on pt.professor_id = p.id
left join public.faixas f on f.id = pt.faixa_id;

grant select on public.professores_listagem to authenticated;

-- -----------------------------------------------------------------------------
-- Storage privado: {academia_id}/{professor_id}/{arquivo}
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('professores-documentos', 'professores-documentos', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy professores_documentos_ler on storage.objects for select to authenticated
  using (bucket_id = 'professores-documentos'
    and (public.tem_permissao(public._storage_academia(name), 'professores.documentos')
         or public.tem_permissao(public._storage_academia(name), 'professores.ver') and name like '%/foto-%'));

create policy professores_documentos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'professores-documentos'
    and (public.tem_permissao(public._storage_academia(name), 'professores.documentos')
         or public.tem_permissao(public._storage_academia(name), 'professores.editar') and name like '%/foto-%'));

create policy professores_documentos_remover on storage.objects for delete to authenticated
  using (bucket_id = 'professores-documentos'
    and (public.tem_permissao(public._storage_academia(name), 'professores.documentos')
         or public.tem_permissao(public._storage_academia(name), 'professores.editar') and name like '%/foto-%'));
