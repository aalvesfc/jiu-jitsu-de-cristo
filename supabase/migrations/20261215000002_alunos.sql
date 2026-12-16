-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0002
-- Domínio de alunos: faixas, objetivos, alunos e tabelas satélites, responsáveis,
-- documentos legais versionados, aceites, histórico, auditoria e rate limit.
-- Toda tabela filha carrega academia_id com FK composta (aluno_id, academia_id)
-- para impedir mistura de dados entre academias.
-- =============================================================================

create type public.situacao_aluno as enum (
  'pendente', 'ativo', 'inativo', 'suspenso', 'rejeitado', 'arquivado'
);

-- -----------------------------------------------------------------------------
-- Referências configuráveis por academia
-- -----------------------------------------------------------------------------

create table public.faixas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete cascade,
  codigo text not null check (codigo ~ '^[a-z_]{3,40}$'),
  nome text not null,
  categoria text not null check (categoria in ('adulta', 'infantil')),
  ordem smallint not null,
  -- Representação visual: cor principal, cor secundária (listra ou blocos),
  -- padrão e cor da ponteira (onde ficam os graus).
  cor_principal text not null check (cor_principal ~ '^#[0-9A-Fa-f]{6}$'),
  cor_secundaria text check (cor_secundaria is null or cor_secundaria ~ '^#[0-9A-Fa-f]{6}$'),
  padrao text not null default 'solida' check (padrao in ('solida', 'listra', 'blocos')),
  cor_ponteira text not null default '#111111' check (cor_ponteira ~ '^#[0-9A-Fa-f]{6}$'),
  max_graus smallint not null default 4 check (max_graus between 0 and 10),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (academia_id, codigo),
  unique (id, academia_id)
);
create trigger faixas_atualizado_em before update on public.faixas
  for each row execute function public.definir_atualizado_em();

create table public.objetivos_esportivos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete cascade,
  codigo text not null check (codigo ~ '^[a-z_]{3,40}$'),
  nome text not null,
  ordem smallint not null default 0,
  ativo boolean not null default true,
  unique (academia_id, codigo),
  unique (id, academia_id)
);

-- -----------------------------------------------------------------------------
-- Responsáveis legais (N:N com alunos; sem conta nesta fase)
-- -----------------------------------------------------------------------------

create table public.responsaveis (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete restrict,
  nome text not null check (char_length(nome) between 3 and 150),
  nome_normalizado text generated always as (public.normalizar_texto(nome)) stored,
  cpf text check (cpf is null or public.cpf_valido(cpf)),
  whatsapp text check (whatsapp is null or whatsapp ~ '^55\d{10,11}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  usuario_id uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null,
  unique (id, academia_id)
);
create index responsaveis_academia_cpf on public.responsaveis (academia_id, cpf) where cpf is not null;
create index responsaveis_nome_trgm on public.responsaveis using gin (nome_normalizado extensions.gin_trgm_ops);
create trigger responsaveis_atualizado_em before update on public.responsaveis
  for each row execute function public.definir_atualizado_em();

-- -----------------------------------------------------------------------------
-- Alunos
-- -----------------------------------------------------------------------------

create table public.alunos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete restrict,
  unidade_id uuid,
  matricula text,
  nome text not null check (char_length(nome) between 3 and 150),
  nome_normalizado text generated always as (public.normalizar_texto(nome)) stored,
  data_nascimento date not null check (data_nascimento > date '1900-01-01'),
  sexo text check (sexo in ('masculino', 'feminino', 'outro', 'nao_informado')),
  cpf text check (cpf is null or public.cpf_valido(cpf)),
  whatsapp text check (whatsapp is null or whatsapp ~ '^55\d{10,11}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  foto_path text,

  situacao public.situacao_aluno not null default 'pendente',
  situacao_alterada_em timestamptz not null default now(),
  situacao_motivo text,

  -- Como o cadastro chegou e como a pessoa conheceu o CJJ.
  canal_cadastro text not null default 'formulario_publico'
    check (canal_cadastro in ('formulario_publico', 'administrativo')),
  origem_conhecimento text check (origem_conhecimento in
    ('familia_da_graca', 'indicacao_amigos', 'instagram', 'whatsapp', 'eventos', 'outros')),
  origem_outro text check (char_length(origem_outro) <= 200),
  observacoes text check (char_length(observacoes) <= 2000),

  -- Fluxo de análise
  correcao_solicitada boolean not null default false,
  correcao_motivo text,
  correcao_solicitada_em timestamptz,
  duplicidade_status text not null default 'nenhuma'
    check (duplicidade_status in ('nenhuma', 'suspeita', 'descartada')),
  duplicado_de uuid references public.alunos (id) on delete set null,
  autorizacao_responsavel text not null default 'nao_aplicavel'
    check (autorizacao_responsavel in ('nao_aplicavel', 'pendente', 'confirmada')),

  data_entrada date,
  aprovado_em timestamptz,
  aprovado_por uuid references auth.users (id) on delete set null,

  -- Vínculo futuro com uma conta (portal do aluno). Cadastro não depende disso.
  usuario_id uuid references public.perfis (id) on delete set null,

  anonimizado_em timestamptz,
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null,

  unique (id, academia_id),
  foreign key (unidade_id, academia_id) references public.unidades (id, academia_id)
);
create unique index alunos_matricula_unica on public.alunos (academia_id, matricula) where matricula is not null;
create index alunos_academia_situacao on public.alunos (academia_id, situacao, criado_em desc);
create index alunos_academia_criado on public.alunos (academia_id, criado_em desc);
create index alunos_academia_nascimento on public.alunos (academia_id, data_nascimento);
create index alunos_nome_trgm on public.alunos using gin (nome_normalizado extensions.gin_trgm_ops);
create index alunos_cpf on public.alunos (academia_id, cpf) where cpf is not null;
create index alunos_whatsapp on public.alunos (academia_id, whatsapp) where whatsapp is not null;
create index alunos_email on public.alunos (academia_id, lower(email)) where email is not null;
create index alunos_nome_nascimento on public.alunos (academia_id, nome_normalizado, data_nascimento);
create trigger alunos_atualizado_em before update on public.alunos
  for each row execute function public.definir_atualizado_em();

-- Data de nascimento futura é recusada (CHECK não pode usar current_date).
create or replace function public.validar_aluno()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.data_nascimento > current_date then
    raise exception 'A data de nascimento não pode ser futura.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and old.matricula is not null and new.matricula is distinct from old.matricula then
    raise exception 'A matrícula não pode ser alterada.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.situacao is distinct from old.situacao then
    new.situacao_alterada_em := now();
  end if;
  return new;
end
$$;
create trigger alunos_validar before insert or update on public.alunos
  for each row execute function public.validar_aluno();

create table public.alunos_enderecos (
  aluno_id uuid primary key,
  academia_id uuid not null,
  cep text check (cep is null or cep ~ '^\d{8}$'),
  logradouro text check (char_length(logradouro) <= 200),
  numero text check (char_length(numero) <= 20),
  complemento text check (char_length(complemento) <= 100),
  bairro text check (char_length(bairro) <= 100),
  cidade text check (char_length(cidade) <= 100),
  estado text check (estado is null or estado ~ '^[A-Z]{2}$'),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null,
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade
);
create trigger alunos_enderecos_atualizado_em before update on public.alunos_enderecos
  for each row execute function public.definir_atualizado_em();

create table public.alunos_perfil_esportivo (
  aluno_id uuid primary key,
  academia_id uuid not null,
  ja_praticou boolean not null default false,
  tempo_experiencia text check (tempo_experiencia in
    ('menos_6_meses', '6_a_12_meses', '1_a_2_anos', '2_a_5_anos', 'mais_5_anos')),
  academia_anterior text check (char_length(academia_anterior) <= 150),
  -- Graduação declarada pelo aluno (depende de validação).
  faixa_declarada_id uuid,
  graus_declarados smallint not null default 0 check (graus_declarados between 0 and 10),
  -- Graduação validada pela equipe técnica/administrativa.
  faixa_validada_id uuid,
  graus_validados smallint check (graus_validados between 0 and 10),
  graduacao_validada_em timestamptz,
  graduacao_validada_por uuid references auth.users (id) on delete set null,
  peso_kg numeric(5, 2) check (peso_kg between 10 and 300),
  altura_cm smallint check (altura_cm between 50 and 250),
  objetivo_outro text check (char_length(objetivo_outro) <= 200),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null,
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade,
  foreign key (faixa_declarada_id, academia_id) references public.faixas (id, academia_id),
  foreign key (faixa_validada_id, academia_id) references public.faixas (id, academia_id)
);
create index alunos_perfil_faixa_validada on public.alunos_perfil_esportivo (faixa_validada_id);
create index alunos_perfil_faixa_declarada on public.alunos_perfil_esportivo (faixa_declarada_id);
create trigger alunos_perfil_esportivo_atualizado_em before update on public.alunos_perfil_esportivo
  for each row execute function public.definir_atualizado_em();

-- Graus nunca passam do máximo configurado na faixa.
create or replace function public.validar_graus()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_max smallint;
begin
  if new.faixa_declarada_id is not null then
    select max_graus into v_max from public.faixas where id = new.faixa_declarada_id;
    if new.graus_declarados > v_max then
      raise exception 'A faixa declarada permite no máximo % grau(s).', v_max using errcode = 'P0001';
    end if;
  end if;
  if new.faixa_validada_id is not null and new.graus_validados is not null then
    select max_graus into v_max from public.faixas where id = new.faixa_validada_id;
    if new.graus_validados > v_max then
      raise exception 'A faixa validada permite no máximo % grau(s).', v_max using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$$;
create trigger alunos_perfil_validar_graus before insert or update on public.alunos_perfil_esportivo
  for each row execute function public.validar_graus();

create table public.alunos_objetivos (
  aluno_id uuid not null,
  objetivo_id uuid not null,
  academia_id uuid not null,
  primary key (aluno_id, objetivo_id),
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade,
  foreign key (objetivo_id, academia_id) references public.objetivos_esportivos (id, academia_id)
);

-- Saúde: tabela separada, acesso só com permissão específica.
create table public.alunos_saude (
  aluno_id uuid primary key,
  academia_id uuid not null,
  possui_lesao boolean not null default false,
  lesao_descricao text check (char_length(lesao_descricao) <= 1000),
  possui_condicao boolean not null default false,
  condicao_descricao text check (char_length(condicao_descricao) <= 1000),
  cuidados_complementares text check (char_length(cuidados_complementares) <= 1000),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null,
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade
);
create trigger alunos_saude_atualizado_em before update on public.alunos_saude
  for each row execute function public.definir_atualizado_em();

create table public.alunos_contatos_emergencia (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null,
  academia_id uuid not null,
  nome text not null check (char_length(nome) between 2 and 150),
  telefone text not null check (telefone ~ '^55\d{10,11}$'),
  relacionamento text check (char_length(relacionamento) <= 60),
  ordem smallint not null default 1,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade
);
create index alunos_contatos_emergencia_aluno on public.alunos_contatos_emergencia (aluno_id);
create trigger alunos_contatos_emergencia_atualizado_em before update on public.alunos_contatos_emergencia
  for each row execute function public.definir_atualizado_em();

create table public.alunos_responsaveis (
  aluno_id uuid not null,
  responsavel_id uuid not null,
  academia_id uuid not null,
  parentesco text check (char_length(parentesco) <= 60),
  principal boolean not null default true,
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  primary key (aluno_id, responsavel_id),
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade,
  foreign key (responsavel_id, academia_id) references public.responsaveis (id, academia_id) on delete cascade
);
create index alunos_responsaveis_responsavel on public.alunos_responsaveis (responsavel_id);

-- Observações internas da equipe (separadas das observações do aluno).
create table public.alunos_observacoes (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null,
  academia_id uuid not null,
  texto text not null check (char_length(texto) between 1 and 2000),
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade
);
create index alunos_observacoes_aluno on public.alunos_observacoes (aluno_id, criado_em desc);

-- -----------------------------------------------------------------------------
-- Documentos legais versionados e aceites
-- -----------------------------------------------------------------------------

create table public.documentos_legais (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete cascade,
  codigo text not null check (codigo ~ '^[a-z_]{3,40}$'),
  nome text not null,
  descricao text,
  -- obrigatorio = impede o cadastro sem aceite. uso de imagem é opcional.
  obrigatorio boolean not null default true,
  aplica_a text not null default 'todos' check (aplica_a in ('todos', 'menores')),
  -- Quem precisa aceitar quando o aluno é menor de idade.
  aceite_menor_por text not null default 'responsavel' check (aceite_menor_por in ('responsavel', 'aluno')),
  ordem smallint not null default 0,
  ativo boolean not null default true,
  unique (academia_id, codigo),
  unique (id, academia_id)
);

create table public.documentos_legais_versoes (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null,
  academia_id uuid not null,
  versao integer not null check (versao >= 1),
  titulo text not null check (char_length(titulo) between 3 and 200),
  conteudo text not null check (char_length(conteudo) between 10 and 50000),
  status text not null default 'rascunho' check (status in ('rascunho', 'aprovado', 'arquivado')),
  provisorio boolean not null default true,
  aprovado_em timestamptz,
  aprovado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  unique (documento_id, versao),
  unique (id, academia_id),
  foreign key (documento_id, academia_id) references public.documentos_legais (id, academia_id) on delete cascade,
  check (status <> 'aprovado' or not provisorio)
);
create unique index documentos_uma_versao_aprovada on public.documentos_legais_versoes (documento_id)
  where status = 'aprovado';

-- Versão aprovada ou arquivada não muda de texto (o aceite aponta para ela).
create or replace function public.proteger_versao_documento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('aprovado', 'arquivado')
     and (new.conteudo is distinct from old.conteudo or new.titulo is distinct from old.titulo
          or new.versao is distinct from old.versao) then
    raise exception 'Versões aprovadas não podem ser editadas. Crie uma nova versão.' using errcode = 'P0001';
  end if;
  if old.status = 'arquivado' and new.status <> 'arquivado' then
    raise exception 'Versões arquivadas não podem ser reativadas.' using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger documentos_versoes_proteger before update on public.documentos_legais_versoes
  for each row execute function public.proteger_versao_documento();

create table public.alunos_aceites (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null,
  academia_id uuid not null,
  documento_versao_id uuid not null,
  decisao text not null default 'aceito' check (decisao in ('aceito', 'recusado')),
  aceito_por_tipo text not null check (aceito_por_tipo in ('aluno', 'responsavel', 'administrativo')),
  aceito_por_nome text not null check (char_length(aceito_por_nome) between 2 and 150),
  responsavel_id uuid,
  forma_confirmacao text not null check (forma_confirmacao in
    ('formulario_publico', 'link_responsavel', 'presencial', 'cadastro_administrativo')),
  registrado_por uuid references auth.users (id) on delete set null,
  ip_hash text,
  user_agent text check (char_length(user_agent) <= 300),
  aceito_em timestamptz not null default now(),
  revogado_em timestamptz,
  revogado_por uuid references auth.users (id) on delete set null,
  motivo_revogacao text check (char_length(motivo_revogacao) <= 500),
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade,
  foreign key (documento_versao_id, academia_id) references public.documentos_legais_versoes (id, academia_id),
  foreign key (responsavel_id, academia_id) references public.responsaveis (id, academia_id)
);
create index alunos_aceites_aluno on public.alunos_aceites (aluno_id, aceito_em desc);

-- Link de confirmação enviado ao responsável legal (token guardado só como hash).
create table public.autorizacoes_responsavel (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null,
  academia_id uuid not null,
  responsavel_id uuid not null,
  token_hash text not null unique,
  status text not null default 'pendente' check (status in ('pendente', 'confirmada', 'revogada')),
  expira_em timestamptz not null,
  confirmada_em timestamptz,
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade,
  foreign key (responsavel_id, academia_id) references public.responsaveis (id, academia_id) on delete cascade
);
create index autorizacoes_responsavel_aluno on public.autorizacoes_responsavel (aluno_id, criado_em desc);

-- Arquivos anexados (Storage privado: bucket alunos-documentos).
create table public.alunos_documentos (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null,
  academia_id uuid not null,
  titulo text not null check (char_length(titulo) between 2 and 150),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  tamanho_bytes integer not null check (tamanho_bytes between 1 and 10485760),
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  removido_em timestamptz,
  removido_por uuid references auth.users (id) on delete set null,
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade
);
create index alunos_documentos_aluno on public.alunos_documentos (aluno_id) where removido_em is null;

-- -----------------------------------------------------------------------------
-- Histórico do aluno e auditoria geral (sem CPF, saúde ou documentos)
-- -----------------------------------------------------------------------------

create table public.alunos_historico (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null,
  academia_id uuid not null,
  tipo text not null check (char_length(tipo) <= 60),
  descricao text not null check (char_length(descricao) <= 1000),
  dados jsonb not null default '{}'::jsonb,
  usuario_id uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (aluno_id, academia_id) references public.alunos (id, academia_id) on delete cascade
);
create index alunos_historico_aluno on public.alunos_historico (aluno_id, criado_em desc);

create table public.logs_auditoria (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid references public.academias (id) on delete cascade,
  usuario_id uuid references auth.users (id) on delete set null,
  acao text not null check (char_length(acao) <= 80),
  entidade text check (char_length(entidade) <= 60),
  entidade_id uuid,
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);
create index logs_auditoria_academia on public.logs_auditoria (academia_id, criado_em desc);

-- Contador de requisições (rate limit do formulário público). Chave = hash.
create table public.limites_requisicoes (
  chave text not null,
  janela_inicio timestamptz not null,
  contagem integer not null default 0,
  primary key (chave, janela_inicio)
);
