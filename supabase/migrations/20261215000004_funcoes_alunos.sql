-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0004
-- Operações transacionais do domínio de alunos. Toda escrita em dados de
-- alunos passa por estas funções: elas validam permissão, campos permitidos,
-- regras de negócio e registram histórico, numa única transação.
-- Funções "publicas" (formulário e link do responsável) só podem ser
-- executadas pelo service_role, chamado exclusivamente pelo servidor Next.js.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Internos
-- -----------------------------------------------------------------------------

create or replace function public._historico(
  p_aluno_id uuid, p_academia_id uuid, p_tipo text, p_descricao text, p_dados jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.alunos_historico (aluno_id, academia_id, tipo, descricao, dados, usuario_id)
  values (p_aluno_id, p_academia_id, p_tipo, p_descricao, coalesce(p_dados, '{}'::jsonb), auth.uid())
$$;

create or replace function public._exigir(p_academia_id uuid, p_permissao text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.tem_permissao(p_academia_id, p_permissao) then
    raise exception 'Você não tem permissão para esta ação.' using errcode = '42501';
  end if;
end
$$;

create or replace function public._eh_menor(p_data_nascimento date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_data_nascimento > (current_date - interval '18 years')::date
$$;

-- Versão vigente de cada documento ativo (aprovada; ou a última provisória,
-- somente quando o servidor permitir explicitamente — nunca em produção).
create or replace function public._documentos_vigentes(p_academia_id uuid, p_permitir_provisorio boolean)
returns table (
  documento_id uuid, codigo text, nome text, obrigatorio boolean, aplica_a text,
  aceite_menor_por text, versao_id uuid, provisorio boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.codigo, d.nome, d.obrigatorio, d.aplica_a, d.aceite_menor_por, v.id, v.provisorio
  from public.documentos_legais d
  left join lateral (
    select vv.id, vv.provisorio
    from public.documentos_legais_versoes vv
    where vv.documento_id = d.id
      and (vv.status = 'aprovado' or (p_permitir_provisorio and vv.status = 'rascunho'))
    order by (vv.status = 'aprovado') desc, vv.versao desc
    limit 1
  ) v on true
  where d.academia_id = p_academia_id and d.ativo
  order by d.ordem
$$;

-- Documentos obrigatórios ainda sem aceite válido (não revogado) do aluno.
create or replace function public._aceites_pendentes(p_aluno_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(d.nome order by d.ordem), '{}')
  from public.alunos a
  join public.documentos_legais d on d.academia_id = a.academia_id and d.ativo and d.obrigatorio
  where a.id = p_aluno_id
    and (d.aplica_a = 'todos' or public._eh_menor(a.data_nascimento))
    and not exists (
      select 1
      from public.alunos_aceites ac
      join public.documentos_legais_versoes v on v.id = ac.documento_versao_id
      where ac.aluno_id = a.id and v.documento_id = d.id
        and ac.decisao = 'aceito' and ac.revogado_em is null
    )
$$;

-- Grava endereço, perfil esportivo, objetivos e (opcionalmente) saúde e
-- emergência a partir de um jsonb com campos explicitamente permitidos.
create or replace function public._aluno_gravar_detalhes(
  p_aluno_id uuid, p_academia_id uuid, p_dados jsonb, p_gravar_saude boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_end jsonb := coalesce(p_dados -> 'endereco', '{}'::jsonb);
  v_esp jsonb := coalesce(p_dados -> 'esportivo', '{}'::jsonb);
  v_sau jsonb := coalesce(p_dados -> 'saude', '{}'::jsonb);
  v_eme jsonb := coalesce(p_dados -> 'emergencia', '{}'::jsonb);
  v_ja_praticou boolean := coalesce((v_esp ->> 'ja_praticou')::boolean, false);
  v_faixa uuid;
  v_graus smallint := 0;
  v_data_nasc date;
  v_objetivo text;
begin
  select data_nascimento into v_data_nasc from public.alunos where id = p_aluno_id;

  -- Endereço (todos opcionais)
  insert into public.alunos_enderecos as e
    (aluno_id, academia_id, cep, logradouro, numero, complemento, bairro, cidade, estado, atualizado_por)
  values (
    p_aluno_id, p_academia_id,
    nullif(regexp_replace(coalesce(v_end ->> 'cep', ''), '\D', '', 'g'), ''),
    public.jtexto(v_end, 'logradouro'), public.jtexto(v_end, 'numero'),
    public.jtexto(v_end, 'complemento'), public.jtexto(v_end, 'bairro'),
    public.jtexto(v_end, 'cidade'), upper(public.jtexto(v_end, 'estado')), auth.uid()
  )
  on conflict (aluno_id) do update set
    cep = excluded.cep, logradouro = excluded.logradouro, numero = excluded.numero,
    complemento = excluded.complemento, bairro = excluded.bairro, cidade = excluded.cidade,
    estado = excluded.estado, atualizado_por = excluded.atualizado_por;

  -- Perfil esportivo: quem nunca praticou começa na faixa branca, sem graus.
  if v_ja_praticou and public.jtexto(v_esp, 'faixa_id') is not null then
    select id into v_faixa from public.faixas
    where id = (v_esp ->> 'faixa_id')::uuid and academia_id = p_academia_id and ativa;
    if v_faixa is null then
      raise exception 'Faixa inválida.' using errcode = 'P0001';
    end if;
    v_graus := coalesce((v_esp ->> 'graus')::smallint, 0);
  else
    select id into v_faixa from public.faixas
    where academia_id = p_academia_id
      and codigo = case
        when v_data_nasc > (current_date - interval '16 years')::date then 'infantil_branca'
        else 'adulta_branca' end;
    v_graus := 0;
  end if;

  insert into public.alunos_perfil_esportivo as pe (
    aluno_id, academia_id, ja_praticou, tempo_experiencia, academia_anterior,
    faixa_declarada_id, graus_declarados, peso_kg, altura_cm, objetivo_outro, atualizado_por
  ) values (
    p_aluno_id, p_academia_id, v_ja_praticou,
    case when v_ja_praticou then public.jtexto(v_esp, 'tempo_experiencia') end,
    case when v_ja_praticou then public.jtexto(v_esp, 'academia_anterior') end,
    v_faixa, v_graus,
    nullif(v_esp ->> 'peso_kg', '')::numeric, nullif(v_esp ->> 'altura_cm', '')::smallint,
    public.jtexto(v_esp, 'objetivo_outro'), auth.uid()
  )
  on conflict (aluno_id) do update set
    ja_praticou = excluded.ja_praticou, tempo_experiencia = excluded.tempo_experiencia,
    academia_anterior = excluded.academia_anterior, faixa_declarada_id = excluded.faixa_declarada_id,
    graus_declarados = excluded.graus_declarados, peso_kg = excluded.peso_kg,
    altura_cm = excluded.altura_cm, objetivo_outro = excluded.objetivo_outro,
    atualizado_por = excluded.atualizado_por;

  delete from public.alunos_objetivos where aluno_id = p_aluno_id;
  for v_objetivo in select jsonb_array_elements_text(coalesce(v_esp -> 'objetivos', '[]'::jsonb)) loop
    insert into public.alunos_objetivos (aluno_id, objetivo_id, academia_id)
    select p_aluno_id, o.id, p_academia_id
    from public.objetivos_esportivos o
    where o.id = v_objetivo::uuid and o.academia_id = p_academia_id and o.ativo
    on conflict do nothing;
  end loop;

  if p_gravar_saude then
    insert into public.alunos_saude as s (
      aluno_id, academia_id, possui_lesao, lesao_descricao, possui_condicao,
      condicao_descricao, cuidados_complementares, atualizado_por
    ) values (
      p_aluno_id, p_academia_id,
      coalesce((v_sau ->> 'possui_lesao')::boolean, false),
      case when coalesce((v_sau ->> 'possui_lesao')::boolean, false) then public.jtexto(v_sau, 'lesao_descricao') end,
      coalesce((v_sau ->> 'possui_condicao')::boolean, false),
      case when coalesce((v_sau ->> 'possui_condicao')::boolean, false) then public.jtexto(v_sau, 'condicao_descricao') end,
      public.jtexto(v_sau, 'cuidados_complementares'), auth.uid()
    )
    on conflict (aluno_id) do update set
      possui_lesao = excluded.possui_lesao, lesao_descricao = excluded.lesao_descricao,
      possui_condicao = excluded.possui_condicao, condicao_descricao = excluded.condicao_descricao,
      cuidados_complementares = excluded.cuidados_complementares, atualizado_por = excluded.atualizado_por;

    delete from public.alunos_contatos_emergencia where aluno_id = p_aluno_id;
    if public.jtexto(v_eme, 'nome') is not null and public.jtexto(v_eme, 'telefone') is not null then
      insert into public.alunos_contatos_emergencia (aluno_id, academia_id, nome, telefone, relacionamento, ordem)
      values (p_aluno_id, p_academia_id, public.jtexto(v_eme, 'nome'),
              regexp_replace(v_eme ->> 'telefone', '\D', '', 'g'),
              public.jtexto(v_eme, 'relacionamento'), 1);
    end if;
  end if;
end
$$;

-- Cria ou atualiza o responsável principal do aluno.
create or replace function public._aluno_gravar_responsavel(
  p_aluno_id uuid, p_academia_id uuid, p_resp jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_resp ->> 'id', '')::uuid;
  v_cpf text := nullif(regexp_replace(coalesce(p_resp ->> 'cpf', ''), '\D', '', 'g'), '');
  v_whats text := nullif(regexp_replace(coalesce(p_resp ->> 'whatsapp', ''), '\D', '', 'g'), '');
begin
  if public.jtexto(p_resp, 'nome') is null then
    return null;
  end if;
  if v_id is null then
    select ar.responsavel_id into v_id from public.alunos_responsaveis ar
    where ar.aluno_id = p_aluno_id and ar.principal limit 1;
  end if;
  if v_id is not null then
    update public.responsaveis set
      nome = public.jtexto(p_resp, 'nome'), cpf = v_cpf, whatsapp = v_whats,
      email = lower(public.jtexto(p_resp, 'email')), atualizado_por = auth.uid()
    where id = v_id and academia_id = p_academia_id;
    if not found then
      raise exception 'Responsável não encontrado.' using errcode = 'P0001';
    end if;
  else
    insert into public.responsaveis (academia_id, nome, cpf, whatsapp, email, criado_por, atualizado_por)
    values (p_academia_id, public.jtexto(p_resp, 'nome'), v_cpf, v_whats,
            lower(public.jtexto(p_resp, 'email')), auth.uid(), auth.uid())
    returning id into v_id;
  end if;
  insert into public.alunos_responsaveis (aluno_id, responsavel_id, academia_id, parentesco, principal, criado_por)
  values (p_aluno_id, v_id, p_academia_id, public.jtexto(p_resp, 'parentesco'), true, auth.uid())
  on conflict (aluno_id, responsavel_id) do update set parentesco = excluded.parentesco;
  return v_id;
end
$$;

-- Procura cadastro já existente com mesmo CPF, ou mesmo nome + nascimento,
-- ou mesmo WhatsApp + nascimento (desconsidera o próprio aluno).
create or replace function public._aluno_possivel_duplicado(
  p_academia_id uuid, p_aluno_id uuid, p_nome text, p_data_nascimento date, p_cpf text, p_whatsapp text
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id from public.alunos a
  where a.academia_id = p_academia_id
    and a.id is distinct from p_aluno_id
    and a.anonimizado_em is null
    and (
      (p_cpf is not null and a.cpf = p_cpf)
      or (a.nome_normalizado = public.normalizar_texto(p_nome) and a.data_nascimento = p_data_nascimento)
      or (p_whatsapp is not null and a.whatsapp = p_whatsapp and a.data_nascimento = p_data_nascimento)
    )
  order by a.criado_em
  limit 1
$$;

-- Registra aceites de documentos. p_codigos = documentos aceitos;
-- p_uso_imagem = decisão sobre o documento opcional de uso de imagem.
create or replace function public._registrar_aceites(
  p_aluno_id uuid, p_academia_id uuid, p_codigos text[], p_uso_imagem boolean,
  p_tipo text, p_nome text, p_responsavel_id uuid, p_forma text,
  p_ip_hash text, p_user_agent text, p_permitir_provisorio boolean, p_somente_quem text
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_menor boolean;
  v_total int := 0;
begin
  select public._eh_menor(data_nascimento) into v_menor from public.alunos where id = p_aluno_id;
  for r in select * from public._documentos_vigentes(p_academia_id, p_permitir_provisorio) loop
    continue when r.aplica_a = 'menores' and not v_menor;
    -- Para menores, cada documento é aceito por quem a configuração define.
    continue when p_somente_quem is not null and v_menor and r.aceite_menor_por <> p_somente_quem;
    continue when r.versao_id is null;
    if r.obrigatorio then
      if not (r.codigo = any (coalesce(p_codigos, '{}'))) then
        raise exception 'É necessário aceitar o documento: %.', r.nome using errcode = 'P0001';
      end if;
      insert into public.alunos_aceites (aluno_id, academia_id, documento_versao_id, decisao, aceito_por_tipo,
        aceito_por_nome, responsavel_id, forma_confirmacao, registrado_por, ip_hash, user_agent)
      values (p_aluno_id, p_academia_id, r.versao_id, 'aceito', p_tipo, p_nome, p_responsavel_id, p_forma,
        auth.uid(), p_ip_hash, left(p_user_agent, 300));
      v_total := v_total + 1;
    elsif p_uso_imagem is not null then
      insert into public.alunos_aceites (aluno_id, academia_id, documento_versao_id, decisao, aceito_por_tipo,
        aceito_por_nome, responsavel_id, forma_confirmacao, registrado_por, ip_hash, user_agent)
      values (p_aluno_id, p_academia_id, r.versao_id,
        case when p_uso_imagem then 'aceito' else 'recusado' end,
        p_tipo, p_nome, p_responsavel_id, p_forma, auth.uid(), p_ip_hash, left(p_user_agent, 300));
      v_total := v_total + 1;
    end if;
  end loop;
  return v_total;
end
$$;

-- Aprova o cadastro: valida pendências e gera a matrícula com bloqueio de linha.
create or replace function public._aprovar(p_aluno_id uuid, p_ignorar_duplicidade boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_pendentes text[];
  v_num bigint;
  v_sigla text;
  v_matricula text;
begin
  select * into a from public.alunos where id = p_aluno_id for update;
  if a.duplicidade_status = 'suspeita' and not p_ignorar_duplicidade then
    raise exception 'Possível cadastro duplicado. Analise e descarte a suspeita antes de aprovar.' using errcode = 'P0001';
  end if;
  if public._eh_menor(a.data_nascimento) and a.autorizacao_responsavel <> 'confirmada' then
    raise exception 'Aluno menor de idade: a autorização do responsável legal ainda não foi confirmada.' using errcode = 'P0001';
  end if;
  v_pendentes := public._aceites_pendentes(p_aluno_id);
  if array_length(v_pendentes, 1) > 0 then
    raise exception 'Documentos obrigatórios sem aceite: %.', array_to_string(v_pendentes, ', ') using errcode = 'P0001';
  end if;

  v_matricula := a.matricula;
  if v_matricula is null then
    update public.academias set proxima_matricula = proxima_matricula + 1
    where id = a.academia_id
    returning proxima_matricula - 1, sigla_matricula into v_num, v_sigla;
    v_matricula := v_sigla || '-' || lpad(v_num::text, 6, '0');
  end if;

  update public.alunos set
    situacao = 'ativo', matricula = v_matricula, situacao_motivo = null,
    data_entrada = coalesce(data_entrada, current_date),
    aprovado_em = coalesce(aprovado_em, now()), aprovado_por = coalesce(aprovado_por, auth.uid()),
    correcao_solicitada = false, correcao_motivo = null,
    duplicidade_status = case when duplicidade_status = 'suspeita' then 'descartada' else duplicidade_status end,
    atualizado_por = auth.uid()
  where id = p_aluno_id;

  perform public._historico(p_aluno_id, a.academia_id, 'aprovacao',
    'Inscrição aprovada. Matrícula ' || v_matricula || '.',
    jsonb_build_object('matricula', v_matricula, 'de', a.situacao, 'para', 'ativo'));
  return v_matricula;
end
$$;

-- -----------------------------------------------------------------------------
-- Formulário público (somente service_role)
-- -----------------------------------------------------------------------------

create or replace function public.cadastro_publico_registrar(
  p_academia_slug text,
  p_dados jsonb,
  p_permitir_provisorio boolean default false,
  p_ip_hash text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_academia uuid;
  v_abertas boolean;
  v_nome text := public.jtexto(p_dados, 'nome');
  v_nasc date := nullif(p_dados ->> 'data_nascimento', '')::date;
  v_cpf text := nullif(regexp_replace(coalesce(p_dados ->> 'cpf', ''), '\D', '', 'g'), '');
  v_whats text := nullif(regexp_replace(coalesce(p_dados ->> 'whatsapp', ''), '\D', '', 'g'), '');
  v_resp jsonb := coalesce(p_dados -> 'responsavel', '{}'::jsonb);
  v_menor boolean;
  v_dup uuid;
  v_aluno uuid;
  v_resp_id uuid;
  v_faltando text;
  v_aceitos text[];
  v_quem text := coalesce(public.jtexto(p_dados, 'aceito_por_nome'), public.jtexto(p_dados, 'nome'));
begin
  select ac.id, c.inscricoes_abertas into v_academia, v_abertas
  from public.academias ac
  join public.configuracoes_academia c on c.academia_id = ac.id
  where ac.slug = p_academia_slug and ac.ativa;
  if v_academia is null then
    raise exception 'Academia não encontrada.' using errcode = 'P0001';
  end if;
  if not v_abertas then
    raise exception 'As inscrições estão encerradas no momento.' using errcode = 'P0001';
  end if;

  if v_nome is null or v_nasc is null then
    raise exception 'Nome e data de nascimento são obrigatórios.' using errcode = 'P0001';
  end if;
  v_menor := public._eh_menor(v_nasc);

  select string_agg(d.nome, ', ') into v_faltando
  from public._documentos_vigentes(v_academia, p_permitir_provisorio) d
  where d.obrigatorio and d.versao_id is null and (d.aplica_a = 'todos' or v_menor);
  if v_faltando is not null then
    raise exception 'Cadastro indisponível: documentos obrigatórios aguardando aprovação (%).', v_faltando
      using errcode = 'P0001';
  end if;

  if not v_menor and v_whats is null then
    raise exception 'Informe o WhatsApp.' using errcode = 'P0001';
  end if;
  if v_menor and (public.jtexto(v_resp, 'nome') is null
      or nullif(regexp_replace(coalesce(v_resp ->> 'whatsapp', ''), '\D', '', 'g'), '') is null) then
    raise exception 'Para menores de idade, informe nome e WhatsApp do responsável legal.' using errcode = 'P0001';
  end if;

  v_dup := public._aluno_possivel_duplicado(v_academia, null, v_nome, v_nasc, v_cpf, v_whats);

  insert into public.alunos (
    academia_id, unidade_id, nome, data_nascimento, sexo, cpf, whatsapp, email, situacao,
    canal_cadastro, origem_conhecimento, origem_outro, observacoes,
    duplicidade_status, duplicado_de, autorizacao_responsavel
  ) values (
    v_academia,
    (select id from public.unidades where academia_id = v_academia and principal),
    v_nome, v_nasc, public.jtexto(p_dados, 'sexo'), v_cpf, v_whats,
    lower(public.jtexto(p_dados, 'email')), 'pendente', 'formulario_publico',
    public.jtexto(p_dados, 'origem_conhecimento'), public.jtexto(p_dados, 'origem_outro'),
    public.jtexto(p_dados, 'observacoes'),
    case when v_dup is null then 'nenhuma' else 'suspeita' end, v_dup,
    case when v_menor then 'pendente' else 'nao_aplicavel' end
  )
  returning id into v_aluno;

  perform public._aluno_gravar_detalhes(v_aluno, v_academia, p_dados, true);

  if public.jtexto(v_resp, 'nome') is not null then
    v_resp := v_resp - 'id';
    v_resp_id := public._aluno_gravar_responsavel(v_aluno, v_academia, v_resp);
  end if;

  select coalesce(array_agg(x), '{}') into v_aceitos
  from jsonb_array_elements_text(coalesce(p_dados -> 'aceites', '[]'::jsonb)) x;

  if v_menor then
    -- O menor (ou quem preenche) declara apenas o que lhe cabe; termo,
    -- privacidade, autorização e uso de imagem dependem do responsável (link).
    perform public._registrar_aceites(v_aluno, v_academia, v_aceitos, null, 'aluno', v_quem, null,
      'formulario_publico', p_ip_hash, p_user_agent, p_permitir_provisorio, 'aluno');
  else
    perform public._registrar_aceites(v_aluno, v_academia, v_aceitos,
      coalesce((p_dados ->> 'uso_imagem')::boolean, false), 'aluno', v_nome, null,
      'formulario_publico', p_ip_hash, p_user_agent, p_permitir_provisorio, null);
  end if;

  perform public._historico(v_aluno, v_academia, 'cadastro_criado',
    'Cadastro recebido pelo formulário público.',
    jsonb_build_object('menor', v_menor, 'possivel_duplicado', v_dup is not null));

  return jsonb_build_object('id', v_aluno, 'menor', v_menor, 'possivel_duplicado', v_dup is not null);
end
$$;

-- -----------------------------------------------------------------------------
-- Cadastro e edição administrativa
-- -----------------------------------------------------------------------------

create or replace function public.cadastro_administrativo_salvar(
  p_academia_id uuid, p_aluno_id uuid, p_dados jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aluno uuid := p_aluno_id;
  v_antes public.alunos%rowtype;
  v_nome text := public.jtexto(p_dados, 'nome');
  v_nasc date := nullif(p_dados ->> 'data_nascimento', '')::date;
  v_cpf text := nullif(regexp_replace(coalesce(p_dados ->> 'cpf', ''), '\D', '', 'g'), '');
  v_whats text := nullif(regexp_replace(coalesce(p_dados ->> 'whatsapp', ''), '\D', '', 'g'), '');
  v_resp jsonb := p_dados -> 'responsavel';
  v_saude boolean := p_dados ? 'saude';
  v_menor boolean;
  v_dup uuid;
  v_resp_id uuid;
  v_pres jsonb := p_dados -> 'aceites_presenciais';
  v_val jsonb := p_dados -> 'graduacao_validada';
  v_codigos text[];
  v_situacao text := coalesce(public.jtexto(p_dados, 'situacao_inicial'), 'pendente');
  v_obs text := public.jtexto(p_dados, 'observacao_interna');
  v_alteracoes text[] := '{}';
begin
  if v_aluno is null then
    perform public._exigir(p_academia_id, 'alunos.criar');
  else
    perform public._exigir(p_academia_id, 'alunos.editar');
    select * into v_antes from public.alunos where id = v_aluno and academia_id = p_academia_id for update;
    if v_antes.id is null then
      raise exception 'Aluno não encontrado.' using errcode = 'P0001';
    end if;
    if v_antes.anonimizado_em is not null then
      raise exception 'Cadastro anonimizado não pode ser editado.' using errcode = 'P0001';
    end if;
  end if;
  if v_saude then
    perform public._exigir(p_academia_id, 'alunos.saude.editar');
  end if;
  if v_nome is null or v_nasc is null then
    raise exception 'Nome e data de nascimento são obrigatórios.' using errcode = 'P0001';
  end if;
  v_menor := public._eh_menor(v_nasc);
  if v_menor and v_whats is null and (v_resp is null or public.jtexto(v_resp, 'whatsapp') is null) then
    raise exception 'Informe o WhatsApp do aluno ou do responsável.' using errcode = 'P0001';
  end if;
  if not v_menor and v_whats is null then
    raise exception 'Informe o WhatsApp.' using errcode = 'P0001';
  end if;

  v_dup := public._aluno_possivel_duplicado(p_academia_id, v_aluno, v_nome, v_nasc, v_cpf, v_whats);

  if v_aluno is null then
    insert into public.alunos (
      academia_id, unidade_id, nome, data_nascimento, sexo, cpf, whatsapp, email, situacao,
      canal_cadastro, origem_conhecimento, origem_outro, observacoes, duplicidade_status, duplicado_de,
      autorizacao_responsavel, criado_por, atualizado_por
    ) values (
      p_academia_id,
      (select id from public.unidades where academia_id = p_academia_id and principal),
      v_nome, v_nasc, public.jtexto(p_dados, 'sexo'), v_cpf, v_whats, lower(public.jtexto(p_dados, 'email')),
      'pendente', 'administrativo', public.jtexto(p_dados, 'origem_conhecimento'),
      public.jtexto(p_dados, 'origem_outro'), public.jtexto(p_dados, 'observacoes'),
      case when v_dup is null then 'nenhuma' else 'suspeita' end, v_dup,
      case when v_menor then 'pendente' else 'nao_aplicavel' end, auth.uid(), auth.uid()
    ) returning id into v_aluno;
    perform public._historico(v_aluno, p_academia_id, 'cadastro_criado',
      'Cadastro criado manualmente pela equipe.', jsonb_build_object('menor', v_menor));
  else
    if v_antes.nome is distinct from v_nome then v_alteracoes := v_alteracoes || 'nome'; end if;
    if v_antes.data_nascimento is distinct from v_nasc then v_alteracoes := v_alteracoes || 'data de nascimento'; end if;
    if v_antes.cpf is distinct from v_cpf then v_alteracoes := v_alteracoes || 'CPF'; end if;
    if v_antes.whatsapp is distinct from v_whats then v_alteracoes := v_alteracoes || 'WhatsApp'; end if;
    if v_antes.email is distinct from lower(public.jtexto(p_dados, 'email')) then v_alteracoes := v_alteracoes || 'e-mail'; end if;
    update public.alunos set
      nome = v_nome, data_nascimento = v_nasc, sexo = public.jtexto(p_dados, 'sexo'), cpf = v_cpf,
      whatsapp = v_whats, email = lower(public.jtexto(p_dados, 'email')),
      origem_conhecimento = public.jtexto(p_dados, 'origem_conhecimento'),
      origem_outro = public.jtexto(p_dados, 'origem_outro'),
      observacoes = public.jtexto(p_dados, 'observacoes'),
      autorizacao_responsavel = case
        when not v_menor then 'nao_aplicavel'
        when autorizacao_responsavel = 'nao_aplicavel' then 'pendente'
        else autorizacao_responsavel end,
      duplicidade_status = case
        when v_dup is not null and duplicidade_status = 'nenhuma' then 'suspeita'
        else duplicidade_status end,
      duplicado_de = coalesce(duplicado_de, v_dup),
      atualizado_por = auth.uid()
    where id = v_aluno;
  end if;

  perform public._aluno_gravar_detalhes(v_aluno, p_academia_id, p_dados, v_saude);

  if v_resp is not null and public.jtexto(v_resp, 'nome') is not null then
    v_resp_id := public._aluno_gravar_responsavel(v_aluno, p_academia_id, v_resp);
  end if;

  -- Graduação validada (exige permissão própria)
  if v_val is not null and public.jtexto(v_val, 'faixa_id') is not null then
    perform public._exigir(p_academia_id, 'graduacao.validar');
    update public.alunos_perfil_esportivo set
      faixa_validada_id = (v_val ->> 'faixa_id')::uuid,
      graus_validados = coalesce((v_val ->> 'graus')::smallint, 0),
      graduacao_validada_em = now(), graduacao_validada_por = auth.uid()
    where aluno_id = v_aluno
      and (faixa_validada_id is distinct from (v_val ->> 'faixa_id')::uuid
           or graus_validados is distinct from coalesce((v_val ->> 'graus')::smallint, 0));
    if found then
      perform public._historico(v_aluno, p_academia_id, 'graduacao_validada', 'Graduação validada pela equipe.',
        jsonb_build_object('faixa_id', v_val ->> 'faixa_id', 'graus', coalesce((v_val ->> 'graus')::int, 0)));
    end if;
  end if;

  -- Aceites registrados presencialmente (documento assinado / presença)
  if v_pres is not null and jsonb_typeof(v_pres -> 'documentos') = 'array'
     and jsonb_array_length(v_pres -> 'documentos') > 0 then
    perform public._exigir(p_academia_id, 'alunos.aprovar');
    select coalesce(array_agg(x), '{}') into v_codigos
    from jsonb_array_elements_text(v_pres -> 'documentos') x;
    perform public._registrar_aceites_presenciais(v_aluno, v_codigos,
      coalesce(public.jtexto(v_pres, 'aceito_por_nome'), v_nome),
      coalesce(public.jtexto(v_pres, 'aceito_por_tipo'), case when v_menor then 'responsavel' else 'aluno' end),
      (v_pres ->> 'uso_imagem')::boolean);
  end if;

  if v_obs is not null then
    perform public._exigir(p_academia_id, 'alunos.observacoes');
    insert into public.alunos_observacoes (aluno_id, academia_id, texto, criado_por)
    values (v_aluno, p_academia_id, v_obs, auth.uid());
  end if;

  if p_aluno_id is not null then
    perform public._historico(v_aluno, p_academia_id, 'cadastro_editado',
      'Cadastro atualizado pela equipe' ||
        case when array_length(v_alteracoes, 1) > 0 then ' (' || array_to_string(v_alteracoes, ', ') || ').' else '.' end,
      jsonb_build_object('campos', to_jsonb(v_alteracoes), 'saude', v_saude));
  elsif v_situacao = 'ativo' then
    perform public._exigir(p_academia_id, 'alunos.aprovar');
    perform public._aprovar(v_aluno, coalesce((p_dados ->> 'ignorar_duplicidade')::boolean, false));
  end if;

  return v_aluno;
end
$$;

-- Aceites presenciais (registrados pela equipe com base em documento físico).
create or replace function public._registrar_aceites_presenciais(
  p_aluno_id uuid, p_codigos text[], p_nome text, p_tipo text, p_uso_imagem boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_resp uuid;
  r record;
begin
  select * into a from public.alunos where id = p_aluno_id;
  if p_tipo not in ('aluno', 'responsavel') then
    raise exception 'Tipo de aceite inválido.' using errcode = 'P0001';
  end if;
  if p_tipo = 'responsavel' then
    select responsavel_id into v_resp from public.alunos_responsaveis
    where aluno_id = p_aluno_id order by principal desc limit 1;
  end if;
  for r in select * from public._documentos_vigentes(a.academia_id, false) loop
    continue when r.versao_id is null;
    continue when r.aplica_a = 'menores' and not public._eh_menor(a.data_nascimento);
    if r.obrigatorio and r.codigo = any (p_codigos) then
      insert into public.alunos_aceites (aluno_id, academia_id, documento_versao_id, decisao, aceito_por_tipo,
        aceito_por_nome, responsavel_id, forma_confirmacao, registrado_por)
      values (p_aluno_id, a.academia_id, r.versao_id, 'aceito', p_tipo, p_nome, v_resp, 'presencial', auth.uid());
    elsif not r.obrigatorio and p_uso_imagem is not null then
      insert into public.alunos_aceites (aluno_id, academia_id, documento_versao_id, decisao, aceito_por_tipo,
        aceito_por_nome, responsavel_id, forma_confirmacao, registrado_por)
      values (p_aluno_id, a.academia_id, r.versao_id, case when p_uso_imagem then 'aceito' else 'recusado' end,
        p_tipo, p_nome, v_resp, 'presencial', auth.uid());
    end if;
  end loop;
  if public._eh_menor(a.data_nascimento) and p_tipo = 'responsavel' and 'autorizacao_menor' = any (p_codigos) then
    update public.alunos set autorizacao_responsavel = 'confirmada' where id = p_aluno_id;
  end if;
  perform public._historico(p_aluno_id, a.academia_id, 'aceite_presencial',
    'Aceites registrados presencialmente pela equipe (' || p_nome || ').',
    jsonb_build_object('documentos', to_jsonb(p_codigos), 'tipo', p_tipo));
end
$$;

create or replace function public.aluno_registrar_aceites_presenciais(
  p_aluno_id uuid, p_documentos text[], p_aceito_por_nome text, p_aceito_por_tipo text, p_uso_imagem boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_academia uuid;
begin
  select academia_id into v_academia from public.alunos where id = p_aluno_id;
  if v_academia is null then
    raise exception 'Aluno não encontrado.' using errcode = 'P0001';
  end if;
  perform public._exigir(v_academia, 'alunos.aprovar');
  if coalesce(btrim(p_aceito_por_nome), '') = '' then
    raise exception 'Informe o nome de quem assinou.' using errcode = 'P0001';
  end if;
  perform public._registrar_aceites_presenciais(p_aluno_id, p_documentos, btrim(p_aceito_por_nome),
    p_aceito_por_tipo, p_uso_imagem);
end
$$;

-- -----------------------------------------------------------------------------
-- Situação cadastral
-- -----------------------------------------------------------------------------

create or replace function public.aluno_alterar_situacao(
  p_aluno_id uuid, p_situacao public.situacao_aluno, p_motivo text default null,
  p_ignorar_duplicidade boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_permitido boolean;
  v_matricula text;
  v_rotulo text;
begin
  select * into a from public.alunos where id = p_aluno_id for update;
  if a.id is null then
    raise exception 'Aluno não encontrado.' using errcode = 'P0001';
  end if;
  if a.situacao = p_situacao then
    return jsonb_build_object('situacao', a.situacao, 'matricula', a.matricula);
  end if;

  -- Transições permitidas
  v_permitido := case a.situacao
    when 'pendente' then p_situacao in ('ativo', 'rejeitado', 'arquivado')
    when 'ativo' then p_situacao in ('inativo', 'suspenso', 'arquivado')
    when 'inativo' then p_situacao in ('ativo', 'suspenso', 'arquivado')
    when 'suspenso' then p_situacao in ('ativo', 'inativo', 'arquivado')
    when 'rejeitado' then p_situacao in ('pendente', 'arquivado')
    -- Desarquivar: volta para análise (sem matrícula) ou como inativo.
    when 'arquivado' then p_situacao = (case when a.matricula is null then 'pendente' else 'inativo' end)::public.situacao_aluno
  end;
  if not coalesce(v_permitido, false) then
    raise exception 'Mudança de situação não permitida.' using errcode = 'P0001';
  end if;
  if a.anonimizado_em is not null then
    raise exception 'Cadastro anonimizado não pode mudar de situação.' using errcode = 'P0001';
  end if;

  if a.situacao in ('pendente', 'rejeitado') and p_situacao in ('ativo', 'rejeitado', 'pendente') then
    perform public._exigir(a.academia_id, 'alunos.aprovar');
  else
    perform public._exigir(a.academia_id, 'alunos.situacao');
  end if;

  if p_situacao in ('rejeitado', 'suspenso') and coalesce(btrim(p_motivo), '') = '' then
    raise exception 'Informe o motivo.' using errcode = 'P0001';
  end if;

  if p_situacao = 'ativo' and a.situacao = 'pendente' then
    v_matricula := public._aprovar(p_aluno_id, p_ignorar_duplicidade);
    return jsonb_build_object('situacao', 'ativo', 'matricula', v_matricula);
  end if;

  if p_situacao = 'ativo' and a.matricula is null then
    v_matricula := public._aprovar(p_aluno_id, p_ignorar_duplicidade);
    return jsonb_build_object('situacao', 'ativo', 'matricula', v_matricula);
  end if;

  update public.alunos set situacao = p_situacao, situacao_motivo = nullif(btrim(p_motivo), ''),
    atualizado_por = auth.uid()
  where id = p_aluno_id;

  v_rotulo := case p_situacao
    when 'ativo' then 'Aluno reativado'
    when 'inativo' then 'Aluno inativado'
    when 'suspenso' then 'Aluno suspenso'
    when 'rejeitado' then 'Inscrição rejeitada'
    when 'arquivado' then 'Cadastro arquivado'
    when 'pendente' then 'Inscrição reaberta para análise'
  end;
  perform public._historico(p_aluno_id, a.academia_id, 'situacao',
    v_rotulo || coalesce('. Motivo: ' || nullif(btrim(p_motivo), ''), '') || '.',
    jsonb_build_object('de', a.situacao, 'para', p_situacao));
  return jsonb_build_object('situacao', p_situacao, 'matricula', a.matricula);
end
$$;

create or replace function public.aluno_solicitar_correcao(p_aluno_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
begin
  select * into a from public.alunos where id = p_aluno_id for update;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.aprovar');
  if a.situacao <> 'pendente' then
    raise exception 'Só é possível solicitar correção de inscrições pendentes.' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'Descreva o que precisa ser corrigido.' using errcode = 'P0001';
  end if;
  update public.alunos set correcao_solicitada = true, correcao_motivo = btrim(p_motivo),
    correcao_solicitada_em = now(), atualizado_por = auth.uid()
  where id = p_aluno_id;
  perform public._historico(p_aluno_id, a.academia_id, 'correcao_solicitada',
    'Correção solicitada: ' || btrim(p_motivo), '{}'::jsonb);
end
$$;

create or replace function public.aluno_concluir_correcao(p_aluno_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
begin
  select * into a from public.alunos where id = p_aluno_id for update;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.editar');
  update public.alunos set correcao_solicitada = false, atualizado_por = auth.uid() where id = p_aluno_id;
  perform public._historico(p_aluno_id, a.academia_id, 'correcao_concluida', 'Correção concluída.', '{}'::jsonb);
end
$$;

create or replace function public.aluno_descartar_duplicidade(p_aluno_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
begin
  select * into a from public.alunos where id = p_aluno_id for update;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.aprovar');
  update public.alunos set duplicidade_status = 'descartada', atualizado_por = auth.uid() where id = p_aluno_id;
  perform public._historico(p_aluno_id, a.academia_id, 'duplicidade_descartada',
    'Suspeita de cadastro duplicado analisada e descartada.', '{}'::jsonb);
end
$$;

create or replace function public.aluno_revogar_aceite(p_aceite_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aceite public.alunos_aceites%rowtype;
  v_codigo text;
begin
  select * into v_aceite from public.alunos_aceites where id = p_aceite_id for update;
  if v_aceite.id is null or v_aceite.revogado_em is not null then
    raise exception 'Aceite não encontrado ou já revogado.' using errcode = 'P0001';
  end if;
  perform public._exigir(v_aceite.academia_id, 'alunos.editar');
  update public.alunos_aceites set revogado_em = now(), revogado_por = auth.uid(),
    motivo_revogacao = nullif(btrim(p_motivo), '')
  where id = p_aceite_id;
  select d.codigo into v_codigo from public.documentos_legais_versoes v
  join public.documentos_legais d on d.id = v.documento_id where v.id = v_aceite.documento_versao_id;
  if v_codigo = 'autorizacao_menor' then
    update public.alunos set autorizacao_responsavel = 'pendente' where id = v_aceite.aluno_id;
  end if;
  perform public._historico(v_aceite.aluno_id, v_aceite.academia_id, 'aceite_revogado',
    'Aceite revogado (' || v_codigo || ')' || coalesce('. Motivo: ' || nullif(btrim(p_motivo), ''), '') || '.',
    jsonb_build_object('documento', v_codigo));
end
$$;

-- -----------------------------------------------------------------------------
-- Responsável legal: link de confirmação
-- -----------------------------------------------------------------------------

create or replace function public.responsavel_gerar_link(p_aluno_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_resp public.responsaveis%rowtype;
  v_token text;
  v_expira timestamptz := now() + interval '7 days';
begin
  select * into a from public.alunos where id = p_aluno_id;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.editar');
  if not public._eh_menor(a.data_nascimento) then
    raise exception 'A autorização do responsável só se aplica a menores de idade.' using errcode = 'P0001';
  end if;
  if a.autorizacao_responsavel = 'confirmada' then
    raise exception 'A autorização do responsável já foi confirmada.' using errcode = 'P0001';
  end if;
  select r.* into v_resp from public.alunos_responsaveis ar
  join public.responsaveis r on r.id = ar.responsavel_id
  where ar.aluno_id = p_aluno_id order by ar.principal desc limit 1;
  if v_resp.id is null then
    raise exception 'Cadastre um responsável legal antes de gerar o link.' using errcode = 'P0001';
  end if;

  update public.autorizacoes_responsavel set status = 'revogada'
  where aluno_id = p_aluno_id and status = 'pendente';

  v_token := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.autorizacoes_responsavel (aluno_id, academia_id, responsavel_id, token_hash, expira_em, criado_por)
  values (p_aluno_id, a.academia_id, v_resp.id,
          encode(extensions.digest(v_token, 'sha256'), 'hex'), v_expira, auth.uid());

  perform public._historico(p_aluno_id, a.academia_id, 'autorizacao_link',
    'Link de autorização gerado para o responsável ' || v_resp.nome || '.', '{}'::jsonb);
  return jsonb_build_object('token', v_token, 'expira_em', v_expira,
    'responsavel_nome', v_resp.nome, 'responsavel_whatsapp', v_resp.whatsapp, 'aluno_nome', a.nome);
end
$$;

-- Dados para a página pública de confirmação (somente service_role).
create or replace function public.responsavel_consultar_link(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_aut public.autorizacoes_responsavel%rowtype;
  v_resultado jsonb;
begin
  select * into v_aut from public.autorizacoes_responsavel where token_hash = p_token_hash;
  if v_aut.id is null then
    return jsonb_build_object('status', 'invalido');
  end if;
  if v_aut.status = 'pendente' and v_aut.expira_em < now() then
    return jsonb_build_object('status', 'expirado');
  end if;
  select jsonb_build_object(
    'status', v_aut.status,
    'academia', ac.nome,
    'aluno_nome', split_part(a.nome, ' ', 1),
    'responsavel_nome', r.nome,
    'responsavel_tem_cpf', r.cpf is not null,
    'documentos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'codigo', d.codigo, 'nome', d.nome, 'obrigatorio', d.obrigatorio,
        'titulo', v.titulo, 'conteudo', v.conteudo, 'versao', v.versao, 'provisorio', v.provisorio
      ) order by d.ordem), '[]'::jsonb)
      from public.documentos_legais d
      join lateral (
        select vv.* from public.documentos_legais_versoes vv
        where vv.documento_id = d.id and vv.status in ('aprovado', 'rascunho')
        order by (vv.status = 'aprovado') desc, vv.versao desc limit 1
      ) v on true
      where d.academia_id = a.academia_id and d.ativo and d.aceite_menor_por = 'responsavel'
    )
  ) into v_resultado
  from public.alunos a
  join public.academias ac on ac.id = a.academia_id
  join public.responsaveis r on r.id = v_aut.responsavel_id
  where a.id = v_aut.aluno_id;
  return v_resultado;
end
$$;

create or replace function public.responsavel_confirmar_link(
  p_token_hash text, p_nome text, p_cpf text, p_aceites text[], p_uso_imagem boolean,
  p_permitir_provisorio boolean default false, p_ip_hash text default null, p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aut public.autorizacoes_responsavel%rowtype;
  v_resp public.responsaveis%rowtype;
  v_cpf text := nullif(regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g'), '');
begin
  select * into v_aut from public.autorizacoes_responsavel where token_hash = p_token_hash for update;
  if v_aut.id is null or v_aut.status <> 'pendente' or v_aut.expira_em < now() then
    raise exception 'Link inválido, expirado ou já utilizado.' using errcode = 'P0001';
  end if;
  select * into v_resp from public.responsaveis where id = v_aut.responsavel_id for update;
  if v_cpf is null or not public.cpf_valido(v_cpf) then
    raise exception 'Informe um CPF válido.' using errcode = 'P0001';
  end if;
  -- Se a equipe já tem o CPF do responsável, ele precisa coincidir.
  if v_resp.cpf is not null and v_resp.cpf <> v_cpf then
    raise exception 'Os dados informados não conferem com o cadastro do responsável.' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_nome), '') = '' or char_length(btrim(p_nome)) < 3 then
    raise exception 'Informe seu nome completo.' using errcode = 'P0001';
  end if;
  update public.responsaveis set cpf = v_cpf where id = v_resp.id and cpf is null;

  perform public._registrar_aceites(v_aut.aluno_id, v_aut.academia_id, p_aceites, coalesce(p_uso_imagem, false),
    'responsavel', btrim(p_nome), v_resp.id, 'link_responsavel', p_ip_hash, p_user_agent,
    p_permitir_provisorio, 'responsavel');

  update public.autorizacoes_responsavel set status = 'confirmada', confirmada_em = now() where id = v_aut.id;
  update public.alunos set autorizacao_responsavel = 'confirmada' where id = v_aut.aluno_id;
  perform public._historico(v_aut.aluno_id, v_aut.academia_id, 'autorizacao_confirmada',
    'Autorização confirmada pelo responsável legal ' || btrim(p_nome) || ' (link).',
    jsonb_build_object('uso_imagem', coalesce(p_uso_imagem, false)));
  return jsonb_build_object('ok', true);
end
$$;

-- -----------------------------------------------------------------------------
-- Responsáveis, documentos anexados, observações
-- -----------------------------------------------------------------------------

create or replace function public.aluno_vincular_responsavel(
  p_aluno_id uuid, p_responsavel_id uuid, p_parentesco text, p_principal boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_nome text;
begin
  select * into a from public.alunos where id = p_aluno_id;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.editar');
  select nome into v_nome from public.responsaveis where id = p_responsavel_id and academia_id = a.academia_id;
  if v_nome is null then raise exception 'Responsável não encontrado.' using errcode = 'P0001'; end if;
  if p_principal then
    update public.alunos_responsaveis set principal = false where aluno_id = p_aluno_id;
  end if;
  insert into public.alunos_responsaveis (aluno_id, responsavel_id, academia_id, parentesco, principal, criado_por)
  values (p_aluno_id, p_responsavel_id, a.academia_id, nullif(btrim(p_parentesco), ''), p_principal, auth.uid())
  on conflict (aluno_id, responsavel_id) do update set parentesco = excluded.parentesco, principal = excluded.principal;
  perform public._historico(p_aluno_id, a.academia_id, 'responsavel_vinculado',
    'Responsável vinculado: ' || v_nome || '.', '{}'::jsonb);
end
$$;

create or replace function public.aluno_salvar_responsavel(p_aluno_id uuid, p_dados jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_id uuid := nullif(p_dados ->> 'id', '')::uuid;
  v_cpf text := nullif(regexp_replace(coalesce(p_dados ->> 'cpf', ''), '\D', '', 'g'), '');
  v_whats text := nullif(regexp_replace(coalesce(p_dados ->> 'whatsapp', ''), '\D', '', 'g'), '');
begin
  select * into a from public.alunos where id = p_aluno_id;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.editar');
  if public.jtexto(p_dados, 'nome') is null then
    raise exception 'Informe o nome do responsável.' using errcode = 'P0001';
  end if;
  if v_id is null then
    insert into public.responsaveis (academia_id, nome, cpf, whatsapp, email, criado_por, atualizado_por)
    values (a.academia_id, public.jtexto(p_dados, 'nome'), v_cpf, v_whats, lower(public.jtexto(p_dados, 'email')),
            auth.uid(), auth.uid())
    returning id into v_id;
  else
    update public.responsaveis set nome = public.jtexto(p_dados, 'nome'), cpf = v_cpf, whatsapp = v_whats,
      email = lower(public.jtexto(p_dados, 'email')), atualizado_por = auth.uid()
    where id = v_id and academia_id = a.academia_id;
    if not found then raise exception 'Responsável não encontrado.' using errcode = 'P0001'; end if;
  end if;
  perform public.aluno_vincular_responsavel(p_aluno_id, v_id, public.jtexto(p_dados, 'parentesco'),
    coalesce((p_dados ->> 'principal')::boolean, true));
  return v_id;
end
$$;

create or replace function public.aluno_desvincular_responsavel(p_aluno_id uuid, p_responsavel_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_nome text;
begin
  select * into a from public.alunos where id = p_aluno_id;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.editar');
  select r.nome into v_nome from public.responsaveis r where r.id = p_responsavel_id;
  delete from public.alunos_responsaveis where aluno_id = p_aluno_id and responsavel_id = p_responsavel_id;
  perform public._historico(p_aluno_id, a.academia_id, 'responsavel_desvinculado',
    'Responsável desvinculado: ' || coalesce(v_nome, '—') || '.', '{}'::jsonb);
end
$$;

create or replace function public.aluno_registrar_documento(
  p_aluno_id uuid, p_titulo text, p_storage_path text, p_mime_type text, p_tamanho integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_id uuid;
begin
  select * into a from public.alunos where id = p_aluno_id;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'alunos.documentos.enviar');
  if p_storage_path not like a.academia_id::text || '/' || a.id::text || '/%' then
    raise exception 'Caminho de arquivo inválido.' using errcode = 'P0001';
  end if;
  insert into public.alunos_documentos (aluno_id, academia_id, titulo, storage_path, mime_type, tamanho_bytes, criado_por)
  values (p_aluno_id, a.academia_id, btrim(p_titulo), p_storage_path, p_mime_type, p_tamanho, auth.uid())
  returning id into v_id;
  perform public._historico(p_aluno_id, a.academia_id, 'documento_anexado',
    'Arquivo anexado: ' || btrim(p_titulo) || '.', '{}'::jsonb);
  return v_id;
end
$$;

create or replace function public.aluno_remover_documento(p_documento_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.alunos_documentos%rowtype;
begin
  select * into d from public.alunos_documentos where id = p_documento_id and removido_em is null for update;
  if d.id is null then raise exception 'Arquivo não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(d.academia_id, 'alunos.documentos.enviar');
  update public.alunos_documentos set removido_em = now(), removido_por = auth.uid() where id = d.id;
  perform public._historico(d.aluno_id, d.academia_id, 'documento_removido',
    'Arquivo removido: ' || d.titulo || '.', '{}'::jsonb);
  return d.storage_path;
end
$$;

-- -----------------------------------------------------------------------------
-- LGPD: anonimização (exclusão de dados pessoais mantendo estatística)
-- -----------------------------------------------------------------------------

create or replace function public.aluno_anonimizar(p_aluno_id uuid, p_motivo text)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.alunos%rowtype;
  v_arquivos text[];
begin
  select * into a from public.alunos where id = p_aluno_id for update;
  if a.id is null then raise exception 'Aluno não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(a.academia_id, 'lgpd.gerenciar');
  if a.situacao not in ('arquivado', 'rejeitado') then
    raise exception 'Arquive ou rejeite o cadastro antes de anonimizar.' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'Informe o motivo (ex.: solicitação do titular).' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(storage_path), '{}') into v_arquivos
  from public.alunos_documentos where aluno_id = p_aluno_id;
  if a.foto_path is not null then v_arquivos := v_arquivos || a.foto_path; end if;

  delete from public.alunos_saude where aluno_id = p_aluno_id;
  delete from public.alunos_contatos_emergencia where aluno_id = p_aluno_id;
  delete from public.alunos_enderecos where aluno_id = p_aluno_id;
  delete from public.alunos_observacoes where aluno_id = p_aluno_id;
  delete from public.alunos_documentos where aluno_id = p_aluno_id;
  delete from public.autorizacoes_responsavel where aluno_id = p_aluno_id;
  update public.alunos_perfil_esportivo set academia_anterior = null, peso_kg = null, altura_cm = null,
    objetivo_outro = null where aluno_id = p_aluno_id;
  update public.alunos_aceites set aceito_por_nome = 'Titular anonimizado', ip_hash = null, user_agent = null
  where aluno_id = p_aluno_id;
  -- Responsáveis sem outros alunos vinculados também são anonimizados.
  update public.responsaveis r set nome = 'Responsável anonimizado', cpf = null, whatsapp = null, email = null
  where r.id in (select responsavel_id from public.alunos_responsaveis where aluno_id = p_aluno_id)
    and not exists (select 1 from public.alunos_responsaveis x where x.responsavel_id = r.id and x.aluno_id <> p_aluno_id);
  update public.alunos set
    nome = 'Titular anonimizado', cpf = null, whatsapp = null, email = null, foto_path = null,
    observacoes = null, origem_outro = null, correcao_motivo = null, situacao_motivo = null,
    data_nascimento = make_date(extract(year from data_nascimento)::int, 1, 1),
    anonimizado_em = now(), situacao = 'arquivado', atualizado_por = auth.uid()
  where id = p_aluno_id;
  delete from public.alunos_historico where aluno_id = p_aluno_id;
  perform public._historico(p_aluno_id, a.academia_id, 'anonimizado',
    'Dados pessoais anonimizados. Motivo: ' || btrim(p_motivo) || '.', '{}'::jsonb);
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (a.academia_id, auth.uid(), 'aluno.anonimizado', 'alunos', p_aluno_id, '{}'::jsonb);
  return v_arquivos;
end
$$;

-- -----------------------------------------------------------------------------
-- Documentos legais: nova versão e aprovação
-- -----------------------------------------------------------------------------

create or replace function public.documento_nova_versao(p_documento_id uuid, p_titulo text, p_conteudo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.documentos_legais%rowtype;
  v_id uuid;
begin
  select * into d from public.documentos_legais where id = p_documento_id for update;
  if d.id is null then raise exception 'Documento não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(d.academia_id, 'documentos_legais.gerenciar');
  insert into public.documentos_legais_versoes (documento_id, academia_id, versao, titulo, conteudo, criado_por)
  values (d.id, d.academia_id,
    coalesce((select max(versao) from public.documentos_legais_versoes where documento_id = d.id), 0) + 1,
    btrim(p_titulo), p_conteudo, auth.uid())
  returning id into v_id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (d.academia_id, auth.uid(), 'documento.versao_criada', 'documentos_legais_versoes', v_id,
    jsonb_build_object('documento', d.codigo));
  return v_id;
end
$$;

create or replace function public.documento_aprovar_versao(p_versao_id uuid)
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
  perform public._exigir(v.academia_id, 'documentos_legais.aprovar');
  if v.status <> 'rascunho' then
    raise exception 'Somente rascunhos podem ser aprovados.' using errcode = 'P0001';
  end if;
  if v.conteudo ilike '%[PROVISÓRIO%' or v.conteudo ilike '%TEXTO PROVISÓRIO%' then
    raise exception 'Remova as marcações de texto provisório antes de aprovar.' using errcode = 'P0001';
  end if;
  update public.documentos_legais_versoes set status = 'arquivado'
  where documento_id = v.documento_id and status = 'aprovado';
  update public.documentos_legais_versoes set status = 'aprovado', provisorio = false,
    aprovado_em = now(), aprovado_por = auth.uid()
  where id = p_versao_id;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (v.academia_id, auth.uid(), 'documento.versao_aprovada', 'documentos_legais_versoes', v.id,
    jsonb_build_object('versao', v.versao));
end
$$;

-- -----------------------------------------------------------------------------
-- Auditoria e rate limit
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
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), left(p_acao, 80), left(p_entidade, 60), p_entidade_id,
          coalesce(p_detalhes, '{}'::jsonb));
end
$$;

-- Retorna true se a requisição está dentro do limite (janela fixa).
create or replace function public.consumir_limite(p_chave text, p_maximo int, p_janela_segundos int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inicio timestamptz := to_timestamp(floor(extract(epoch from now()) / p_janela_segundos) * p_janela_segundos);
  v_contagem int;
begin
  insert into public.limites_requisicoes as l (chave, janela_inicio, contagem)
  values (p_chave, v_inicio, 1)
  on conflict (chave, janela_inicio) do update set contagem = l.contagem + 1
  returning contagem into v_contagem;
  -- Limpeza oportunista de janelas antigas.
  if random() < 0.02 then
    delete from public.limites_requisicoes where janela_inicio < now() - interval '1 day';
  end if;
  return v_contagem <= p_maximo;
end
$$;

-- -----------------------------------------------------------------------------
-- Indicadores e dashboard (security invoker: respeitam o RLS de quem consulta)
-- -----------------------------------------------------------------------------

create or replace function public.alunos_indicadores(p_academia_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*) filter (where situacao <> 'arquivado'),
    'ativos', count(*) filter (where situacao = 'ativo'),
    'pendentes', count(*) filter (where situacao = 'pendente'),
    'inativos', count(*) filter (where situacao = 'inativo'),
    'suspensos', count(*) filter (where situacao = 'suspenso'),
    'rejeitados', count(*) filter (where situacao = 'rejeitado'),
    'arquivados', count(*) filter (where situacao = 'arquivado')
  )
  from public.alunos
  where academia_id = p_academia_id
$$;

create or replace function public.dashboard_resumo(p_academia_id uuid)
returns jsonb
language sql
stable
set search_path = ''
set timezone = 'America/Sao_Paulo'
as $$
  with base as (
    select a.id, a.nome, a.situacao, a.criado_em, a.data_nascimento, a.matricula,
      extract(year from age(current_date, a.data_nascimento))::int as idade,
      coalesce(pe.faixa_validada_id, pe.faixa_declarada_id) as faixa_id
    from public.alunos a
    left join public.alunos_perfil_esportivo pe on pe.aluno_id = a.id
    where a.academia_id = p_academia_id
  ),
  vigentes as (select * from base where situacao not in ('arquivado', 'rejeitado')),
  meses as (
    select generate_series(date_trunc('month', current_date) - interval '11 months',
                           date_trunc('month', current_date), interval '1 month')::date as mes
  )
  select jsonb_build_object(
    'indicadores', jsonb_build_object(
      'total', (select count(*) from base where situacao <> 'arquivado'),
      'ativos', (select count(*) from base where situacao = 'ativo'),
      'pendentes', (select count(*) from base where situacao = 'pendente'),
      'inativos', (select count(*) from base where situacao = 'inativo'),
      'novos_mes', (select count(*) from base where criado_em >= date_trunc('month', now())),
      'menores', (select count(*) from vigentes where idade < 18)
    ),
    'evolucao_mensal', (
      select jsonb_agg(jsonb_build_object('mes', to_char(m.mes, 'YYYY-MM'),
        'total', (select count(*) from base b where date_trunc('month', b.criado_em)::date = m.mes)) order by m.mes)
      from meses m
    ),
    'por_faixa', (
      select coalesce(jsonb_agg(jsonb_build_object('faixa', f.nome, 'cor', f.cor_principal,
        'cor_secundaria', f.cor_secundaria, 'padrao', f.padrao, 'total', x.total) order by f.ordem), '[]'::jsonb)
      from (select faixa_id, count(*) as total from vigentes group by faixa_id) x
      join public.faixas f on f.id = x.faixa_id
    ),
    'por_faixa_etaria', (
      select jsonb_agg(jsonb_build_object('faixa', g.rotulo, 'total',
        (select count(*) from vigentes v where v.idade between g.minimo and g.maximo)) order by g.minimo)
      from (values ('Até 9', 0, 9), ('10 a 13', 10, 13), ('14 a 17', 14, 17), ('18 a 29', 18, 29),
                   ('30 a 39', 30, 39), ('40 a 49', 40, 49), ('50+', 50, 200)) g(rotulo, minimo, maximo)
    ),
    'por_situacao', (
      select coalesce(jsonb_agg(jsonb_build_object('situacao', situacao, 'total', total)), '[]'::jsonb)
      from (select situacao, count(*) as total from base group by situacao) s
    ),
    'recentes', (
      select coalesce(jsonb_agg(r order by r.criado_em desc), '[]'::jsonb)
      from (select id, nome, situacao, criado_em, idade, matricula from base order by criado_em desc limit 6) r
    )
  )
$$;

-- -----------------------------------------------------------------------------
-- Usuários da academia (gestão de acessos)
-- -----------------------------------------------------------------------------

create or replace function public.usuarios_da_academia(p_academia_id uuid)
returns table (
  id uuid, nome text, email text, ativo boolean, ultimo_acesso timestamptz, criado_em timestamptz,
  funcoes text[], permissoes_extras text[], permissoes_revogadas text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._exigir(p_academia_id, 'usuarios.gerenciar');
  return query
  select p.id, p.nome, p.email, p.ativo, u.last_sign_in_at, p.criado_em,
    coalesce((select array_agg(f.codigo order by f.ordem) from public.usuarios_funcoes uf
      join public.funcoes f on f.id = uf.funcao_id
      where uf.usuario_id = p.id and uf.academia_id = p_academia_id and uf.ativo), '{}'),
    coalesce((select array_agg(pe.codigo) from public.usuarios_permissoes up
      join public.permissoes pe on pe.id = up.permissao_id
      where up.usuario_id = p.id and up.academia_id = p_academia_id and up.concedida), '{}'),
    coalesce((select array_agg(pe.codigo) from public.usuarios_permissoes up
      join public.permissoes pe on pe.id = up.permissao_id
      where up.usuario_id = p.id and up.academia_id = p_academia_id and not up.concedida), '{}')
  from public.perfis p
  join auth.users u on u.id = p.id
  where exists (select 1 from public.usuarios_funcoes uf where uf.usuario_id = p.id and uf.academia_id = p_academia_id)
  order by p.nome;
end
$$;

-- Ativa/desativa o acesso de um usuário na academia (desativa as funções).
create or replace function public.usuario_definir_acesso(
  p_academia_id uuid, p_usuario_id uuid, p_funcoes text[], p_extras text[], p_revogadas text[], p_ativo boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._exigir(p_academia_id, 'usuarios.gerenciar');
  if p_usuario_id = auth.uid() and not p_ativo then
    raise exception 'Você não pode desativar o próprio acesso.' using errcode = 'P0001';
  end if;
  -- Funções: ativa as escolhidas, desativa as demais.
  insert into public.usuarios_funcoes (usuario_id, academia_id, funcao_id, ativo, criado_por)
  select p_usuario_id, p_academia_id, f.id, p_ativo, auth.uid()
  from public.funcoes f where f.codigo = any (coalesce(p_funcoes, '{}'))
  on conflict (usuario_id, academia_id, funcao_id) do update set ativo = excluded.ativo;
  update public.usuarios_funcoes uf set ativo = false
  from public.funcoes f
  where f.id = uf.funcao_id and uf.usuario_id = p_usuario_id and uf.academia_id = p_academia_id
    and (not (f.codigo = any (coalesce(p_funcoes, '{}'))) or not p_ativo) and uf.ativo;

  delete from public.usuarios_permissoes where usuario_id = p_usuario_id and academia_id = p_academia_id;
  insert into public.usuarios_permissoes (usuario_id, academia_id, permissao_id, concedida, criado_por)
  select p_usuario_id, p_academia_id, pe.id, true, auth.uid()
  from public.permissoes pe where pe.codigo = any (coalesce(p_extras, '{}'));
  insert into public.usuarios_permissoes (usuario_id, academia_id, permissao_id, concedida, criado_por)
  select p_usuario_id, p_academia_id, pe.id, false, auth.uid()
  from public.permissoes pe where pe.codigo = any (coalesce(p_revogadas, '{}'))
  on conflict (usuario_id, academia_id, permissao_id) do nothing;

  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p_academia_id, auth.uid(), 'usuario.acesso_alterado', 'perfis', p_usuario_id,
    jsonb_build_object('funcoes', to_jsonb(p_funcoes), 'ativo', p_ativo,
      'extras', to_jsonb(p_extras), 'revogadas', to_jsonb(p_revogadas)));
end
$$;

-- -----------------------------------------------------------------------------
-- Permissões de execução
-- -----------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.normalizar_texto(text),
  public.cpf_valido(text),
  public.tem_permissao(uuid, text),
  public.minhas_permissoes(uuid),
  public.minhas_academias(),
  public.eh_membro_academia(uuid),
  public.cadastro_administrativo_salvar(uuid, uuid, jsonb),
  public.aluno_registrar_aceites_presenciais(uuid, text[], text, text, boolean),
  public.aluno_alterar_situacao(uuid, public.situacao_aluno, text, boolean),
  public.aluno_solicitar_correcao(uuid, text),
  public.aluno_concluir_correcao(uuid),
  public.aluno_descartar_duplicidade(uuid),
  public.aluno_revogar_aceite(uuid, text),
  public.responsavel_gerar_link(uuid),
  public.aluno_vincular_responsavel(uuid, uuid, text, boolean),
  public.aluno_salvar_responsavel(uuid, jsonb),
  public.aluno_desvincular_responsavel(uuid, uuid),
  public.aluno_registrar_documento(uuid, text, text, text, integer),
  public.aluno_remover_documento(uuid),
  public.aluno_anonimizar(uuid, text),
  public.documento_nova_versao(uuid, text, text),
  public.documento_aprovar_versao(uuid),
  public.registrar_auditoria(uuid, text, text, uuid, jsonb),
  public.alunos_indicadores(uuid),
  public.dashboard_resumo(uuid),
  public.usuarios_da_academia(uuid),
  public.usuario_definir_acesso(uuid, uuid, text[], text[], text[], boolean)
to authenticated;

-- Somente o servidor (service_role) executa as operações públicas.
grant execute on function
  public.cadastro_publico_registrar(text, jsonb, boolean, text, text),
  public.responsavel_consultar_link(text),
  public.responsavel_confirmar_link(text, text, text, text[], boolean, boolean, text, text),
  public.consumir_limite(text, int, int)
to service_role;

-- Funções usadas em políticas/visões precisam ser executáveis por quem consulta.
grant execute on function public._eh_menor(date) to authenticated;
