-- =============================================================================
-- Fase 03.1 — Importação automática de documentos financeiros
-- O administrador envia extratos e comprovantes; o servidor lê cada documento
-- com IA e a função financeiro_importacao_processar cadastra, de forma
-- transacional e idempotente, as movimentações válidas. O que não puder ser
-- decidido com segurança vira pendência (não afeta o saldo).
-- =============================================================================

-- Titular que recebe os recursos do CJJ (nomes como aparecem nos comprovantes).
alter table public.configuracoes_academia
  add column financeiro_titulares text[] not null default '{}',
  add column financeiro_conta_exclusiva boolean not null default true;

-- Dados extras das movimentações importadas (usados contra duplicidade).
alter table public.financeiro_movimentacoes
  add column origem text not null default 'manual' check (origem in ('manual', 'importacao')),
  add column hora_movimentacao time,
  add column e2e_id text check (char_length(e2e_id) <= 64),
  add column identificador_transacao text check (char_length(identificador_transacao) <= 100),
  add column codigo_autenticacao text check (char_length(codigo_autenticacao) <= 120),
  add column banco_origem text check (char_length(banco_origem) <= 120),
  add column banco_destino text check (char_length(banco_destino) <= 120),
  add column importacao_documento_id uuid;

create unique index financeiro_mov_e2e_unico on public.financeiro_movimentacoes (academia_id, upper(e2e_id)) where e2e_id is not null;
create unique index financeiro_mov_ident_unico on public.financeiro_movimentacoes (academia_id, tipo, identificador_transacao) where identificador_transacao is not null;
create unique index financeiro_mov_aut_unico on public.financeiro_movimentacoes (academia_id, codigo_autenticacao) where codigo_autenticacao is not null;

-- Um mesmo arquivo (ex.: extrato) pode comprovar várias movimentações.
alter table public.financeiro_comprovantes drop constraint financeiro_comprovantes_caminho_arquivo_key;
create unique index financeiro_comprovantes_mov_caminho on public.financeiro_comprovantes (movimentacao_id, caminho_arquivo) where removido_em is null;
alter table public.financeiro_comprovantes drop constraint financeiro_comprovantes_tipo_arquivo_check;
alter table public.financeiro_comprovantes add constraint financeiro_comprovantes_tipo_arquivo_check
  check (tipo_arquivo in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'));

update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
where id = 'financeiro-comprovantes';

-- Lote de importação (um envio) e seus documentos.
create table public.financeiro_importacoes (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete restrict,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (id, academia_id)
);
create index financeiro_importacoes_lista on public.financeiro_importacoes (academia_id, criado_em desc);

create table public.financeiro_importacao_documentos (
  id uuid primary key default gen_random_uuid(),
  importacao_id uuid not null,
  academia_id uuid not null,
  nome_arquivo text not null check (char_length(nome_arquivo) between 1 and 200),
  caminho_arquivo text,
  tipo_arquivo text not null check (tipo_arquivo in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif')),
  tamanho_arquivo integer not null check (tamanho_arquivo between 1 and 10485760),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  tipo_documento text check (tipo_documento in ('comprovante', 'extrato', 'outro')),
  status text not null default 'processando'
    check (status in ('processando', 'processado', 'duplicado', 'erro')),
  mensagem text check (char_length(mensagem) <= 500),
  cadastradas integer not null default 0,
  duplicidades integer not null default 0,
  pendencias integer not null default 0,
  ignoradas integer not null default 0,
  total_entradas numeric(14, 2) not null default 0,
  total_saidas numeric(14, 2) not null default 0,
  criado_em timestamptz not null default now(),
  processado_em timestamptz,
  unique (id, academia_id),
  foreign key (importacao_id, academia_id) references public.financeiro_importacoes (id, academia_id)
);
create index financeiro_imp_docs_lote on public.financeiro_importacao_documentos (importacao_id);
-- O mesmo arquivo não é processado duas vezes (em andamento ou concluído).
create unique index financeiro_imp_docs_hash on public.financeiro_importacao_documentos (academia_id, sha256)
  where status in ('processando', 'processado');

alter table public.financeiro_movimentacoes
  add constraint financeiro_mov_importacao_doc foreign key (importacao_documento_id)
  references public.financeiro_importacao_documentos (id) on delete set null;

-- Pendências: movimentações que não puderam ser cadastradas com segurança.
create table public.financeiro_pendencias (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  documento_id uuid not null,
  motivo text not null check (char_length(motivo) between 3 and 300),
  tipo_sugerido text check (tipo_sugerido in ('entrada', 'saida')),
  dados jsonb not null default '{}'::jsonb,
  movimentacao_relacionada uuid references public.financeiro_movimentacoes (id) on delete set null,
  status text not null default 'aberta' check (status in ('aberta', 'resolvida', 'descartada')),
  movimentacao_id uuid references public.financeiro_movimentacoes (id) on delete set null,
  resolvida_por uuid references auth.users (id) on delete set null,
  resolvida_em timestamptz,
  criado_em timestamptz not null default now(),
  foreign key (documento_id, academia_id) references public.financeiro_importacao_documentos (id, academia_id)
);
create index financeiro_pendencias_abertas on public.financeiro_pendencias (academia_id, criado_em desc) where status = 'aberta';

-- Permissão
insert into public.permissoes (codigo, nome, descricao, modulo, sensivel, ordem, disponivel) values
  ('financeiro.importar', 'Importar documentos financeiros', 'Envio de extratos e comprovantes lidos automaticamente.', 'financeiro', true, 87, true)
on conflict (codigo) do nothing;
insert into public.funcoes_permissoes (funcao_id, permissao_id)
select f.id, p.id from public.funcoes f join public.permissoes p on p.codigo = 'financeiro.importar'
where f.codigo = 'administrador'
on conflict do nothing;

-- RLS (leitura por permissão; escrita só pelas funções)
alter table public.financeiro_importacoes enable row level security;
alter table public.financeiro_importacao_documentos enable row level security;
alter table public.financeiro_pendencias enable row level security;
revoke all on public.financeiro_importacoes, public.financeiro_importacao_documentos, public.financeiro_pendencias from anon, authenticated;
grant select on public.financeiro_importacoes, public.financeiro_importacao_documentos, public.financeiro_pendencias to authenticated;
create policy financeiro_importacoes_ler on public.financeiro_importacoes for select to authenticated
  using (public.tem_permissao(academia_id, 'financeiro.ver'));
create policy financeiro_imp_docs_ler on public.financeiro_importacao_documentos for select to authenticated
  using (public.tem_permissao(academia_id, 'financeiro.ver'));
create policy financeiro_pendencias_ler on public.financeiro_pendencias for select to authenticated
  using (public.tem_permissao(academia_id, 'financeiro.ver'));

-- -----------------------------------------------------------------------------
-- Funções
-- -----------------------------------------------------------------------------

create or replace function public.financeiro_configurar_importacao(p_academia_id uuid, p_titulares text[], p_conta_exclusiva boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lista text[];
begin
  perform public._exigir(p_academia_id, 'financeiro.importar');
  select coalesce(array_agg(distinct t), '{}') into v_lista
  from (select left(btrim(x), 150) as t from unnest(coalesce(p_titulares, '{}')) x) s
  where char_length(t) >= 3;
  if cardinality(v_lista) = 0 then
    raise exception 'Informe ao menos um nome do titular que recebe os recursos.' using errcode = 'P0001';
  end if;
  if cardinality(v_lista) > 10 then
    raise exception 'Informe no máximo 10 nomes.' using errcode = 'P0001';
  end if;
  update public.configuracoes_academia
  set financeiro_titulares = v_lista, financeiro_conta_exclusiva = coalesce(p_conta_exclusiva, true)
  where academia_id = p_academia_id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), 'financeiro.importacao_configurada', 'configuracoes_academia', p_academia_id,
    jsonb_build_object('titulares', cardinality(v_lista), 'conta_exclusiva', coalesce(p_conta_exclusiva, true)));
end
$$;

create or replace function public.financeiro_importacao_iniciar(p_academia_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public._exigir(p_academia_id, 'financeiro.importar');
  if not exists (select 1 from public.configuracoes_academia
                 where academia_id = p_academia_id and cardinality(financeiro_titulares) > 0) then
    raise exception 'Configure o titular que recebe os recursos antes de importar.' using errcode = 'P0001';
  end if;
  insert into public.financeiro_importacoes (academia_id, criado_por) values (p_academia_id, auth.uid())
  returning id into v_id;
  return v_id;
end
$$;

-- Registra um documento do lote. Se o mesmo arquivo (SHA-256) já foi processado,
-- devolve duplicado = true e o documento é marcado como duplicado.
create or replace function public.financeiro_importacao_documento(
  p_importacao_id uuid, p_nome text, p_tipo text, p_tamanho integer, p_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_academia uuid;
  v_id uuid;
  v_dono uuid;
begin
  select academia_id, criado_por into v_academia, v_dono from public.financeiro_importacoes where id = p_importacao_id;
  if v_academia is null then raise exception 'Importação não encontrada.' using errcode = 'P0001'; end if;
  perform public._exigir(v_academia, 'financeiro.importar');
  if v_dono is distinct from auth.uid() then
    raise exception 'Importação de outro usuário.' using errcode = 'P0001';
  end if;
  -- Processamento interrompido há mais de 15 minutos libera o arquivo para nova tentativa.
  update public.financeiro_importacao_documentos
  set status = 'erro', mensagem = 'Processamento interrompido.', processado_em = now()
  where academia_id = v_academia and sha256 = lower(p_sha256) and status = 'processando'
    and criado_em < now() - interval '15 minutes';
  if exists (select 1 from public.financeiro_importacao_documentos
             where academia_id = v_academia and sha256 = lower(p_sha256) and status in ('processando', 'processado')) then
    insert into public.financeiro_importacao_documentos (importacao_id, academia_id, nome_arquivo, tipo_arquivo, tamanho_arquivo, sha256, status, mensagem, processado_em)
    values (p_importacao_id, v_academia, left(btrim(p_nome), 200), p_tipo, p_tamanho, lower(p_sha256), 'duplicado',
      'Este arquivo já foi importado antes.', now())
    returning id into v_id;
    return jsonb_build_object('id', v_id, 'duplicado', true, 'academia_id', v_academia);
  end if;
  begin
    insert into public.financeiro_importacao_documentos (importacao_id, academia_id, nome_arquivo, tipo_arquivo, tamanho_arquivo, sha256)
    values (p_importacao_id, v_academia, left(btrim(p_nome), 200), p_tipo, p_tamanho, lower(p_sha256))
    returning id into v_id;
  exception when unique_violation then
    -- Envio simultâneo do mesmo arquivo.
    insert into public.financeiro_importacao_documentos (importacao_id, academia_id, nome_arquivo, tipo_arquivo, tamanho_arquivo, sha256, status, mensagem, processado_em)
    values (p_importacao_id, v_academia, left(btrim(p_nome), 200), p_tipo, p_tamanho, lower(p_sha256), 'duplicado',
      'Este arquivo já está sendo importado.', now())
    returning id into v_id;
    return jsonb_build_object('id', v_id, 'duplicado', true, 'academia_id', v_academia);
  end;
  return jsonb_build_object('id', v_id, 'duplicado', false, 'academia_id', v_academia);
end
$$;

create or replace function public.financeiro_importacao_falha(p_documento_id uuid, p_mensagem text)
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
  if d.status <> 'processando' then return; end if;
  update public.financeiro_importacao_documentos
  set status = 'erro', mensagem = left(coalesce(p_mensagem, 'Falha no processamento.'), 500), processado_em = now()
  where id = d.id;
end
$$;

-- Nome confere com um dos titulares do CJJ (sem acento, sem caixa, espaços normalizados).
create or replace function public._financeiro_eh_titular(p_nome text, p_titulares text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_nome is not null and exists (
    select 1 from unnest(p_titulares) t
    where regexp_replace(public.normalizar_texto(btrim(p_nome)), '\s+', ' ', 'g')
        = regexp_replace(public.normalizar_texto(btrim(t)), '\s+', ' ', 'g')
  )
$$;

-- Processa a leitura de um documento: cadastra as movimentações válidas,
-- ignora duplicidades confirmadas e registra pendências. Tudo em uma transação.
--
-- p_leitura (já validada no servidor):
-- { tipo_documento, legivel, titular_extrato, movimentacoes: [
--   { valor "123.45", natureza credito|debito|desconhecida, data, hora, pagador, recebedor,
--     banco_origem, banco_destino, forma, situacao, saldo (bool), identificador, e2e_id,
--     autenticacao, descricao } ] }
create or replace function public.financeiro_importacao_processar(p_documento_id uuid, p_caminho text, p_leitura jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.financeiro_importacao_documentos%rowtype;
  v_titulares text[];
  v_exclusiva boolean;
  v_tipo_doc text := public.jtexto(p_leitura, 'tipo_documento');
  v_extrato_titular boolean;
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
  v_e2e text;
  v_ident text;
  v_aut text;
  v_desc text;
  v_pag_tit boolean;
  v_rec_tit boolean;
  v_existente uuid;
  v_possivel uuid;
  v_mov uuid;
  v_cad int := 0;
  v_dup int := 0;
  v_pend int := 0;
  v_ign int := 0;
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
    return jsonb_build_object('cadastradas', 0, 'duplicidades', 0, 'pendencias', 1, 'ignoradas', 0,
      'total_entradas', '0.00', 'total_saidas', '0.00', 'tipo_documento', coalesce(v_tipo_doc, 'outro'));
  end if;

  v_extrato_titular := v_tipo_doc = 'extrato' and public._financeiro_eh_titular(public.jtexto(p_leitura, 'titular_extrato'), v_titulares);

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

    -- Quem é o CJJ nesta movimentação?
    v_pag_tit := public._financeiro_eh_titular(v_pagador, v_titulares);
    v_rec_tit := public._financeiro_eh_titular(v_recebedor, v_titulares);
    if v_tipo_doc = 'extrato' then
      if v_extrato_titular and v_natureza = 'credito' then
        v_tipo := 'entrada';
        v_nome := v_pagador;
        if v_pag_tit then v_ign := v_ign + 1; continue; end if; -- entre contas próprias
      elsif v_extrato_titular and v_natureza = 'debito' then
        v_tipo := 'saida';
        v_nome := v_recebedor;
        if v_rec_tit then v_ign := v_ign + 1; continue; end if;
      end if;
    else
      if v_pag_tit and v_rec_tit then
        v_ign := v_ign + 1; -- transferência entre contas próprias
        continue;
      elsif v_rec_tit then
        v_tipo := 'entrada';
        v_nome := v_pagador;
      elsif v_pag_tit then
        v_tipo := 'saida';
        v_nome := v_recebedor;
      end if;
    end if;

    -- Sem informação suficiente ou fora do CJJ: pendência, sem afetar o saldo.
    if v_tipo is null or v_valor is null or v_valor <= 0 or v_data is null or v_data > current_date
       or v_situacao <> 'concluida' or (v_tipo = 'entrada' and (v_nome is null or char_length(v_nome) < 2))
       or (v_tipo_doc = 'extrato' and not v_exclusiva) then
      insert into public.financeiro_pendencias (academia_id, documento_id, motivo, tipo_sugerido, dados)
      values (d.academia_id, d.id,
        case
          when v_tipo_doc = 'extrato' and not v_extrato_titular then 'Extrato de conta não identificada como do CJJ.'
          when v_tipo is null then 'Movimentação não identificada como do CJJ (titular não encontrado).'
          when v_valor is null or v_valor <= 0 then 'Valor não identificado.'
          when v_data is null then 'Data não identificada.'
          when v_data > current_date then 'Data futura.'
          when v_situacao <> 'concluida' then 'Situação do pagamento não identificada.'
          when v_tipo = 'entrada' and (v_nome is null or char_length(v_nome) < 2) then 'Nome do pagador não identificado.'
          else 'Conta não exclusiva do CJJ: confirme se a movimentação pertence ao projeto.'
        end,
        v_tipo, it);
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
      values (d.academia_id, d.id, 'Possível duplicidade com um lançamento já cadastrado.', v_tipo, it, v_possivel);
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
      total_entradas = v_ent, total_saidas = v_sai, processado_em = now(),
      mensagem = null
  where id = d.id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (d.academia_id, auth.uid(), 'financeiro.documento_importado', 'financeiro_importacao_documentos', d.id,
    jsonb_build_object('cadastradas', v_cad, 'duplicidades', v_dup, 'pendencias', v_pend, 'ignoradas', v_ign));

  return jsonb_build_object('cadastradas', v_cad, 'duplicidades', v_dup, 'pendencias', v_pend, 'ignoradas', v_ign,
    'total_entradas', v_ent::text, 'total_saidas', v_sai::text, 'tipo_documento', v_tipo_doc);
end
$$;

-- Resolve uma pendência: liga o lançamento registrado (manual) ou descarta.
create or replace function public.financeiro_pendencia_resolver(p_pendencia_id uuid, p_movimentacao_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.financeiro_pendencias%rowtype;
  d public.financeiro_importacao_documentos%rowtype;
begin
  select * into p from public.financeiro_pendencias where id = p_pendencia_id for update;
  if p.id is null then raise exception 'Pendência não encontrada.' using errcode = 'P0001'; end if;
  perform public._exigir(p.academia_id, 'financeiro.importar');
  if p.status <> 'aberta' then raise exception 'A pendência já foi tratada.' using errcode = 'P0001'; end if;
  select * into d from public.financeiro_importacao_documentos where id = p.documento_id;
  if p_movimentacao_id is not null then
    if not exists (select 1 from public.financeiro_movimentacoes where id = p_movimentacao_id and academia_id = p.academia_id) then
      raise exception 'Movimentação não encontrada.' using errcode = 'P0001';
    end if;
    if d.caminho_arquivo is not null then
      insert into public.financeiro_comprovantes (movimentacao_id, academia_id, nome_arquivo, caminho_arquivo, tipo_arquivo, tamanho_arquivo, criado_por)
      values (p_movimentacao_id, p.academia_id, d.nome_arquivo, d.caminho_arquivo, d.tipo_arquivo, d.tamanho_arquivo, auth.uid())
      on conflict do nothing;
    end if;
  end if;
  update public.financeiro_pendencias
  set status = case when p_movimentacao_id is null then 'descartada' else 'resolvida' end,
      movimentacao_id = p_movimentacao_id, resolvida_por = auth.uid(), resolvida_em = now()
  where id = p.id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p.academia_id, auth.uid(),
    case when p_movimentacao_id is null then 'financeiro.pendencia_descartada' else 'financeiro.pendencia_resolvida' end,
    'financeiro_pendencias', p.id, jsonb_build_object('movimentacao', p_movimentacao_id));
end
$$;

revoke all on function
  public.financeiro_configurar_importacao(uuid, text[], boolean),
  public.financeiro_importacao_iniciar(uuid),
  public.financeiro_importacao_documento(uuid, text, text, integer, text),
  public.financeiro_importacao_falha(uuid, text),
  public._financeiro_eh_titular(text, text[]),
  public.financeiro_importacao_processar(uuid, text, jsonb),
  public.financeiro_pendencia_resolver(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  public.financeiro_configurar_importacao(uuid, text[], boolean),
  public.financeiro_importacao_iniciar(uuid),
  public.financeiro_importacao_documento(uuid, text, text, integer, text),
  public.financeiro_importacao_falha(uuid, text),
  public.financeiro_importacao_processar(uuid, text, jsonb),
  public.financeiro_pendencia_resolver(uuid, uuid)
to authenticated;
