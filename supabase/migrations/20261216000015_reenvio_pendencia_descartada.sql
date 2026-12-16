-- Reenvio de documento depois de descartar a pendência.
--
-- Um documento lido como ilegível (ou que só gerou pendências) fica com status
-- "processado", e o índice por sha256 recusa o mesmo arquivo como "já
-- importado". Se o administrador descarta essas pendências, o arquivo ficava
-- preso: sem lançamento, sem pendência e sem poder ser reenviado.
--
-- Regra nova: ao descartar a última pendência de um documento que não gerou
-- nenhum lançamento, o documento passa a "erro" (fora do índice de
-- duplicidade) e o mesmo arquivo pode ser enviado de novo. Documento que gerou
-- lançamento (ou com pendência resolvida/aberta) continua bloqueado, para não
-- duplicar movimentações.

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
  select * into d from public.financeiro_importacao_documentos where id = p.documento_id for update;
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

  -- Libera o arquivo para reenvio quando nada dele ficou no financeiro.
  if p_movimentacao_id is null and d.id is not null and d.status = 'processado'
     and not exists (select 1 from public.financeiro_pendencias where documento_id = d.id and status <> 'descartada')
     and not exists (select 1 from public.financeiro_movimentacoes where importacao_documento_id = d.id) then
    update public.financeiro_importacao_documentos
    set status = 'erro', mensagem = 'Pendência descartada: o arquivo pode ser enviado de novo.'
    where id = d.id;
  end if;
end
$$;

-- Documentos que já estão presos nessa situação (pendências todas descartadas
-- e nenhum lançamento) ficam liberados para reenvio.
update public.financeiro_importacao_documentos d
set status = 'erro', mensagem = 'Pendência descartada: o arquivo pode ser enviado de novo.'
where d.status = 'processado'
  and exists (select 1 from public.financeiro_pendencias p where p.documento_id = d.id)
  and not exists (select 1 from public.financeiro_pendencias p where p.documento_id = d.id and p.status <> 'descartada')
  and not exists (select 1 from public.financeiro_movimentacoes m where m.importacao_documento_id = d.id);
