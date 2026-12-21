-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0016 (versão 1.2.0)
-- Contas do CJJ na importação financeira (plano docs/planos/contas-do-cjj.md).
--
-- Antes: o lado do CJJ numa movimentação era decidido só pelo NOME do titular.
-- Quando a conta do CJJ está no nome de uma pessoa, um Pix dessa pessoa para o
-- CJJ (aporte) tinha "o mesmo nome dos dois lados" e era IGNORADO em silêncio.
--
-- Agora:
--   1. financeiro_contas: banco + agência + conta de cada conta do CJJ.
--   2. _financeiro_conta_do_cjj: compara a conta lida pela IA com as contas
--      cadastradas (só dígitos, sem zeros à esquerda, tolerando o dígito
--      verificador; o banco precisa conferir, porque quase todo banco digital
--      usa a agência 0001). Resultado: confirmada | provavel | duvida | nao |
--      sem_dado.
--   3. financeiro_importacao_processar (nova versão, mesma assinatura):
--      a conta é o critério principal, o nome é a reserva, e "mesmo nome dos
--      dois lados" sem prova pela conta vira PENDÊNCIA (nunca ignorado).
--      Transferência entre duas contas confirmadas do CJJ é contada em
--      transferencias_internas (não muda o saldo). As contas das contrapartes
--      ficam mascaradas (4 últimos dígitos) nas pendências.
--   4. financeiro_documento_liberar: documento sem lançamento e sem pendência
--      (aberta ou resolvida) pode ser liberado para novo envio.
--
-- Plano de volta (não há "down" automático no Supabase; rodar numa migration
-- nova, nesta ordem, só depois de conferir o backup):
--   a) recriar financeiro_importacao_processar com o corpo da migration 0013;
--   b) drop function financeiro_documento_liberar(uuid),
--      financeiro_conta_salvar(uuid, text, text, text, text, text),
--      financeiro_conta_desativar(uuid), _financeiro_conta_do_cjj(...),
--      _financeiro_mascarar_item(jsonb), _financeiro_mascarar_conta(text),
--      _financeiro_num_confere(text, text), _financeiro_num_norm(text),
--      _financeiro_banco_confere(...), _financeiro_banco_codigo(text, text),
--      _financeiro_banco_norm(text);
--   c) alter table financeiro_importacao_documentos drop column transferencias_internas;
--   d) drop table financeiro_contas (perde as contas cadastradas: anotar antes).
-- =============================================================================

set lock_timeout = '5s';
set statement_timeout = '60s';

-- -----------------------------------------------------------------------------
-- 1. Tabela das contas do CJJ
-- -----------------------------------------------------------------------------

create table public.financeiro_contas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete restrict,
  apelido text not null check (char_length(apelido) between 1 and 60),
  banco_nome text not null check (char_length(banco_nome) between 2 and 120),
  banco_codigo text check (banco_codigo ~ '^\d{3}$'),
  agencia text not null check (agencia ~ '^\d{1,6}$'),
  conta text not null check (conta ~ '^\d{3,20}$'),
  ativa boolean not null default true,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  desativado_por uuid references auth.users (id) on delete set null,
  desativado_em timestamptz,
  unique (id, academia_id),
  check (ativa or desativado_em is not null)
);
comment on table public.financeiro_contas is
  'Contas bancárias do CJJ usadas para reconhecer o lado do CJJ na importação. Dado pessoal quando a conta é de pessoa física (LGPD): leitura só com financeiro.ver; escrita só por função.';

create index financeiro_contas_academia on public.financeiro_contas (academia_id, ativa);
create index financeiro_contas_criado_por on public.financeiro_contas (criado_por);
create index financeiro_contas_desativado_por on public.financeiro_contas (desativado_por);
-- A mesma conta não fica ativa duas vezes (defesa extra; a função compara com tolerância).
create unique index financeiro_contas_unica_ativa on public.financeiro_contas
  (academia_id, coalesce(banco_codigo, lower(banco_nome)), ltrim(agencia, '0'), ltrim(conta, '0'))
  where ativa;

create trigger financeiro_contas_atualizado_em before update on public.financeiro_contas
  for each row execute function public.definir_atualizado_em();

alter table public.financeiro_contas enable row level security;
alter table public.financeiro_contas force row level security;
revoke all on public.financeiro_contas from anon, authenticated;
grant select on public.financeiro_contas to authenticated;
create policy financeiro_contas_ler on public.financeiro_contas for select to authenticated
  using (public.tem_permissao(academia_id, 'financeiro.ver'));

-- Resumo do documento: transferências entre contas do CJJ deixam de ser "ignoradas".
alter table public.financeiro_importacao_documentos
  add column transferencias_internas integer not null default 0;

-- -----------------------------------------------------------------------------
-- 2. Utilitários internos (sem permissão de execução para o app)
-- -----------------------------------------------------------------------------

-- Nome do banco normalizado: sem acento, sem pontuação e sem palavras genéricas.
create or replace function public._financeiro_banco_norm(p_nome text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(string_agg(t.w, ' ' order by t.n), '')
  from regexp_split_to_table(regexp_replace(public.normalizar_texto(coalesce(p_nome, '')), '[^a-z0-9]+', ' ', 'g'), ' ')
    with ordinality as t (w, n)
  where t.w <> '' and t.w not in ('banco', 'bank', 's', 'a', 'sa', 'ltda', 'me', 'de', 'do', 'da', 'dos', 'das',
    'instituicao', 'pagamento', 'pagamentos', 'ip', 'multiplo', 'digital', 'cctvm', 'dtvm', 'cfi', 'scd')
$$;

-- Código COMPE (3 dígitos): o informado, se válido; senão pelo nome dos bancos mais comuns.
create or replace function public._financeiro_banco_codigo(p_codigo text, p_nome text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when btrim(coalesce(p_codigo, '')) ~ '^\d{3}$' then btrim(p_codigo)
    else (
      select x.codigo
      from (values
        ('336', '\mc6\M'),
        ('260', '\mnubank\M|\mnu pagamentos\M|^nu$'),
        ('102', '\mxp\M'),
        ('077', '\minter\M'),
        ('001', '\mbanco do brasil\M|^bb\M'),
        ('104', '\mcaixa\M|\mcef\M'),
        ('237', '\mbradesco\M'),
        ('341', '\mitau\M'),
        ('033', '\msantander\M'),
        ('290', '\mpagseguro\M|\mpagbank\M'),
        ('323', '\mmercado ?pago\M'),
        ('380', '\mpicpay\M'),
        ('756', '\msicoob\M'),
        ('748', '\msicredi\M'),
        ('208', '\mbtg\M')
      ) as x (codigo, padrao)
      where regexp_replace(public.normalizar_texto(coalesce(p_nome, '')), '[^a-z0-9]+', ' ', 'g') ~ x.padrao
      limit 1
    )
  end
$$;

-- O banco lido confere com o banco da conta do CJJ? null = banco ilegível.
create or replace function public._financeiro_banco_confere(
  p_conta_codigo text, p_conta_nome text, p_lido_codigo text, p_lido_nome text
)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_kc text := public._financeiro_banco_codigo(p_conta_codigo, p_conta_nome);
  v_kl text := public._financeiro_banco_codigo(p_lido_codigo, p_lido_nome);
  v_nc text := public._financeiro_banco_norm(p_conta_nome);
  v_nl text := public._financeiro_banco_norm(p_lido_nome);
begin
  if v_kl is null and v_nl = '' then return null; end if;
  if v_kc is not null and v_kl is not null then return v_kc = v_kl; end if;
  if v_nc = '' or v_nl = '' then return null; end if;
  return v_nc = v_nl
    or (' ' || v_nl || ' ') like ('% ' || v_nc || ' %')
    or (' ' || v_nc || ' ') like ('% ' || v_nl || ' %');
end
$$;

-- Número (agência ou conta) só com dígitos e sem zeros à esquerda.
create or replace function public._financeiro_num_norm(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when regexp_replace(coalesce(p, ''), '\D', '', 'g') = '' then null
    when regexp_replace(p, '\D', '', 'g') ~ '^0+$' then '0'
    else ltrim(regexp_replace(p, '\D', '', 'g'), '0')
  end
$$;

-- Dois números conferem, tolerando o dígito verificador em um dos lados
-- ("8765432-1" = "87654321"; "8765432" = "87654321").
create or replace function public._financeiro_num_confere(p_a text, p_b text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_a is not null and p_b is not null and (
    p_a = p_b
    or (char_length(p_b) >= 4 and char_length(p_a) = char_length(p_b) - 1 and p_a = left(p_b, -1))
    or (char_length(p_a) >= 4 and char_length(p_b) = char_length(p_a) - 1 and p_b = left(p_a, -1))
  )
$$;

-- Conta mascarada para guardar ou registrar: só os 4 últimos dígitos.
create or replace function public._financeiro_mascarar_conta(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p is null then null
    -- número inteiro com mais de 4 dígitos, ou já mascarado na origem ("****4321")
    when char_length(regexp_replace(p, '\D', '', 'g')) > 4
      or (p ~ '[*xX•]' and regexp_replace(p, '\D', '', 'g') <> '') then '****' || right(regexp_replace(p, '\D', '', 'g'), 4)
    else '****'
  end
$$;

-- Item lido com as contas das contrapartes mascaradas (para financeiro_pendencias.dados).
create or replace function public._financeiro_mascarar_item(p_item jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_item) <> 'object' then p_item else
    p_item
    || case when public.jtexto(p_item, 'conta_origem') is null then '{}'::jsonb
            else jsonb_build_object('conta_origem', public._financeiro_mascarar_conta(public.jtexto(p_item, 'conta_origem'))) end
    || case when public.jtexto(p_item, 'conta_destino') is null then '{}'::jsonb
            else jsonb_build_object('conta_destino', public._financeiro_mascarar_conta(public.jtexto(p_item, 'conta_destino'))) end
  end
$$;

-- A conta lida é do CJJ?
--   confirmada: conta e banco conferem (e a agência, se legível)
--   provavel:   conta completa confere e o banco está ilegível; ou conta
--               mascarada que confere com o final de uma única conta do CJJ
--               e o banco confere
--   duvida:     mascarada sem banco legível, ou mais de uma conta possível
--   nao:        a conta é legível e não é do CJJ
--   sem_dado:   conta ilegível ou nenhuma conta do CJJ cadastrada (usa o nome)
create or replace function public._financeiro_conta_do_cjj(
  p_academia_id uuid, p_banco_codigo text, p_banco_nome text, p_agencia text, p_conta text
)
returns table (resultado text, conta_id uuid)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_bruta text := regexp_replace(coalesce(p_conta, ''), '[\s.\-/]', '', 'g');
  v_cheia text;
  v_final text;
  v_ag text;
  c record;
  v_banco boolean;
  v_cn text;
  v_prov int := 0;
  v_prov_id uuid;
  v_cand int := 0;
  v_cand_id uuid;
  v_cand_banco boolean := true;
begin
  if not exists (select 1 from public.financeiro_contas f where f.academia_id = p_academia_id and f.ativa) then
    return query select 'sem_dado'::text, null::uuid;
    return;
  end if;

  -- "87654321X": X é o dígito verificador, não máscara.
  if v_bruta ~ '^\d+[xX]$' then v_bruta := left(v_bruta, -1); end if;
  if v_bruta ~ '^\d{3,20}$' then
    v_cheia := public._financeiro_num_norm(v_bruta);
  elsif v_bruta ~ '[*xX•]' then
    v_final := substring(v_bruta from '(\d{3,})$');
  end if;
  if v_cheia is null and v_final is null then
    return query select 'sem_dado'::text, null::uuid;
    return;
  end if;
  if btrim(coalesce(p_agencia, '')) ~ '^[\d\s.\-]{1,10}$' then
    v_ag := public._financeiro_num_norm(p_agencia);
  end if;

  for c in select f.id, f.banco_codigo, f.banco_nome, f.agencia, f.conta
           from public.financeiro_contas f
           where f.academia_id = p_academia_id and f.ativa loop
    if v_ag is not null and not public._financeiro_num_confere(v_ag, public._financeiro_num_norm(c.agencia)) then
      continue;
    end if;
    v_banco := public._financeiro_banco_confere(c.banco_codigo, c.banco_nome, p_banco_codigo, p_banco_nome);
    if v_banco is false then continue; end if;
    v_cn := public._financeiro_num_norm(c.conta);
    if v_cheia is not null then
      if public._financeiro_num_confere(v_cheia, v_cn) then
        if v_banco then
          return query select 'confirmada'::text, c.id;
          return;
        end if;
        v_prov := v_prov + 1;
        v_prov_id := c.id;
      end if;
    elsif v_cn like '%' || v_final or left(v_cn, -1) like '%' || v_final then
      v_cand := v_cand + 1;
      v_cand_id := c.id;
      if v_banco is null then v_cand_banco := false; end if;
    end if;
  end loop;

  if v_cheia is not null then
    return query select case when v_prov = 0 then 'nao' when v_prov = 1 then 'provavel' else 'duvida' end::text,
      case when v_prov = 1 then v_prov_id end;
  else
    return query select case when v_cand = 0 then 'nao' when v_cand = 1 and v_cand_banco then 'provavel' else 'duvida' end::text,
      case when v_cand = 1 and v_cand_banco then v_cand_id end;
  end if;
end
$$;

-- -----------------------------------------------------------------------------
-- 3. Cadastro das contas (só Administrador, auditado com a conta mascarada)
-- -----------------------------------------------------------------------------

create or replace function public.financeiro_conta_salvar(
  p_academia_id uuid, p_apelido text, p_banco_nome text, p_banco_codigo text, p_agencia text, p_conta text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_banco text := left(btrim(coalesce(p_banco_nome, '')), 120);
  v_codigo text := nullif(regexp_replace(coalesce(p_banco_codigo, ''), '\D', '', 'g'), '');
  v_agencia text := regexp_replace(coalesce(p_agencia, ''), '\D', '', 'g');
  v_conta text := regexp_replace(coalesce(p_conta, ''), '\D', '', 'g');
  v_apelido text := left(btrim(coalesce(p_apelido, '')), 60);
  v_id uuid;
  v_res text;
begin
  perform public._exigir(p_academia_id, 'financeiro.importar');
  if char_length(v_banco) < 2 or v_agencia = '' or v_conta = '' then
    raise exception 'Banco, agência e conta são obrigatórios.' using errcode = 'P0001';
  end if;
  if v_codigo is not null and v_codigo !~ '^\d{3}$' then
    raise exception 'Código do banco inválido (3 dígitos).' using errcode = 'P0001';
  end if;
  if v_agencia !~ '^\d{1,6}$' then
    raise exception 'Agência inválida.' using errcode = 'P0001';
  end if;
  if v_conta !~ '^\d{3,20}$' then
    raise exception 'Conta inválida.' using errcode = 'P0001';
  end if;
  v_codigo := coalesce(v_codigo, public._financeiro_banco_codigo(null, v_banco));
  if v_apelido = '' then v_apelido := left(v_banco, 60); end if;

  -- Serializa cadastros simultâneos da mesma academia (limite e duplicidade).
  perform 1 from public.configuracoes_academia where academia_id = p_academia_id for update;
  select r.resultado into v_res from public._financeiro_conta_do_cjj(p_academia_id, v_codigo, v_banco, v_agencia, v_conta) r;
  if v_res = 'confirmada' then
    raise exception 'Conta já cadastrada.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.financeiro_contas where academia_id = p_academia_id and ativa) >= 10 then
    raise exception 'No máximo 10 contas.' using errcode = 'P0001';
  end if;

  begin
    insert into public.financeiro_contas (academia_id, apelido, banco_nome, banco_codigo, agencia, conta, criado_por)
    values (p_academia_id, v_apelido, v_banco, v_codigo, v_agencia, v_conta, auth.uid())
    returning id into v_id;
  exception when unique_violation then
    raise exception 'Conta já cadastrada.' using errcode = 'P0001';
  end;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), 'financeiro.conta_cadastrada', 'financeiro_contas', v_id,
    jsonb_build_object('banco', v_banco, 'conta_final', right(v_conta, 4)));
  return v_id;
end
$$;

create or replace function public.financeiro_conta_desativar(p_conta_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.financeiro_contas%rowtype;
begin
  select * into c from public.financeiro_contas where id = p_conta_id for update;
  if c.id is null then raise exception 'Conta não encontrada.' using errcode = 'P0001'; end if;
  perform public._exigir(c.academia_id, 'financeiro.importar');
  if not c.ativa then return; end if;
  update public.financeiro_contas
  set ativa = false, desativado_em = now(), desativado_por = auth.uid()
  where id = c.id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (c.academia_id, auth.uid(), 'financeiro.conta_desativada', 'financeiro_contas', c.id,
    jsonb_build_object('banco', c.banco_nome, 'conta_final', right(c.conta, 4)));
end
$$;

-- -----------------------------------------------------------------------------
-- 4. Liberar documento para novo envio
-- Só documento processado que não gerou lançamento e não tem pendência aberta
-- ou resolvida (ex.: só linhas ignoradas). Sai do índice de SHA-256.
-- -----------------------------------------------------------------------------

create or replace function public.financeiro_documento_liberar(p_documento_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.financeiro_importacao_documentos%rowtype;
begin
  select * into d from public.financeiro_importacao_documentos where id = p_documento_id for update;
  if d.id is null then raise exception 'Documento não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(d.academia_id, 'financeiro.importar');
  if d.status <> 'processado' then
    raise exception 'Este documento já pode ser enviado de novo ou ainda está em processamento.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.financeiro_movimentacoes where importacao_documento_id = d.id)
     or exists (select 1 from public.financeiro_pendencias where documento_id = d.id and status <> 'descartada') then
    raise exception 'Este documento gerou lançamentos ou pendências e não pode ser reenviado.' using errcode = 'P0001';
  end if;
  update public.financeiro_importacao_documentos
  set status = 'erro', mensagem = 'Liberado para novo envio.'
  where id = d.id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (d.academia_id, auth.uid(), 'financeiro.documento_liberado', 'financeiro_importacao_documentos', d.id,
    jsonb_build_object('ignoradas', d.ignoradas, 'duplicidades', d.duplicidades, 'transferencias_internas', d.transferencias_internas));
end
$$;

-- -----------------------------------------------------------------------------
-- 5. Processamento com a regra nova (mesma assinatura da 0013)
--
-- p_leitura (já validada no servidor), campos novos opcionais (null se ilegível):
-- { tipo_documento, legivel, titular_extrato,
--   conta_extrato: { banco, banco_codigo, agencia, conta } | null,
--   movimentacoes: [ { ...campos da 0013...,
--     banco_codigo_origem, agencia_origem, conta_origem,
--     banco_codigo_destino, agencia_destino, conta_destino } ] }
--
-- Ordem de decisão (comprovante):
--   1. conta do recebedor é do CJJ e a do pagador não  -> entrada
--   2. conta do pagador é do CJJ e a do recebedor não  -> saída
--   3. as duas são contas confirmadas (diferentes) do CJJ -> transferência interna
--   4. contas ilegíveis ou nenhuma cadastrada          -> nome (reserva)
--   5. mesmo nome (titular) dos dois lados sem prova   -> pendência
-- Uma conta legível que NÃO é do CJJ anula o nome daquele lado.
-- -----------------------------------------------------------------------------

create or replace function public.financeiro_importacao_processar(p_documento_id uuid, p_caminho text, p_leitura jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_mesmo_nome constant text := 'Pix entre contas com o mesmo nome. Confirme se é aporte, retirada ou transferência entre contas do CJJ.';
  c_duvida constant text := 'Conta do CJJ não confirmada (conta mascarada, banco ilegível ou mais de uma conta do CJJ possível). Confirme a movimentação.';
  d public.financeiro_importacao_documentos%rowtype;
  v_titulares text[];
  v_exclusiva boolean;
  v_tipo_doc text := public.jtexto(p_leitura, 'tipo_documento');
  v_ncontas int;
  v_ce jsonb;
  v_ext_res text := 'sem_dado';
  v_ext_id uuid;
  v_ext_conta_ok boolean := false;
  v_extrato_cjj boolean := false;
  it jsonb;
  v_valor_txt text;
  v_valor numeric(14, 2);
  v_data date;
  v_hora time;
  v_pagador text;
  v_recebedor text;
  v_natureza text;
  v_situacao text;
  v_forma text;
  v_tipo text;
  v_nome text;
  v_motivo text;
  v_interna boolean;
  v_e2e text;
  v_ident text;
  v_aut text;
  v_desc text;
  v_pag_tit boolean;
  v_rec_tit boolean;
  v_sp text;
  v_cp uuid;
  v_sr text;
  v_cr uuid;
  v_s text;
  v_c uuid;
  v_tit boolean;
  v_existente uuid;
  v_possivel uuid;
  v_mov uuid;
  v_cad int := 0;
  v_dup int := 0;
  v_pend int := 0;
  v_ign int := 0;
  v_int int := 0;
  v_ent numeric(14, 2) := 0;
  v_sai numeric(14, 2) := 0;
begin
  select * into d from public.financeiro_importacao_documentos where id = p_documento_id for update;
  if d.id is null then raise exception 'Documento não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(d.academia_id, 'financeiro.importar');
  if d.status <> 'processando' then
    raise exception 'Documento já processado.' using errcode = 'P0001';
  end if;
  if p_caminho is null or p_caminho not like d.academia_id::text || '/importacoes/' || d.importacao_id::text || '/%' then
    raise exception 'Caminho de arquivo inválido.' using errcode = 'P0001';
  end if;
  select financeiro_titulares, financeiro_conta_exclusiva into v_titulares, v_exclusiva
  from public.configuracoes_academia where academia_id = d.academia_id;
  if cardinality(coalesce(v_titulares, '{}')) = 0 then
    raise exception 'Configure o titular que recebe os recursos antes de importar.' using errcode = 'P0001';
  end if;
  select count(*) into v_ncontas from public.financeiro_contas where academia_id = d.academia_id and ativa;

  update public.financeiro_importacao_documentos
  set caminho_arquivo = p_caminho,
      tipo_documento = case when v_tipo_doc in ('comprovante', 'extrato') then v_tipo_doc else 'outro' end
  where id = d.id;

  -- Documento ilegível ou que não é financeiro: uma pendência, nada cadastrado.
  if coalesce((p_leitura ->> 'legivel')::boolean, false) = false or v_tipo_doc not in ('comprovante', 'extrato')
     or jsonb_typeof(p_leitura -> 'movimentacoes') is distinct from 'array'
     or jsonb_array_length(p_leitura -> 'movimentacoes') = 0 then
    insert into public.financeiro_pendencias (academia_id, documento_id, motivo)
    values (d.academia_id, d.id, case
      when coalesce((p_leitura ->> 'legivel')::boolean, false) = false then 'Documento ilegível ou incompleto.'
      when v_tipo_doc not in ('comprovante', 'extrato') then 'Documento não reconhecido como extrato ou comprovante.'
      else 'Nenhuma movimentação encontrada no documento.' end);
    update public.financeiro_importacao_documentos
    set status = 'processado', pendencias = 1, processado_em = now(), mensagem = 'Documento enviado para pendências.'
    where id = d.id;
    return jsonb_build_object('cadastradas', 0, 'duplicidades', 0, 'pendencias', 1, 'ignoradas', 0, 'transferencias_internas', 0,
      'total_entradas', '0.00', 'total_saidas', '0.00', 'tipo_documento', coalesce(v_tipo_doc, 'outro'));
  end if;

  -- Extrato: a conta do próprio extrato decide; o nome do titular é a reserva.
  if v_tipo_doc = 'extrato' then
    v_ce := case when jsonb_typeof(p_leitura -> 'conta_extrato') = 'object' then p_leitura -> 'conta_extrato' else '{}'::jsonb end;
    select r.resultado, r.conta_id into v_ext_res, v_ext_id
    from public._financeiro_conta_do_cjj(d.academia_id, public.jtexto(v_ce, 'banco_codigo'), public.jtexto(v_ce, 'banco'),
      public.jtexto(v_ce, 'agencia'), public.jtexto(v_ce, 'conta')) r;
    v_ext_conta_ok := v_ext_res in ('confirmada', 'provavel');
    v_extrato_cjj := v_ext_conta_ok
      or (v_ext_res in ('sem_dado', 'duvida') and public._financeiro_eh_titular(public.jtexto(p_leitura, 'titular_extrato'), v_titulares));
  end if;

  for it in select * from jsonb_array_elements(p_leitura -> 'movimentacoes') loop
    v_valor_txt := public.jtexto(it, 'valor');
    v_pagador := left(public.jtexto(it, 'pagador'), 150);
    v_recebedor := left(public.jtexto(it, 'recebedor'), 150);
    v_natureza := public.jtexto(it, 'natureza');
    v_situacao := coalesce(public.jtexto(it, 'situacao'), 'desconhecida');
    v_e2e := upper(left(public.jtexto(it, 'e2e_id'), 64));
    v_ident := left(public.jtexto(it, 'identificador'), 100);
    v_aut := left(public.jtexto(it, 'autenticacao'), 120);
    v_tipo := null;
    v_nome := null;
    v_motivo := null;
    v_interna := false;
    v_data := null;
    v_hora := null;
    v_valor := null;

    -- Linhas de saldo e pagamentos não efetivados não viram lançamento.
    if coalesce((it ->> 'saldo')::boolean, false) then
      v_ign := v_ign + 1;
      continue;
    end if;
    if v_situacao in ('agendada', 'pendente', 'cancelada', 'recusada') then
      v_ign := v_ign + 1;
      continue;
    end if;

    begin
      if v_valor_txt ~ '^\d{1,12}(\.\d{1,2})?$' then v_valor := v_valor_txt::numeric(14, 2); end if;
      v_data := (it ->> 'data')::date;
      if public.jtexto(it, 'hora') ~ '^\d{2}:\d{2}(:\d{2})?$' then v_hora := (it ->> 'hora')::time; end if;
    exception when others then
      v_data := null;
    end;

    -- Quem é o CJJ nesta movimentação? Conta primeiro, nome como reserva.
    v_pag_tit := public._financeiro_eh_titular(v_pagador, v_titulares);
    v_rec_tit := public._financeiro_eh_titular(v_recebedor, v_titulares);

    if v_tipo_doc = 'extrato' then
      if v_extrato_cjj and v_natureza in ('credito', 'debito') then
        if v_natureza = 'credito' then
          v_tipo := 'entrada';
          v_nome := v_pagador;
          v_tit := v_pag_tit;
          select r.resultado, r.conta_id into v_s, v_c from public._financeiro_conta_do_cjj(d.academia_id,
            public.jtexto(it, 'banco_codigo_origem'), public.jtexto(it, 'banco_origem'),
            public.jtexto(it, 'agencia_origem'), public.jtexto(it, 'conta_origem')) r;
        else
          v_tipo := 'saida';
          v_nome := v_recebedor;
          v_tit := v_rec_tit;
          select r.resultado, r.conta_id into v_s, v_c from public._financeiro_conta_do_cjj(d.academia_id,
            public.jtexto(it, 'banco_codigo_destino'), public.jtexto(it, 'banco_destino'),
            public.jtexto(it, 'agencia_destino'), public.jtexto(it, 'conta_destino')) r;
        end if;
        if v_s = 'confirmada' then
          -- Contrapartida é outra conta do CJJ: só vale como interna se o próprio extrato também é confirmado.
          if v_ext_res = 'confirmada' and v_c is distinct from v_ext_id then
            v_interna := true;
          else
            v_motivo := c_duvida;
          end if;
        elsif v_s in ('provavel', 'duvida') then
          v_motivo := c_duvida;
        elsif v_s = 'sem_dado' and v_tit and not (v_ext_conta_ok and v_ncontas = 1) then
          -- Do/para o próprio titular sem conta para provar: pode ser transferência interna.
          v_motivo := c_mesmo_nome;
        end if;
      end if;
    else
      select r.resultado, r.conta_id into v_sp, v_cp from public._financeiro_conta_do_cjj(d.academia_id,
        public.jtexto(it, 'banco_codigo_origem'), public.jtexto(it, 'banco_origem'),
        public.jtexto(it, 'agencia_origem'), public.jtexto(it, 'conta_origem')) r;
      select r.resultado, r.conta_id into v_sr, v_cr from public._financeiro_conta_do_cjj(d.academia_id,
        public.jtexto(it, 'banco_codigo_destino'), public.jtexto(it, 'banco_destino'),
        public.jtexto(it, 'agencia_destino'), public.jtexto(it, 'conta_destino')) r;

      if v_sp = 'duvida' or v_sr = 'duvida' then
        v_motivo := c_duvida;
      elsif v_sr in ('confirmada', 'provavel') and v_sp in ('confirmada', 'provavel') then
        if v_sr = 'confirmada' and v_sp = 'confirmada' and v_cr is distinct from v_cp then
          v_interna := true;
        else
          v_motivo := c_duvida;
        end if;
      elsif v_sr in ('confirmada', 'provavel') then
        v_tipo := 'entrada';
        v_nome := v_pagador;
        if v_sp = 'sem_dado' and v_pag_tit and v_ncontas > 1 then v_motivo := c_mesmo_nome; end if;
      elsif v_sp in ('confirmada', 'provavel') then
        v_tipo := 'saida';
        v_nome := v_recebedor;
        if v_sr = 'sem_dado' and v_rec_tit and v_ncontas > 1 then v_motivo := c_mesmo_nome; end if;
      else
        -- Reserva pelo nome; uma conta legível de fora do CJJ anula o nome daquele lado.
        v_pag_tit := v_pag_tit and v_sp = 'sem_dado';
        v_rec_tit := v_rec_tit and v_sr = 'sem_dado';
        if v_pag_tit and v_rec_tit then
          v_motivo := c_mesmo_nome;
        elsif v_rec_tit then
          v_tipo := 'entrada';
          v_nome := v_pagador;
        elsif v_pag_tit then
          v_tipo := 'saida';
          v_nome := v_recebedor;
        end if;
      end if;
    end if;

    -- Transferência entre contas do CJJ: não muda o saldo, mas aparece no resumo.
    if v_interna then
      v_int := v_int + 1;
      continue;
    end if;

    -- Sem informação suficiente ou fora do CJJ: pendência, sem afetar o saldo.
    if v_motivo is not null or v_tipo is null or v_valor is null or v_valor <= 0 or v_data is null or v_data > current_date
       or v_situacao <> 'concluida' or (v_tipo = 'entrada' and (v_nome is null or char_length(v_nome) < 2))
       or (v_tipo_doc = 'extrato' and not v_exclusiva) then
      insert into public.financeiro_pendencias (academia_id, documento_id, motivo, tipo_sugerido, dados)
      values (d.academia_id, d.id,
        case
          when v_motivo is not null then v_motivo
          when v_tipo_doc = 'extrato' and not v_extrato_cjj then 'Extrato de conta não identificada como do CJJ.'
          when v_tipo is null then 'Movimentação não identificada como do CJJ (titular não encontrado).'
          when v_valor is null or v_valor <= 0 then 'Valor não identificado.'
          when v_data is null then 'Data não identificada.'
          when v_data > current_date then 'Data futura.'
          when v_situacao <> 'concluida' then 'Situação do pagamento não identificada.'
          when v_tipo = 'entrada' and (v_nome is null or char_length(v_nome) < 2) then 'Nome do pagador não identificado.'
          else 'Conta não exclusiva do CJJ: confirme se a movimentação pertence ao projeto.'
        end,
        v_tipo, public._financeiro_mascarar_item(it));
      v_pend := v_pend + 1;
      continue;
    end if;

    v_forma := coalesce(public.jtexto(it, 'forma'), 'outros');
    if v_forma not in ('pix', 'dinheiro', 'transferencia', 'cartao', 'outros') then v_forma := 'outros'; end if;
    if v_tipo = 'entrada' and v_forma = 'cartao' then v_forma := 'outros'; end if;

    -- Duplicidade confirmada: mesmo identificador bancário ou mesma transação completa.
    select id into v_existente from public.financeiro_movimentacoes m
    where m.academia_id = d.academia_id and (
      (v_e2e is not null and upper(m.e2e_id) = v_e2e)
      or (v_ident is not null and m.tipo = v_tipo and m.identificador_transacao = v_ident)
      or (v_aut is not null and m.codigo_autenticacao = v_aut)
      or (v_hora is not null and m.hora_movimentacao = v_hora and m.tipo = v_tipo and m.valor = v_valor
          and m.data_movimentacao = v_data and m.nome_normalizado is not distinct from public.normalizar_texto(v_nome)
          -- identificadores diferentes = transações diferentes
          and (v_e2e is null or m.e2e_id is null) and (v_ident is null or m.identificador_transacao is null))
    )
    order by m.criado_em
    limit 1;
    if v_existente is not null then
      -- Vincula este arquivo como comprovante, sem duplicar o valor.
      insert into public.financeiro_comprovantes (movimentacao_id, academia_id, nome_arquivo, caminho_arquivo, tipo_arquivo, tamanho_arquivo, criado_por)
      values (v_existente, d.academia_id, d.nome_arquivo, p_caminho, d.tipo_arquivo, d.tamanho_arquivo, auth.uid())
      on conflict do nothing;
      v_dup := v_dup + 1;
      continue;
    end if;

    -- Possível duplicidade que não dá para resolver com segurança.
    select id into v_possivel from public.financeiro_movimentacoes m
    where m.academia_id = d.academia_id and m.status = 'confirmado' and m.tipo = v_tipo and m.valor = v_valor
      and m.data_movimentacao = v_data and m.nome_normalizado is not distinct from public.normalizar_texto(v_nome)
      and (v_hora is null or m.hora_movimentacao is null)
      and (v_e2e is null or m.e2e_id is null) and (v_ident is null or m.identificador_transacao is null)
    limit 1;
    if v_possivel is not null then
      insert into public.financeiro_pendencias (academia_id, documento_id, motivo, tipo_sugerido, dados, movimentacao_relacionada)
      values (d.academia_id, d.id, 'Possível duplicidade com um lançamento já cadastrado.', v_tipo, public._financeiro_mascarar_item(it), v_possivel);
      v_pend := v_pend + 1;
      continue;
    end if;

    v_desc := case when v_tipo = 'entrada' then 'Contribuição para compra do tatame'
      else coalesce(left(public.jtexto(it, 'descricao'), 200), 'Pagamento a ' || coalesce(v_nome, 'destinatário não informado')) end;
    if char_length(v_desc) < 2 then v_desc := 'Pagamento'; end if;

    begin
      insert into public.financeiro_movimentacoes (
        academia_id, tipo, descricao, nome_pessoa, valor, data_movimentacao, forma_pagamento,
        origem, hora_movimentacao, e2e_id, identificador_transacao, codigo_autenticacao,
        banco_origem, banco_destino, importacao_documento_id, criado_por, atualizado_por
      ) values (
        d.academia_id, v_tipo, v_desc, case when v_nome is null or char_length(v_nome) < 2 then null else v_nome end,
        v_valor, v_data, v_forma,
        'importacao', v_hora, v_e2e, v_ident, v_aut,
        left(public.jtexto(it, 'banco_origem'), 120), left(public.jtexto(it, 'banco_destino'), 120), d.id, auth.uid(), auth.uid()
      )
      returning id into v_mov;
    exception when unique_violation then
      -- Outra importação gravou a mesma transação ao mesmo tempo.
      v_dup := v_dup + 1;
      continue;
    end;

    insert into public.financeiro_comprovantes (movimentacao_id, academia_id, nome_arquivo, caminho_arquivo, tipo_arquivo, tamanho_arquivo, criado_por)
    values (v_mov, d.academia_id, d.nome_arquivo, p_caminho, d.tipo_arquivo, d.tamanho_arquivo, auth.uid());
    insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
    values (d.academia_id, auth.uid(), 'financeiro.' || v_tipo || '_registrada', 'financeiro_movimentacoes', v_mov,
      jsonb_build_object('origem', 'importacao', 'documento', d.nome_arquivo,
        'atualizado', public._financeiro_foto((select m from public.financeiro_movimentacoes m where m.id = v_mov))));
    v_cad := v_cad + 1;
    if v_tipo = 'entrada' then v_ent := v_ent + v_valor; else v_sai := v_sai + v_valor; end if;
  end loop;

  update public.financeiro_importacao_documentos
  set status = 'processado', cadastradas = v_cad, duplicidades = v_dup, pendencias = v_pend, ignoradas = v_ign,
      transferencias_internas = v_int,
      total_entradas = v_ent, total_saidas = v_sai, processado_em = now(),
      mensagem = null
  where id = d.id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (d.academia_id, auth.uid(), 'financeiro.documento_importado', 'financeiro_importacao_documentos', d.id,
    jsonb_build_object('cadastradas', v_cad, 'duplicidades', v_dup, 'pendencias', v_pend, 'ignoradas', v_ign,
      'transferencias_internas', v_int));

  return jsonb_build_object('cadastradas', v_cad, 'duplicidades', v_dup, 'pendencias', v_pend, 'ignoradas', v_ign,
    'transferencias_internas', v_int,
    'total_entradas', v_ent::text, 'total_saidas', v_sai::text, 'tipo_documento', v_tipo_doc);
end
$$;

-- -----------------------------------------------------------------------------
-- 6. Execução: utilitários sem acesso do app; funções públicas só para logados
-- (cada uma confere financeiro.importar com _exigir)
-- -----------------------------------------------------------------------------

revoke all on function
  public._financeiro_banco_norm(text),
  public._financeiro_banco_codigo(text, text),
  public._financeiro_banco_confere(text, text, text, text),
  public._financeiro_num_norm(text),
  public._financeiro_num_confere(text, text),
  public._financeiro_mascarar_conta(text),
  public._financeiro_mascarar_item(jsonb),
  public._financeiro_conta_do_cjj(uuid, text, text, text, text),
  public.financeiro_conta_salvar(uuid, text, text, text, text, text),
  public.financeiro_conta_desativar(uuid),
  public.financeiro_documento_liberar(uuid)
from public, anon, authenticated;

grant execute on function
  public.financeiro_conta_salvar(uuid, text, text, text, text, text),
  public.financeiro_conta_desativar(uuid),
  public.financeiro_documento_liberar(uuid)
to authenticated;
