-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0001
-- Base: extensões, academias/unidades, perfis, funções e permissões.
-- Segurança desde o início: nada é acessível para "anon"; RLS em todas as
-- tabelas; acesso concedido apenas por permissão efetiva (funções + individuais).
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- Nada criado daqui em diante fica exposto por padrão: cada tabela/função
-- recebe GRANT explícito. (O Supabase Cloud concede tudo a anon/authenticated
-- por padrão; aqui revertemos isso.)
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

-- -----------------------------------------------------------------------------
-- Utilitários
-- -----------------------------------------------------------------------------

-- Texto normalizado para busca (minúsculas, sem acento). Imutável para índice.
create or replace function public.normalizar_texto(p_texto text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_texto, '')))
$$;

-- Lê um campo de texto de um jsonb, com trim e '' => null.
create or replace function public.jtexto(p_dados jsonb, p_chave text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(p_dados ->> p_chave), '')
$$;

create or replace function public.cpf_valido(p_cpf text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  d int[];
  s int;
  r int;
  i int;
begin
  if p_cpf is null or p_cpf !~ '^\d{11}$' or p_cpf ~ '^(\d)\1{10}$' then
    return false;
  end if;
  for i in 1..11 loop
    d[i] := substr(p_cpf, i, 1)::int;
  end loop;
  s := 0;
  for i in 1..9 loop s := s + d[i] * (11 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  if r <> d[10] then return false; end if;
  s := 0;
  for i in 1..10 loop s := s + d[i] * (12 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  return r = d[11];
end
$$;

create or replace function public.definir_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end
$$;

-- -----------------------------------------------------------------------------
-- Academias e unidades (isolamento por academia; fase 1 usa só uma)
-- -----------------------------------------------------------------------------

create table public.academias (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  nome text not null check (char_length(nome) between 2 and 120),
  nome_abreviado text not null check (char_length(nome_abreviado) between 1 and 30),
  sigla_matricula text not null default 'CJJ' check (sigla_matricula ~ '^[A-Z]{2,6}$'),
  -- Próximo número de matrícula. Incrementado com bloqueio de linha;
  -- nunca decrementa, então uma matrícula jamais é reutilizada.
  proxima_matricula bigint not null default 1 check (proxima_matricula >= 1),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create trigger academias_atualizado_em before update on public.academias
  for each row execute function public.definir_atualizado_em();

create table public.unidades (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete restrict,
  nome text not null check (char_length(nome) between 2 and 120),
  principal boolean not null default false,
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, academia_id)
);
create unique index unidades_uma_principal on public.unidades (academia_id) where principal;
create trigger unidades_atualizado_em before update on public.unidades
  for each row execute function public.definir_atualizado_em();

create table public.configuracoes_academia (
  academia_id uuid primary key references public.academias (id) on delete cascade,
  telefone text check (telefone is null or telefone ~ '^55\d{10,11}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  logo_path text,
  cep text check (cep is null or cep ~ '^\d{8}$'),
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  estado text check (estado is null or estado ~ '^[A-Z]{2}$'),
  inscricoes_abertas boolean not null default true,
  mensagem_boas_vindas text not null default
    'Seja bem-vindo ao CJJ — Jiu-Jitsu de Cristo. Preencha seus dados para fazer parte da nossa equipe.',
  mensagem_confirmacao text not null default
    'Cadastro realizado com sucesso! Sua inscrição foi recebida pela equipe do CJJ — Jiu-Jitsu de Cristo. Em breve, entraremos em contato com você.',
  -- Campos opcionais exibidos no formulário público.
  campos_opcionais jsonb not null default
    '{"sexo": true, "cpf": true, "email": true, "endereco": true, "peso_altura": true}'::jsonb,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null
);
create trigger configuracoes_academia_atualizado_em before update on public.configuracoes_academia
  for each row execute function public.definir_atualizado_em();

-- -----------------------------------------------------------------------------
-- Perfis de usuários (1:1 com auth.users). Aluno NÃO depende de conta.
-- -----------------------------------------------------------------------------

create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default '' check (char_length(nome) <= 120),
  email text,
  telefone text check (telefone is null or telefone ~ '^55\d{10,11}$'),
  avatar_path text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create trigger perfis_atualizado_em before update on public.perfis
  for each row execute function public.definir_atualizado_em();

-- Cria o perfil automaticamente quando um usuário é criado no Auth.
create or replace function public.criar_perfil_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfis (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nome', ''), new.email)
  on conflict (id) do nothing;
  return new;
end
$$;
create trigger auth_usuario_criado after insert on auth.users
  for each row execute function public.criar_perfil_usuario();

-- -----------------------------------------------------------------------------
-- Funções (papéis), permissões e atribuições
-- -----------------------------------------------------------------------------

create table public.funcoes (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[a-z_]{3,40}$'),
  nome text not null,
  descricao text,
  acessa_painel boolean not null default false,
  ordem smallint not null default 0
);

create table public.permissoes (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[a-z_]+(\.[a-z_]+)+$'),
  nome text not null,
  descricao text,
  modulo text not null,
  sensivel boolean not null default false,
  ordem smallint not null default 0
);

create table public.funcoes_permissoes (
  funcao_id uuid not null references public.funcoes (id) on delete cascade,
  permissao_id uuid not null references public.permissoes (id) on delete cascade,
  primary key (funcao_id, permissao_id)
);

-- Um usuário pode ter várias funções por academia.
create table public.usuarios_funcoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  academia_id uuid not null references public.academias (id) on delete cascade,
  funcao_id uuid not null references public.funcoes (id) on delete restrict,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  unique (usuario_id, academia_id, funcao_id)
);
create index usuarios_funcoes_usuario on public.usuarios_funcoes (usuario_id) where ativo;

-- Permissões individuais: concedida = true acrescenta; false revoga
-- (mesmo que uma função a conceda).
create table public.usuarios_permissoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  academia_id uuid not null references public.academias (id) on delete cascade,
  permissao_id uuid not null references public.permissoes (id) on delete cascade,
  concedida boolean not null,
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null,
  unique (usuario_id, academia_id, permissao_id)
);
create index usuarios_permissoes_usuario on public.usuarios_permissoes (usuario_id);

-- -----------------------------------------------------------------------------
-- Verificação de permissão (usada pelas políticas RLS e pelas funções)
-- -----------------------------------------------------------------------------

create or replace function public.tem_permissao(p_academia_id uuid, p_permissao text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth.uid() is not null
    and exists (select 1 from public.perfis p where p.id = auth.uid() and p.ativo)
    and exists (
      select 1 from public.academias ac where ac.id = p_academia_id and ac.ativa
    )
    and (
      exists (
        select 1
        from public.usuarios_permissoes up
        join public.permissoes pe on pe.id = up.permissao_id
        where up.usuario_id = auth.uid()
          and up.academia_id = p_academia_id
          and pe.codigo = p_permissao
          and up.concedida
      )
      or (
        exists (
          select 1
          from public.usuarios_funcoes uf
          join public.funcoes_permissoes fp on fp.funcao_id = uf.funcao_id
          join public.permissoes pe on pe.id = fp.permissao_id
          where uf.usuario_id = auth.uid()
            and uf.academia_id = p_academia_id
            and uf.ativo
            and pe.codigo = p_permissao
        )
        and not exists (
          select 1
          from public.usuarios_permissoes up
          join public.permissoes pe on pe.id = up.permissao_id
          where up.usuario_id = auth.uid()
            and up.academia_id = p_academia_id
            and pe.codigo = p_permissao
            and not up.concedida
        )
      )
    )
$$;

-- Permissões efetivas do usuário logado numa academia (para a interface).
create or replace function public.minhas_permissoes(p_academia_id uuid)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select pe.codigo
  from public.permissoes pe
  where public.tem_permissao(p_academia_id, pe.codigo)
$$;

-- Academias em que o usuário logado tem alguma função ativa.
create or replace function public.minhas_academias()
returns table (academia_id uuid, slug text, nome text, nome_abreviado text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct ac.id, ac.slug, ac.nome, ac.nome_abreviado
  from public.usuarios_funcoes uf
  join public.academias ac on ac.id = uf.academia_id and ac.ativa
  join public.perfis p on p.id = uf.usuario_id and p.ativo
  where uf.usuario_id = auth.uid() and uf.ativo
$$;

create or replace function public.eh_membro_academia(p_academia_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.minhas_academias() m where m.academia_id = p_academia_id)
$$;

-- Impede que a academia fique sem nenhum administrador ativo.
create or replace function public.proteger_ultimo_administrador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_academia uuid := old.academia_id;
  v_funcao_admin uuid;
  v_restantes int;
begin
  select id into v_funcao_admin from public.funcoes where codigo = 'administrador';
  if old.funcao_id <> v_funcao_admin or not old.ativo then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.ativo and new.funcao_id = v_funcao_admin then
    return new;
  end if;
  select count(*) into v_restantes
  from public.usuarios_funcoes uf
  join public.perfis p on p.id = uf.usuario_id and p.ativo
  where uf.academia_id = v_academia
    and uf.funcao_id = v_funcao_admin
    and uf.ativo
    and uf.id <> old.id;
  if v_restantes = 0 then
    raise exception 'A academia precisa manter pelo menos um administrador ativo.'
      using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end
$$;
create trigger usuarios_funcoes_ultimo_admin
  before update or delete on public.usuarios_funcoes
  for each row execute function public.proteger_ultimo_administrador();
