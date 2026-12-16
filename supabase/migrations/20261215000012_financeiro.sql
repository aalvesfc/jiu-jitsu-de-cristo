-- =============================================================================
-- Fase 03 — Controle financeiro simples
-- Entradas (contribuições, doações) e saídas (despesas pagas), comprovantes
-- privados e prestação de contas. O saldo NUNCA é gravado: é sempre a soma das
-- movimentações confirmadas. Não há saldo inicial nem lançamentos automáticos.
-- Fora do escopo: mensalidades, contas a pagar/receber, contribuintes,
-- fornecedores, centros de custo e múltiplas contas.
-- =============================================================================

create table public.financeiro_movimentacoes (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id) on delete restrict,
  tipo text not null check (tipo in ('entrada', 'saida')),
  descricao text not null check (char_length(descricao) between 2 and 200),
  descricao_normalizada text generated always as (public.normalizar_texto(descricao)) stored,
  -- Contribuinte (entrada, obrigatório) ou destinatário/fornecedor (saída, opcional).
  nome_pessoa text check (char_length(nome_pessoa) between 2 and 150),
  nome_normalizado text generated always as (public.normalizar_texto(nome_pessoa)) stored,
  valor numeric(14, 2) not null check (valor > 0),
  data_movimentacao date not null check (data_movimentacao >= date '2000-01-01'),
  forma_pagamento text not null check (forma_pagamento in ('pix', 'dinheiro', 'transferencia', 'cartao', 'outros')),
  observacoes text check (char_length(observacoes) <= 1000),
  status text not null default 'confirmado' check (status in ('confirmado', 'cancelado')),
  -- Chave gerada pelo navegador a cada abertura do formulário: o mesmo envio
  -- repetido (duplo clique, rede lenta) não cria dois lançamentos.
  chave_envio uuid,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  cancelado_por uuid references auth.users (id) on delete set null,
  cancelado_em timestamptz,
  motivo_cancelamento text check (char_length(motivo_cancelamento) <= 500),
  unique (id, academia_id),
  unique (academia_id, chave_envio),
  check (tipo = 'saida' or nome_pessoa is not null),
  check (tipo = 'saida' or forma_pagamento <> 'cartao'),
  check ((status = 'cancelado') = (cancelado_em is not null)),
  check (status = 'confirmado' or motivo_cancelamento is not null)
);
create index financeiro_mov_lista on public.financeiro_movimentacoes (academia_id, data_movimentacao desc, criado_em desc);
create index financeiro_mov_saldo on public.financeiro_movimentacoes (academia_id, status, tipo, data_movimentacao);
create index financeiro_mov_nome_trgm on public.financeiro_movimentacoes using gin (nome_normalizado extensions.gin_trgm_ops);
create index financeiro_mov_desc_trgm on public.financeiro_movimentacoes using gin (descricao_normalizada extensions.gin_trgm_ops);
create trigger financeiro_mov_atualizado_em before update on public.financeiro_movimentacoes
  for each row execute function public.definir_atualizado_em();

create or replace function public.validar_movimentacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.data_movimentacao > current_date then
    raise exception 'A data não pode ser futura. Registre somente valores já recebidos ou pagos.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'cancelado' then
      raise exception 'Movimentação cancelada não pode ser alterada.' using errcode = 'P0001';
    end if;
    if new.tipo is distinct from old.tipo or new.academia_id is distinct from old.academia_id then
      raise exception 'O tipo da movimentação não pode ser alterado.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$$;
create trigger financeiro_mov_validar before insert or update on public.financeiro_movimentacoes
  for each row execute function public.validar_movimentacao();

create table public.financeiro_comprovantes (
  id uuid primary key default gen_random_uuid(),
  movimentacao_id uuid not null,
  academia_id uuid not null,
  nome_arquivo text not null check (char_length(nome_arquivo) between 1 and 200),
  caminho_arquivo text not null unique,
  tipo_arquivo text not null check (tipo_arquivo in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  tamanho_arquivo integer not null check (tamanho_arquivo between 1 and 10485760),
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  -- Remoção lógica: o registro fica para a auditoria.
  removido_por uuid references auth.users (id) on delete set null,
  removido_em timestamptz,
  foreign key (movimentacao_id, academia_id) references public.financeiro_movimentacoes (id, academia_id)
);
create index financeiro_comprovantes_mov on public.financeiro_comprovantes (movimentacao_id) where removido_em is null;

-- -----------------------------------------------------------------------------
-- Permissões: somente o Administrador recebe o módulo nesta fase.
-- -----------------------------------------------------------------------------

insert into public.permissoes (codigo, nome, descricao, modulo, sensivel, ordem, disponivel) values
  ('financeiro.ver', 'Visualizar financeiro', 'Saldo, movimentações e comprovantes.', 'financeiro', true, 80, true),
  ('financeiro.entradas', 'Registrar entradas', 'Contribuições e doações recebidas.', 'financeiro', true, 81, true),
  ('financeiro.saidas', 'Registrar saídas', 'Despesas já pagas.', 'financeiro', true, 82, true),
  ('financeiro.editar', 'Editar movimentações', 'Corrigir lançamentos (fica no histórico).', 'financeiro', true, 83, true),
  ('financeiro.cancelar', 'Cancelar movimentações', 'Cancelar com motivo (não exclui).', 'financeiro', true, 84, true),
  ('financeiro.comprovantes', 'Gerenciar comprovantes', 'Anexar, substituir e remover.', 'financeiro', true, 85, true),
  ('financeiro.relatorio', 'Gerar prestação de contas', 'Relatório em PDF.', 'financeiro', true, 86, true)
on conflict (codigo) do nothing;

insert into public.funcoes_permissoes (funcao_id, permissao_id)
select f.id, p.id from public.funcoes f join public.permissoes p on p.modulo = 'financeiro'
where f.codigo = 'administrador'
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- RLS: leitura por permissão; escrita só pelas funções abaixo.
-- -----------------------------------------------------------------------------

alter table public.financeiro_movimentacoes enable row level security;
alter table public.financeiro_comprovantes enable row level security;
revoke all on public.financeiro_movimentacoes, public.financeiro_comprovantes from anon, authenticated;
grant select on public.financeiro_movimentacoes, public.financeiro_comprovantes to authenticated;

create policy financeiro_mov_ler on public.financeiro_movimentacoes for select to authenticated
  using (public.tem_permissao(academia_id, 'financeiro.ver'));
create policy financeiro_comprovantes_ler on public.financeiro_comprovantes for select to authenticated
  using (public.tem_permissao(academia_id, 'financeiro.ver'));

-- Listagem com a quantidade de comprovantes (RLS de quem consulta).
create view public.financeiro_listagem
with (security_invoker = true)
as
select
  m.id, m.academia_id, m.tipo, m.descricao, m.descricao_normalizada, m.nome_pessoa, m.nome_normalizado,
  m.valor::text as valor, m.data_movimentacao, m.forma_pagamento, m.observacoes, m.status, m.criado_em,
  m.cancelado_em, m.motivo_cancelamento,
  (select count(*) from public.financeiro_comprovantes c
    where c.movimentacao_id = m.id and c.removido_em is null)::int as comprovantes
from public.financeiro_movimentacoes m;
grant select on public.financeiro_listagem to authenticated;

-- Storage privado: {academia_id}/{movimentacao_id}/{arquivo}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('financeiro-comprovantes', 'financeiro-comprovantes', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy financeiro_comprovantes_arquivo_ler on storage.objects for select to authenticated
  using (bucket_id = 'financeiro-comprovantes'
    and public.tem_permissao(public._storage_academia(name), 'financeiro.ver'));
create policy financeiro_comprovantes_arquivo_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'financeiro-comprovantes'
    and public.tem_permissao(public._storage_academia(name), 'financeiro.comprovantes'));
create policy financeiro_comprovantes_arquivo_remover on storage.objects for delete to authenticated
  using (bucket_id = 'financeiro-comprovantes'
    and public.tem_permissao(public._storage_academia(name), 'financeiro.comprovantes'));

-- -----------------------------------------------------------------------------
-- Funções
-- -----------------------------------------------------------------------------

-- Saldo calculado: entradas confirmadas − saídas confirmadas (até uma data, opcional).
create or replace function public._financeiro_saldo(p_academia_id uuid, p_ate date default null)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case when tipo = 'entrada' then valor else -valor end), 0)::numeric(14, 2)
  from public.financeiro_movimentacoes
  where academia_id = p_academia_id and status = 'confirmado'
    and (p_ate is null or data_movimentacao <= p_ate)
$$;

create or replace function public._financeiro_foto(m public.financeiro_movimentacoes)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'descricao', m.descricao, 'nome_pessoa', m.nome_pessoa, 'valor', m.valor::text,
    'data_movimentacao', m.data_movimentacao, 'forma_pagamento', m.forma_pagamento,
    'observacoes', m.observacoes)
$$;

-- Cadastro e edição. Devolve {status: ok | confirmar_duplicidade | confirmar_saldo, ...}.
-- Os avisos não bloqueiam: a equipe confirma e reenviar com a confirmação.
create or replace function public.financeiro_salvar(
  p_academia_id uuid, p_movimentacao_id uuid, p_dados jsonb,
  p_confirmar_duplicidade boolean default false, p_confirmar_saldo boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.financeiro_movimentacoes%rowtype;
  v_tipo text := public.jtexto(p_dados, 'tipo');
  v_desc text := public.jtexto(p_dados, 'descricao');
  v_nome text := public.jtexto(p_dados, 'nome_pessoa');
  v_valor_txt text := public.jtexto(p_dados, 'valor');
  v_valor numeric(14, 2);
  v_data date;
  v_forma text := public.jtexto(p_dados, 'forma_pagamento');
  v_obs text := public.jtexto(p_dados, 'observacoes');
  v_chave uuid := nullif(p_dados ->> 'chave_envio', '')::uuid;
  v_id uuid;
  v_saldo numeric(14, 2);
  v_novo public.financeiro_movimentacoes%rowtype;
begin
  if p_movimentacao_id is not null then
    select * into m from public.financeiro_movimentacoes
    where id = p_movimentacao_id and academia_id = p_academia_id for update;
    if m.id is null then raise exception 'Movimentação não encontrada.' using errcode = 'P0001'; end if;
    perform public._exigir(p_academia_id, 'financeiro.editar');
    if m.status = 'cancelado' then
      raise exception 'Movimentação cancelada não pode ser editada.' using errcode = 'P0001';
    end if;
    v_tipo := m.tipo;
  else
    if v_tipo not in ('entrada', 'saida') or v_tipo is null then
      raise exception 'Tipo de movimentação inválido.' using errcode = 'P0001';
    end if;
    perform public._exigir(p_academia_id, case when v_tipo = 'entrada' then 'financeiro.entradas' else 'financeiro.saidas' end);
    -- Envio repetido do mesmo formulário: devolve o lançamento já criado.
    if v_chave is not null then
      select id into v_id from public.financeiro_movimentacoes where academia_id = p_academia_id and chave_envio = v_chave;
      if v_id is not null then
        return jsonb_build_object('status', 'ok', 'id', v_id, 'repetido', true);
      end if;
    end if;
  end if;

  if v_desc is null or char_length(v_desc) < 2 then
    raise exception 'Informe a descrição.' using errcode = 'P0001';
  end if;
  if v_tipo = 'entrada' and v_nome is null then
    raise exception 'Informe o nome do contribuinte.' using errcode = 'P0001';
  end if;
  if v_valor_txt is null or v_valor_txt !~ '^\d{1,12}(\.\d{1,2})?$' then
    raise exception 'Valor inválido.' using errcode = 'P0001';
  end if;
  v_valor := v_valor_txt::numeric(14, 2);
  if v_valor <= 0 then raise exception 'O valor deve ser maior que zero.' using errcode = 'P0001'; end if;
  begin
    v_data := (p_dados ->> 'data_movimentacao')::date;
  exception when others then
    raise exception 'Data inválida.' using errcode = 'P0001';
  end;
  if v_data is null then raise exception 'Informe a data.' using errcode = 'P0001'; end if;
  if v_forma is null or v_forma not in ('pix', 'dinheiro', 'transferencia', 'cartao', 'outros')
     or (v_tipo = 'entrada' and v_forma = 'cartao') then
    raise exception 'Forma de pagamento inválida.' using errcode = 'P0001';
  end if;

  -- Possível duplicidade: mesmo tipo, valor, data e pessoa (ou descrição, se sem pessoa).
  if not p_confirmar_duplicidade and exists (
    select 1 from public.financeiro_movimentacoes x
    where x.academia_id = p_academia_id and x.status = 'confirmado' and x.tipo = v_tipo
      and x.valor = v_valor and x.data_movimentacao = v_data
      and x.id is distinct from p_movimentacao_id
      and (case when v_nome is not null then x.nome_normalizado = public.normalizar_texto(v_nome)
                else x.nome_pessoa is null and x.descricao_normalizada = public.normalizar_texto(v_desc) end)
  ) then
    return jsonb_build_object('status', 'confirmar_duplicidade',
      'mensagem', 'Já existe um lançamento confirmado com o mesmo valor, data e ' ||
        case when v_nome is not null then 'nome.' else 'descrição.' end);
  end if;

  -- Saída maior que o saldo: avisa e pede confirmação.
  if v_tipo = 'saida' and not p_confirmar_saldo then
    v_saldo := public._financeiro_saldo(p_academia_id)
      + case when p_movimentacao_id is not null then m.valor else 0 end;
    if v_valor > v_saldo then
      return jsonb_build_object('status', 'confirmar_saldo', 'saldo', v_saldo::text);
    end if;
  end if;

  if p_movimentacao_id is null then
    insert into public.financeiro_movimentacoes (
      academia_id, tipo, descricao, nome_pessoa, valor, data_movimentacao, forma_pagamento, observacoes,
      chave_envio, criado_por, atualizado_por
    ) values (
      p_academia_id, v_tipo, v_desc, v_nome, v_valor, v_data, v_forma, v_obs, v_chave, auth.uid(), auth.uid()
    )
    returning * into v_novo;
    insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
    values (p_academia_id, auth.uid(), 'financeiro.' || v_tipo || '_registrada', 'financeiro_movimentacoes', v_novo.id,
      jsonb_build_object('atualizado', public._financeiro_foto(v_novo)));
  else
    update public.financeiro_movimentacoes set
      descricao = v_desc, nome_pessoa = v_nome, valor = v_valor, data_movimentacao = v_data,
      forma_pagamento = v_forma, observacoes = v_obs, atualizado_por = auth.uid()
    where id = m.id
    returning * into v_novo;
    insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
    values (p_academia_id, auth.uid(), 'financeiro.movimentacao_editada', 'financeiro_movimentacoes', m.id,
      jsonb_build_object('anterior', public._financeiro_foto(m), 'atualizado', public._financeiro_foto(v_novo)));
  end if;
  return jsonb_build_object('status', 'ok', 'id', v_novo.id);
end
$$;

create or replace function public.financeiro_cancelar(p_movimentacao_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.financeiro_movimentacoes%rowtype;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
begin
  select * into m from public.financeiro_movimentacoes where id = p_movimentacao_id for update;
  if m.id is null then raise exception 'Movimentação não encontrada.' using errcode = 'P0001'; end if;
  perform public._exigir(m.academia_id, 'financeiro.cancelar');
  if m.status = 'cancelado' then raise exception 'A movimentação já está cancelada.' using errcode = 'P0001'; end if;
  if v_motivo is null or char_length(v_motivo) < 3 then
    raise exception 'Informe o motivo do cancelamento.' using errcode = 'P0001';
  end if;
  update public.financeiro_movimentacoes set
    status = 'cancelado', cancelado_em = now(), cancelado_por = auth.uid(),
    motivo_cancelamento = left(v_motivo, 500), atualizado_por = auth.uid()
  where id = m.id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (m.academia_id, auth.uid(), 'financeiro.movimentacao_cancelada', 'financeiro_movimentacoes', m.id,
    jsonb_build_object('anterior', public._financeiro_foto(m), 'motivo', left(v_motivo, 500)));
end
$$;

-- Valores em dinheiro saem como texto exato ("800.00"), nunca como número JSON.
-- Indicadores: saldo geral acumulado e totais do período (null = todo o período).
create or replace function public.financeiro_resumo(p_academia_id uuid, p_de date default null, p_ate date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_entradas numeric(14, 2);
  v_saidas numeric(14, 2);
begin
  perform public._exigir(p_academia_id, 'financeiro.ver');
  select
    coalesce(sum(valor) filter (where tipo = 'entrada'), 0),
    coalesce(sum(valor) filter (where tipo = 'saida'), 0)
  into v_entradas, v_saidas
  from public.financeiro_movimentacoes
  where academia_id = p_academia_id and status = 'confirmado'
    and (p_de is null or data_movimentacao >= p_de)
    and (p_ate is null or data_movimentacao <= p_ate);
  return jsonb_build_object(
    'saldo', public._financeiro_saldo(p_academia_id)::text,
    'entradas', v_entradas::text,
    'saidas', v_saidas::text,
    'saldo_anterior', case when p_de is null then '0.00' else public._financeiro_saldo(p_academia_id, p_de - 1)::text end,
    'saldo_final', public._financeiro_saldo(p_academia_id, p_ate)::text
  );
end
$$;

-- Histórico de uma movimentação (a partir da auditoria existente).
create or replace function public.financeiro_historico(p_movimentacao_id uuid)
returns table (acao text, detalhes jsonb, usuario text, criado_em timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_academia uuid;
begin
  select academia_id into v_academia from public.financeiro_movimentacoes where id = p_movimentacao_id;
  if v_academia is null then raise exception 'Movimentação não encontrada.' using errcode = 'P0001'; end if;
  perform public._exigir(v_academia, 'financeiro.ver');
  return query
    select l.acao, l.detalhes, coalesce(nullif(pf.nome, ''), 'Equipe'), l.criado_em
    from public.logs_auditoria l
    left join public.perfis pf on pf.id = l.usuario_id
    where l.academia_id = v_academia and l.entidade_id = p_movimentacao_id
      and l.acao like 'financeiro.%'
    order by l.criado_em desc;
end
$$;

create or replace function public.financeiro_registrar_comprovante(
  p_movimentacao_id uuid, p_nome text, p_caminho text, p_tipo text, p_tamanho integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.financeiro_movimentacoes%rowtype;
  v_id uuid;
begin
  select * into m from public.financeiro_movimentacoes where id = p_movimentacao_id;
  if m.id is null then raise exception 'Movimentação não encontrada.' using errcode = 'P0001'; end if;
  perform public._exigir(m.academia_id, 'financeiro.comprovantes');
  if m.status = 'cancelado' then
    raise exception 'Movimentação cancelada não recebe comprovantes.' using errcode = 'P0001';
  end if;
  if p_caminho not like m.academia_id::text || '/' || m.id::text || '/%' then
    raise exception 'Caminho de arquivo inválido.' using errcode = 'P0001';
  end if;
  insert into public.financeiro_comprovantes (movimentacao_id, academia_id, nome_arquivo, caminho_arquivo, tipo_arquivo, tamanho_arquivo, criado_por)
  values (m.id, m.academia_id, left(btrim(p_nome), 200), p_caminho, p_tipo, p_tamanho, auth.uid())
  returning id into v_id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (m.academia_id, auth.uid(), 'financeiro.comprovante_anexado', 'financeiro_movimentacoes', m.id,
    jsonb_build_object('arquivo', left(btrim(p_nome), 200)));
  return v_id;
end
$$;

create or replace function public.financeiro_remover_comprovante(p_comprovante_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.financeiro_comprovantes%rowtype;
begin
  select * into c from public.financeiro_comprovantes where id = p_comprovante_id and removido_em is null for update;
  if c.id is null then raise exception 'Comprovante não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(c.academia_id, 'financeiro.comprovantes');
  update public.financeiro_comprovantes set removido_em = now(), removido_por = auth.uid() where id = c.id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (c.academia_id, auth.uid(), 'financeiro.comprovante_removido', 'financeiro_movimentacoes', c.movimentacao_id,
    jsonb_build_object('arquivo', c.nome_arquivo));
  return c.caminho_arquivo;
end
$$;

-- Dados da prestação de contas (sem observações, CPF, telefones ou comprovantes).
create or replace function public.financeiro_relatorio(
  p_academia_id uuid, p_de date, p_ate date, p_incluir_nomes boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_resumo jsonb;
begin
  perform public._exigir(p_academia_id, 'financeiro.relatorio');
  if p_de is not null and p_ate is not null and p_de > p_ate then
    raise exception 'A data inicial deve ser anterior à final.' using errcode = 'P0001';
  end if;
  v_resumo := public.financeiro_resumo(p_academia_id, p_de, p_ate);
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), 'financeiro.prestacao_contas', 'financeiro_movimentacoes', null,
    jsonb_build_object('de', p_de, 'ate', p_ate, 'nomes', coalesce(p_incluir_nomes, false)));
  return jsonb_build_object(
    'resumo', v_resumo,
    'inicio', coalesce(p_de, (select min(data_movimentacao) from public.financeiro_movimentacoes
                              where academia_id = p_academia_id and status = 'confirmado')),
    'entradas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'data', data_movimentacao, 'descricao', descricao, 'valor', valor::text,
        'nome', case when p_incluir_nomes then nome_pessoa end)
        order by data_movimentacao, criado_em)
      from public.financeiro_movimentacoes
      where academia_id = p_academia_id and status = 'confirmado' and tipo = 'entrada'
        and (p_de is null or data_movimentacao >= p_de) and (p_ate is null or data_movimentacao <= p_ate)), '[]'::jsonb),
    'saidas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'data', data_movimentacao, 'descricao', descricao, 'valor', valor::text, 'nome', nome_pessoa)
        order by data_movimentacao, criado_em)
      from public.financeiro_movimentacoes
      where academia_id = p_academia_id and status = 'confirmado' and tipo = 'saida'
        and (p_de is null or data_movimentacao >= p_de) and (p_ate is null or data_movimentacao <= p_ate)), '[]'::jsonb)
  );
end
$$;

revoke all on function
  public._financeiro_saldo(uuid, date),
  public._financeiro_foto(public.financeiro_movimentacoes),
  public.financeiro_salvar(uuid, uuid, jsonb, boolean, boolean),
  public.financeiro_cancelar(uuid, text),
  public.financeiro_resumo(uuid, date, date),
  public.financeiro_historico(uuid),
  public.financeiro_registrar_comprovante(uuid, text, text, text, integer),
  public.financeiro_remover_comprovante(uuid),
  public.financeiro_relatorio(uuid, date, date, boolean)
from public, anon, authenticated;

grant execute on function
  public.financeiro_salvar(uuid, uuid, jsonb, boolean, boolean),
  public.financeiro_cancelar(uuid, text),
  public.financeiro_resumo(uuid, date, date),
  public.financeiro_historico(uuid),
  public.financeiro_registrar_comprovante(uuid, text, text, text, integer),
  public.financeiro_remover_comprovante(uuid),
  public.financeiro_relatorio(uuid, date, date, boolean)
to authenticated;
