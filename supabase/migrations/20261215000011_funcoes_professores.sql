-- =============================================================================
-- CJJ | Jiu-Jitsu de Cristo — Migration 0011 (Fase 02)
-- Operações transacionais de professores. Toda escrita passa por estas
-- funções: conferem a permissão (_exigir), validam regras e registram
-- histórico/auditoria na mesma transação.
-- =============================================================================

create or replace function public._professor_historico(
  p_professor_id uuid, p_academia_id uuid, p_tipo text, p_descricao text, p_dados jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.professores_historico (professor_id, academia_id, tipo, descricao, dados, usuario_id)
  values (p_professor_id, p_academia_id, p_tipo, p_descricao, coalesce(p_dados, '{}'::jsonb), auth.uid())
$$;

-- Liga/desliga somente o perfil de acesso "professor" da conta nesta academia.
-- Outros perfis da mesma conta (administrador, aluno...) nunca são tocados.
create or replace function public._professor_perfil_acesso(p_usuario_id uuid, p_academia_id uuid, p_ativo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_funcao uuid;
begin
  select id into v_funcao from public.funcoes where codigo = 'professor';
  if p_ativo then
    insert into public.usuarios_funcoes (usuario_id, academia_id, funcao_id, ativo, criado_por)
    values (p_usuario_id, p_academia_id, v_funcao, true, auth.uid())
    on conflict (usuario_id, academia_id, funcao_id) do update set ativo = true;
  else
    update public.usuarios_funcoes set ativo = false
    where usuario_id = p_usuario_id and academia_id = p_academia_id and funcao_id = v_funcao and ativo;
  end if;
end
$$;

-- Mudança de situação com as regras e efeitos colaterais.
create or replace function public._professor_mudar_situacao(
  p_professor_id uuid, p_situacao public.situacao_professor, p_motivo text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
  v_rotulo text;
begin
  select * into p from public.professores where id = p_professor_id for update;
  if p.situacao = p_situacao then
    return;
  end if;
  if p_situacao = 'arquivado' or p.situacao = 'arquivado' then
    perform public._exigir(p.academia_id, 'professores.arquivar');
  else
    perform public._exigir(p.academia_id, 'professores.situacao');
  end if;
  if p.situacao = 'arquivado' and p_situacao = 'ativo' then
    raise exception 'Desarquive o professor como inativo antes de reativá-lo.' using errcode = 'P0001';
  end if;

  update public.professores
     set situacao = p_situacao,
         situacao_motivo = nullif(btrim(coalesce(p_motivo, '')), ''),
         atualizado_por = auth.uid()
   where id = p.id;

  v_rotulo := case p_situacao when 'ativo' then 'ativo' when 'inativo' then 'inativo' else 'arquivado' end;
  perform public._professor_historico(p.id, p.academia_id, 'situacao',
    'Situação alterada para ' || v_rotulo || '.' ||
      coalesce(' Motivo: ' || nullif(btrim(coalesce(p_motivo, '')), '') || '.', ''),
    jsonb_build_object('de', p.situacao, 'para', p_situacao));

  -- Inativar ou arquivar suspende o acesso técnico (somente o perfil
  -- "professor"); a reativação do acesso é sempre uma decisão explícita.
  if p_situacao in ('inativo', 'arquivado') and p.usuario_id is not null
     and p.acesso_status in ('ativo', 'convite_enviado') then
    perform public._professor_perfil_acesso(p.usuario_id, p.academia_id, false);
    update public.professores set acesso_status = 'suspenso' where id = p.id;
    perform public._professor_historico(p.id, p.academia_id, 'acesso',
      'Acesso técnico suspenso automaticamente (professor ' || v_rotulo || '). Outros perfis da conta foram mantidos.');
  end if;
end
$$;

-- -----------------------------------------------------------------------------
-- Cadastro e edição
-- -----------------------------------------------------------------------------

create or replace function public.professor_salvar(p_academia_id uuid, p_professor_id uuid, p_dados jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
  v_id uuid;
  v_num bigint;
  v_codigo text;
  v_funcao uuid;
  v_aluno uuid;
  v_cpf text := public.jtexto(p_dados, 'cpf');
  v_email text := lower(public.jtexto(p_dados, 'email'));
  v_end jsonb := coalesce(p_dados -> 'endereco', '{}'::jsonb);
  v_emerg jsonb := coalesce(p_dados -> 'emergencia', '{}'::jsonb);
  v_tec jsonb := coalesce(p_dados -> 'tecnico', '{}'::jsonb);
  v_vin jsonb := coalesce(p_dados -> 'vinculo', '{}'::jsonb);
  v_faixa uuid;
  v_situacao public.situacao_professor;
  v_item jsonb;
  v_mods text[];
  v_validas int;
begin
  if p_professor_id is null then
    perform public._exigir(p_academia_id, 'professores.criar');
  else
    select * into p from public.professores where id = p_professor_id and academia_id = p_academia_id for update;
    if p.id is null then raise exception 'Professor não encontrado.' using errcode = 'P0001'; end if;
    perform public._exigir(p_academia_id, 'professores.editar');
    if p.situacao = 'arquivado' then
      raise exception 'Professor arquivado não pode ser editado. Desarquive antes.' using errcode = 'P0001';
    end if;
  end if;

  if public.jtexto(p_dados, 'nome') is null or char_length(public.jtexto(p_dados, 'nome')) < 3 then
    raise exception 'Informe o nome completo.' using errcode = 'P0001';
  end if;
  if public.jtexto(p_dados, 'data_nascimento') is null then
    raise exception 'Informe a data de nascimento.' using errcode = 'P0001';
  end if;
  if public.jtexto(p_dados, 'whatsapp') is null then
    raise exception 'Informe o WhatsApp.' using errcode = 'P0001';
  end if;

  select id into v_funcao from public.funcoes_tecnicas
  where academia_id = p_academia_id and codigo = public.jtexto(v_vin, 'funcao_tecnica') and ativa;
  if v_funcao is null then raise exception 'Escolha a função técnica.' using errcode = 'P0001'; end if;

  -- Duplicidades com mensagem clara (os índices únicos garantem de qualquer forma).
  if v_cpf is not null and exists (
    select 1 from public.professores where academia_id = p_academia_id and cpf = v_cpf
      and id is distinct from p_professor_id
  ) then
    raise exception 'Já existe um professor com este CPF.' using errcode = 'P0001';
  end if;
  if v_email is not null and exists (
    select 1 from public.professores where academia_id = p_academia_id and lower(email) = v_email
      and id is distinct from p_professor_id
  ) then
    raise exception 'Já existe um professor com este e-mail.' using errcode = 'P0001';
  end if;
  if p.usuario_id is not null and p.email is not null and v_email is distinct from lower(p.email)
     and p.acesso_status <> 'sem_acesso' then
    raise exception 'O e-mail está ligado à conta de acesso e não pode ser alterado aqui.' using errcode = 'P0001';
  end if;

  -- Vínculo com o cadastro de aluno: só por escolha explícita da equipe.
  v_aluno := nullif(p_dados ->> 'aluno_id', '')::uuid;
  if v_aluno is distinct from p.aluno_id then
    if v_aluno is not null then
      perform public._exigir(p_academia_id, 'alunos.ver');
      if not exists (select 1 from public.alunos where id = v_aluno and academia_id = p_academia_id and anonimizado_em is null) then
        raise exception 'Cadastro de aluno não encontrado.' using errcode = 'P0001';
      end if;
      if exists (select 1 from public.professores where academia_id = p_academia_id and aluno_id = v_aluno
                 and id is distinct from p_professor_id) then
        raise exception 'Este aluno já está vinculado a outro professor.' using errcode = 'P0001';
      end if;
    end if;
  end if;

  v_situacao := coalesce(nullif(v_vin ->> 'situacao', ''),
    case when p_professor_id is null then 'ativo' else p.situacao::text end)::public.situacao_professor;
  if v_situacao = 'arquivado' then
    raise exception 'Use a ação Arquivar para arquivar um professor.' using errcode = 'P0001';
  end if;

  if p_professor_id is null then
    update public.academias set proximo_codigo_professor = proximo_codigo_professor + 1
    where id = p_academia_id
    returning proximo_codigo_professor - 1 into v_num;
    v_codigo := 'PROF-' || case when v_num > 9999 then v_num::text else lpad(v_num::text, 4, '0') end;

    insert into public.professores (
      academia_id, codigo, aluno_id, nome, apelido, data_nascimento, sexo, cpf, whatsapp, email,
      cep, logradouro, numero, complemento, bairro, cidade, estado,
      emergencia_nome, emergencia_telefone, emergencia_relacao,
      funcao_tecnica_id, tipo_vinculo, publico, data_entrada, observacoes_internas, situacao,
      criado_por, atualizado_por
    ) values (
      p_academia_id, v_codigo, v_aluno, public.jtexto(p_dados, 'nome'), public.jtexto(p_dados, 'apelido'),
      (p_dados ->> 'data_nascimento')::date, public.jtexto(p_dados, 'sexo'), v_cpf,
      public.jtexto(p_dados, 'whatsapp'), v_email,
      public.jtexto(v_end, 'cep'), public.jtexto(v_end, 'logradouro'), public.jtexto(v_end, 'numero'),
      public.jtexto(v_end, 'complemento'), public.jtexto(v_end, 'bairro'), public.jtexto(v_end, 'cidade'),
      public.jtexto(v_end, 'estado'),
      public.jtexto(v_emerg, 'nome'), public.jtexto(v_emerg, 'telefone'), public.jtexto(v_emerg, 'relacao'),
      v_funcao, coalesce(public.jtexto(v_vin, 'tipo_vinculo'), 'voluntario'),
      coalesce(public.jtexto(v_vin, 'publico'), 'ambos'),
      nullif(v_vin ->> 'data_entrada', '')::date, public.jtexto(v_vin, 'observacoes_internas'), v_situacao,
      auth.uid(), auth.uid()
    )
    returning id into v_id;
    perform public._professor_historico(v_id, p_academia_id, 'criado',
      'Professor cadastrado com o código ' || v_codigo || '.');
    if v_aluno is not null then
      perform public._professor_historico(v_id, p_academia_id, 'aluno_vinculado',
        'Vinculado ao cadastro de aluno existente (dados pessoais reaproveitados com confirmação).');
    end if;
  else
    v_id := p.id;
    update public.professores set
      aluno_id = v_aluno,
      nome = public.jtexto(p_dados, 'nome'),
      apelido = public.jtexto(p_dados, 'apelido'),
      data_nascimento = (p_dados ->> 'data_nascimento')::date,
      sexo = public.jtexto(p_dados, 'sexo'),
      cpf = v_cpf,
      whatsapp = public.jtexto(p_dados, 'whatsapp'),
      email = v_email,
      cep = public.jtexto(v_end, 'cep'),
      logradouro = public.jtexto(v_end, 'logradouro'),
      numero = public.jtexto(v_end, 'numero'),
      complemento = public.jtexto(v_end, 'complemento'),
      bairro = public.jtexto(v_end, 'bairro'),
      cidade = public.jtexto(v_end, 'cidade'),
      estado = public.jtexto(v_end, 'estado'),
      emergencia_nome = public.jtexto(v_emerg, 'nome'),
      emergencia_telefone = public.jtexto(v_emerg, 'telefone'),
      emergencia_relacao = public.jtexto(v_emerg, 'relacao'),
      funcao_tecnica_id = v_funcao,
      tipo_vinculo = coalesce(public.jtexto(v_vin, 'tipo_vinculo'), p.tipo_vinculo),
      publico = coalesce(public.jtexto(v_vin, 'publico'), p.publico),
      data_entrada = nullif(v_vin ->> 'data_entrada', '')::date,
      observacoes_internas = public.jtexto(v_vin, 'observacoes_internas'),
      atualizado_por = auth.uid()
    where id = v_id;
    perform public._professor_historico(v_id, p_academia_id, 'editado', 'Cadastro atualizado.');
    if v_aluno is distinct from p.aluno_id then
      perform public._professor_historico(v_id, p_academia_id, 'aluno_vinculado',
        case when v_aluno is null then 'Vínculo com o cadastro de aluno removido.'
             else 'Vinculado ao cadastro de aluno existente (com confirmação).' end);
    end if;
    -- Mudança de situação pelo formulário segue as mesmas regras da ação.
    if v_situacao is distinct from p.situacao then
      perform public._professor_mudar_situacao(v_id, v_situacao, null);
    end if;
  end if;

  -- Perfil técnico (faixas da academia; graus validados por gatilho).
  v_faixa := nullif(v_tec ->> 'faixa_id', '')::uuid;
  if v_faixa is not null and not exists (select 1 from public.faixas where id = v_faixa and academia_id = p_academia_id) then
    raise exception 'Faixa inválida.' using errcode = 'P0001';
  end if;
  insert into public.professores_perfil_tecnico as t (
    professor_id, academia_id, faixa_id, graus, data_ultima_graduacao, ano_inicio_jiu_jitsu,
    ano_inicio_professor, mestre_graduacao, equipe_origem, federacao, registro_federacao,
    certificacoes, especialidades, historico_esportivo, atualizado_por
  ) values (
    v_id, p_academia_id, v_faixa, coalesce(nullif(v_tec ->> 'graus', '')::smallint, 0),
    nullif(v_tec ->> 'data_ultima_graduacao', '')::date,
    nullif(v_tec ->> 'ano_inicio_jiu_jitsu', '')::smallint,
    nullif(v_tec ->> 'ano_inicio_professor', '')::smallint,
    public.jtexto(v_tec, 'mestre_graduacao'), public.jtexto(v_tec, 'equipe_origem'),
    public.jtexto(v_tec, 'federacao'), public.jtexto(v_tec, 'registro_federacao'),
    public.jtexto(v_tec, 'certificacoes'), public.jtexto(v_tec, 'especialidades'),
    public.jtexto(v_tec, 'historico_esportivo'), auth.uid()
  )
  on conflict (professor_id) do update set
    faixa_id = excluded.faixa_id,
    graus = excluded.graus,
    data_ultima_graduacao = excluded.data_ultima_graduacao,
    ano_inicio_jiu_jitsu = excluded.ano_inicio_jiu_jitsu,
    ano_inicio_professor = excluded.ano_inicio_professor,
    mestre_graduacao = excluded.mestre_graduacao,
    equipe_origem = excluded.equipe_origem,
    federacao = excluded.federacao,
    registro_federacao = excluded.registro_federacao,
    certificacoes = excluded.certificacoes,
    especialidades = excluded.especialidades,
    historico_esportivo = excluded.historico_esportivo,
    atualizado_por = excluded.atualizado_por;

  -- Modalidades (várias).
  select coalesce(array_agg(distinct x), '{}') into v_mods
  from jsonb_array_elements_text(coalesce(v_vin -> 'modalidades', '[]'::jsonb)) as x;
  select count(*) into v_validas from public.modalidades
  where academia_id = p_academia_id and ativa and codigo = any (v_mods);
  if v_validas <> coalesce(array_length(v_mods, 1), 0) then
    raise exception 'Modalidade inválida.' using errcode = 'P0001';
  end if;
  delete from public.professores_modalidades where professor_id = v_id;
  insert into public.professores_modalidades (professor_id, modalidade_id, academia_id)
  select v_id, m.id, p_academia_id from public.modalidades m
  where m.academia_id = p_academia_id and m.codigo = any (v_mods);

  -- Disponibilidade semanal (substitui a anterior; sobreposição barrada por gatilho).
  if jsonb_typeof(coalesce(p_dados -> 'disponibilidade', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_dados -> 'disponibilidade', '[]'::jsonb)) > 70 then
    raise exception 'Disponibilidade inválida.' using errcode = 'P0001';
  end if;
  delete from public.professores_disponibilidades where professor_id = v_id;
  for v_item in select * from jsonb_array_elements(coalesce(p_dados -> 'disponibilidade', '[]'::jsonb)) loop
    if (v_item ->> 'fim')::time <= (v_item ->> 'inicio')::time then
      raise exception 'O horário final deve ser depois do inicial.' using errcode = 'P0001';
    end if;
    insert into public.professores_disponibilidades (professor_id, academia_id, dia_semana, hora_inicio, hora_fim)
    values (v_id, p_academia_id, (v_item ->> 'dia')::smallint, (v_item ->> 'inicio')::time, (v_item ->> 'fim')::time);
  end loop;

  return v_id;
end
$$;

create or replace function public.professor_alterar_situacao(
  p_professor_id uuid, p_situacao public.situacao_professor, p_motivo text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_academia uuid;
begin
  select academia_id into v_academia from public.professores where id = p_professor_id;
  if v_academia is null then raise exception 'Professor não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(v_academia, 'professores.ver');
  perform public._professor_mudar_situacao(p_professor_id, p_situacao, left(p_motivo, 500));
end
$$;

-- -----------------------------------------------------------------------------
-- Acesso ao sistema
-- -----------------------------------------------------------------------------

-- Vincula a conta (nova, recém-convidada, ou já existente e confirmada pela
-- equipe) ao professor e liga o perfil de acesso "professor". Chamada pelo
-- servidor depois do convite do Auth, com a sessão de quem convida.
create or replace function public.professor_vincular_conta(
  p_professor_id uuid, p_usuario_id uuid, p_convite_pendente boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
  v_email text;
  v_aluno_conta uuid;
begin
  select * into p from public.professores where id = p_professor_id for update;
  if p.id is null then raise exception 'Professor não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(p.academia_id, 'professores.convidar');
  if p.situacao <> 'ativo' then
    raise exception 'Somente professores ativos podem receber acesso.' using errcode = 'P0001';
  end if;
  if p.email is null then
    raise exception 'Cadastre o e-mail do professor antes de convidar.' using errcode = 'P0001';
  end if;
  select lower(email) into v_email from public.perfis where id = p_usuario_id;
  if v_email is null or v_email <> lower(p.email) then
    -- Proteção contra vinculação indevida: a conta precisa ser a do e-mail cadastrado.
    raise exception 'A conta não corresponde ao e-mail do professor.' using errcode = 'P0001';
  end if;
  if p.usuario_id is not null and p.usuario_id <> p_usuario_id then
    raise exception 'Este professor já tem outra conta vinculada.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.professores where academia_id = p.academia_id and usuario_id = p_usuario_id and id <> p.id) then
    raise exception 'Esta conta já está vinculada a outro professor.' using errcode = 'P0001';
  end if;
  if p.aluno_id is not null then
    select usuario_id into v_aluno_conta from public.alunos where id = p.aluno_id;
    if v_aluno_conta is not null and v_aluno_conta <> p_usuario_id then
      raise exception 'O cadastro de aluno desta pessoa usa outra conta. Revise antes de convidar.' using errcode = 'P0001';
    end if;
  end if;

  update public.professores set
    usuario_id = p_usuario_id,
    acesso_status = case when p_convite_pendente then 'convite_enviado' else 'ativo' end,
    convite_enviado_em = case when p_convite_pendente then now() else convite_enviado_em end,
    acesso_ativado_em = case when p_convite_pendente then acesso_ativado_em else coalesce(acesso_ativado_em, now()) end,
    atualizado_por = auth.uid()
  where id = p.id;
  perform public._professor_perfil_acesso(p_usuario_id, p.academia_id, true);

  perform public._professor_historico(p.id, p.academia_id, 'acesso',
    case when p_convite_pendente then 'Convite de acesso enviado por e-mail.'
         else 'Conta existente vinculada com confirmação; acesso de professor liberado.' end);
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p.academia_id, auth.uid(),
    case when p_convite_pendente then 'professor.convidado' else 'professor.conta_vinculada' end,
    'professores', p.id, '{}'::jsonb);
end
$$;

-- Registra o reenvio do convite (o envio em si é feito pelo servidor).
create or replace function public.professor_registrar_reenvio(p_professor_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
  v_email text;
begin
  select * into p from public.professores where id = p_professor_id for update;
  if p.id is null then raise exception 'Professor não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(p.academia_id, 'professores.convidar');
  if p.acesso_status <> 'convite_enviado' or p.usuario_id is null then
    raise exception 'Não há convite pendente para reenviar.' using errcode = 'P0001';
  end if;
  update public.professores set convite_enviado_em = now() where id = p.id;
  perform public._professor_historico(p.id, p.academia_id, 'acesso', 'Convite reenviado.');
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p.academia_id, auth.uid(), 'professor.convite_reenviado', 'professores', p.id, '{}'::jsonb);
  select email into v_email from public.perfis where id = p.usuario_id;
  return v_email;
end
$$;

-- Suspende ou reativa somente o acesso de professor (perfil "professor").
create or replace function public.professor_definir_acesso(p_professor_id uuid, p_acao text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
begin
  select * into p from public.professores where id = p_professor_id for update;
  if p.id is null then raise exception 'Professor não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(p.academia_id, 'professores.acessos');
  if p.usuario_id is null then
    raise exception 'Este professor não tem conta vinculada.' using errcode = 'P0001';
  end if;
  if p_acao = 'suspender' then
    if p.acesso_status = 'suspenso' then return; end if;
    perform public._professor_perfil_acesso(p.usuario_id, p.academia_id, false);
    update public.professores set acesso_status = 'suspenso', atualizado_por = auth.uid() where id = p.id;
    perform public._professor_historico(p.id, p.academia_id, 'acesso',
      'Acesso de professor suspenso. Outros perfis da conta foram mantidos.');
  elsif p_acao = 'reativar' then
    if p.situacao <> 'ativo' then
      raise exception 'Reative o professor antes de liberar o acesso.' using errcode = 'P0001';
    end if;
    perform public._professor_perfil_acesso(p.usuario_id, p.academia_id, true);
    update public.professores
       set acesso_status = case when acesso_ativado_em is null then 'convite_enviado' else 'ativo' end,
           atualizado_por = auth.uid()
     where id = p.id;
    perform public._professor_historico(p.id, p.academia_id, 'acesso', 'Acesso de professor reativado.');
  else
    raise exception 'Ação inválida.' using errcode = 'P0001';
  end if;
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p.academia_id, auth.uid(), 'professor.acesso_' || p_acao, 'professores', p.id, '{}'::jsonb);
end
$$;

-- Permissões individuais da conta, restritas ao módulo técnico (nunca
-- painel, configurações ou dados sensíveis de alunos). As demais
-- permissões individuais da conta são preservadas.
create or replace function public.professor_definir_permissoes(
  p_professor_id uuid, p_concedidas text[], p_revogadas text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
  v_invalidas int;
begin
  select * into p from public.professores where id = p_professor_id for update;
  if p.id is null then raise exception 'Professor não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(p.academia_id, 'professores.acessos');
  if p.usuario_id is null then
    raise exception 'Este professor não tem conta vinculada.' using errcode = 'P0001';
  end if;
  if p.usuario_id = auth.uid() then
    raise exception 'Você não pode alterar as próprias permissões.' using errcode = 'P0001';
  end if;
  select count(*) into v_invalidas
  from unnest(coalesce(p_concedidas, '{}') || coalesce(p_revogadas, '{}')) c
  where not exists (select 1 from public.permissoes pe where pe.codigo = c and pe.modulo = 'tecnico' and pe.disponivel);
  if v_invalidas > 0 then
    raise exception 'Permissão não disponível para professores.' using errcode = 'P0001';
  end if;

  delete from public.usuarios_permissoes up
  using public.permissoes pe
  where up.permissao_id = pe.id and pe.modulo = 'tecnico'
    and up.usuario_id = p.usuario_id and up.academia_id = p.academia_id;
  insert into public.usuarios_permissoes (usuario_id, academia_id, permissao_id, concedida, criado_por)
  select p.usuario_id, p.academia_id, pe.id, true, auth.uid()
  from public.permissoes pe where pe.codigo = any (coalesce(p_concedidas, '{}'));
  insert into public.usuarios_permissoes (usuario_id, academia_id, permissao_id, concedida, criado_por)
  select p.usuario_id, p.academia_id, pe.id, false, auth.uid()
  from public.permissoes pe where pe.codigo = any (coalesce(p_revogadas, '{}'))
  on conflict (usuario_id, academia_id, permissao_id) do nothing;

  perform public._professor_historico(p.id, p.academia_id, 'permissoes', 'Permissões individuais alteradas.',
    jsonb_build_object('concedidas', to_jsonb(coalesce(p_concedidas, '{}')), 'revogadas', to_jsonb(coalesce(p_revogadas, '{}'))));
  insert into public.logs_auditoria (academia_id, usuario_id, acao, entidade, entidade_id, detalhes)
  values (p.academia_id, auth.uid(), 'professor.permissoes', 'professores', p.id,
    jsonb_build_object('concedidas', to_jsonb(coalesce(p_concedidas, '{}')), 'revogadas', to_jsonb(coalesce(p_revogadas, '{}'))));
end
$$;

-- Resumo do acesso para a aba "Acessos e permissões".
create or replace function public.professor_acesso_resumo(p_professor_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
  v_detalhes boolean;
begin
  select * into p from public.professores where id = p_professor_id;
  if p.id is null then raise exception 'Professor não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(p.academia_id, 'professores.ver');
  v_detalhes := public.tem_permissao(p.academia_id, 'professores.acessos')
    or public.tem_permissao(p.academia_id, 'professores.convidar');
  return jsonb_build_object(
    'acesso_status', p.acesso_status,
    'convite_enviado_em', p.convite_enviado_em,
    'acesso_ativado_em', p.acesso_ativado_em,
    'conta_vinculada', p.usuario_id is not null,
    'email_conta', case when v_detalhes then (select email from public.perfis where id = p.usuario_id) end,
    'ultimo_acesso', case when v_detalhes then (select last_sign_in_at from auth.users where id = p.usuario_id) end,
    'funcoes', case when v_detalhes then coalesce((
      select jsonb_agg(jsonb_build_object('codigo', f.codigo, 'nome', f.nome, 'ativo', uf.ativo) order by f.ordem)
      from public.usuarios_funcoes uf join public.funcoes f on f.id = uf.funcao_id
      where uf.usuario_id = p.usuario_id and uf.academia_id = p.academia_id), '[]'::jsonb) end,
    'permissoes_tecnicas', case when v_detalhes then coalesce((
      select jsonb_agg(jsonb_build_object(
        'codigo', pe.codigo, 'nome', pe.nome, 'descricao', pe.descricao, 'disponivel', pe.disponivel,
        'individual', (select up.concedida from public.usuarios_permissoes up
                       where up.usuario_id = p.usuario_id and up.academia_id = p.academia_id and up.permissao_id = pe.id),
        'pelo_perfil', exists (select 1 from public.usuarios_funcoes uf
                               join public.funcoes_permissoes fp on fp.funcao_id = uf.funcao_id
                               where uf.usuario_id = p.usuario_id and uf.academia_id = p.academia_id and uf.ativo
                                 and fp.permissao_id = pe.id)
      ) order by pe.ordem)
      from public.permissoes pe where pe.modulo = 'tecnico'), '[]'::jsonb) end
  );
end
$$;

-- Área do professor: o próprio cadastro (nunca o de outros professores).
-- No primeiro acesso, registra a conclusão do convite.
create or replace function public.professor_meu_cadastro()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  select pr.* into p from public.professores pr
  where pr.usuario_id = auth.uid()
    and pr.situacao = 'ativo'
    and pr.acesso_status in ('ativo', 'convite_enviado')
    and public.tem_permissao(pr.academia_id, 'portal_professor.acessar')
  order by pr.criado_em
  limit 1;
  if p.id is null then
    return null;
  end if;
  if p.acesso_status = 'convite_enviado' then
    update public.professores set acesso_status = 'ativo', acesso_ativado_em = now() where id = p.id;
    perform public._professor_historico(p.id, p.academia_id, 'acesso', 'Convite concluído: primeiro acesso do professor.');
  end if;
  return (
    select jsonb_build_object(
      'id', p.id,
      'academia', (select nome from public.academias where id = p.academia_id),
      'codigo', p.codigo,
      'nome', p.nome,
      'apelido', p.apelido,
      'email', p.email,
      'whatsapp', p.whatsapp,
      'funcao', (select nome from public.funcoes_tecnicas where id = p.funcao_tecnica_id),
      'data_entrada', p.data_entrada,
      'graus', coalesce(pt.graus, 0),
      'faixa', case when f.id is null then null else jsonb_build_object(
        'nome', f.nome, 'cor_principal', f.cor_principal, 'cor_secundaria', f.cor_secundaria,
        'padrao', f.padrao, 'cor_ponteira', f.cor_ponteira) end,
      'modalidades', coalesce((select jsonb_agg(m.nome order by m.ordem) from public.professores_modalidades pm
        join public.modalidades m on m.id = pm.modalidade_id where pm.professor_id = p.id), '[]'::jsonb),
      'disponibilidade', coalesce((select jsonb_agg(jsonb_build_object(
          'dia', d.dia_semana, 'inicio', to_char(d.hora_inicio, 'HH24:MI'), 'fim', to_char(d.hora_fim, 'HH24:MI'))
          order by d.dia_semana, d.hora_inicio)
        from public.professores_disponibilidades d where d.professor_id = p.id), '[]'::jsonb)
    )
    from (select 1) x
    left join public.professores_perfil_tecnico pt on pt.professor_id = p.id
    left join public.faixas f on f.id = pt.faixa_id
  );
end
$$;

-- -----------------------------------------------------------------------------
-- Documentos e foto
-- -----------------------------------------------------------------------------

create or replace function public.professor_registrar_documento(
  p_professor_id uuid, p_tipo text, p_titulo text, p_storage_path text, p_mime_type text, p_tamanho integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
  v_id uuid;
begin
  select * into p from public.professores where id = p_professor_id;
  if p.id is null then raise exception 'Professor não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(p.academia_id, 'professores.documentos');
  if p_storage_path not like p.academia_id::text || '/' || p.id::text || '/%' or p_storage_path like '%/foto-%' then
    raise exception 'Caminho de arquivo inválido.' using errcode = 'P0001';
  end if;
  insert into public.professores_documentos (professor_id, academia_id, tipo, titulo, storage_path, mime_type, tamanho_bytes, criado_por)
  values (p.id, p.academia_id, coalesce(nullif(p_tipo, ''), 'outro'), btrim(p_titulo), p_storage_path, p_mime_type, p_tamanho, auth.uid())
  returning id into v_id;
  perform public._professor_historico(p.id, p.academia_id, 'documento_anexado', 'Arquivo anexado: ' || btrim(p_titulo) || '.');
  return v_id;
end
$$;

create or replace function public.professor_remover_documento(p_documento_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.professores_documentos%rowtype;
begin
  select * into d from public.professores_documentos where id = p_documento_id and removido_em is null for update;
  if d.id is null then raise exception 'Arquivo não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(d.academia_id, 'professores.documentos');
  update public.professores_documentos set removido_em = now(), removido_por = auth.uid() where id = d.id;
  perform public._professor_historico(d.professor_id, d.academia_id, 'documento_removido', 'Arquivo removido: ' || d.titulo || '.');
  return d.storage_path;
end
$$;

create or replace function public.professor_definir_foto(p_professor_id uuid, p_storage_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.professores%rowtype;
begin
  select * into p from public.professores where id = p_professor_id for update;
  if p.id is null then raise exception 'Professor não encontrado.' using errcode = 'P0001'; end if;
  perform public._exigir(p.academia_id, 'professores.editar');
  if p_storage_path is not null and p_storage_path not like p.academia_id::text || '/' || p.id::text || '/foto-%' then
    raise exception 'Caminho de arquivo inválido.' using errcode = 'P0001';
  end if;
  update public.professores set foto_path = p_storage_path, atualizado_por = auth.uid() where id = p.id;
  perform public._professor_historico(p.id, p.academia_id, 'foto',
    case when p_storage_path is null then 'Foto removida.' else 'Foto atualizada.' end);
  return p.foto_path;
end
$$;

-- -----------------------------------------------------------------------------
-- Indicadores (security invoker: respeitam o RLS de quem consulta)
-- -----------------------------------------------------------------------------

create or replace function public.professores_indicadores(p_academia_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*) filter (where situacao <> 'arquivado'),
    'ativos', count(*) filter (where situacao = 'ativo'),
    'inativos', count(*) filter (where situacao = 'inativo'),
    'arquivados', count(*) filter (where situacao = 'arquivado'),
    'com_acesso', count(*) filter (where situacao <> 'arquivado' and acesso_status = 'ativo')
  )
  from public.professores
  where academia_id = p_academia_id
$$;

-- Nomes de quem fez cada registro do histórico: agora também para professores.
create or replace function public.nomes_usuarios(p_academia_id uuid, p_ids uuid[])
returns table (id uuid, nome text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, coalesce(nullif(p.nome, ''), 'Usuário')
  from public.perfis p
  where p.id = any (p_ids)
    and (public.tem_permissao(p_academia_id, 'alunos.ver') or public.tem_permissao(p_academia_id, 'professores.ver'))
    and exists (select 1 from public.usuarios_funcoes uf where uf.usuario_id = p.id and uf.academia_id = p_academia_id)
$$;

-- -----------------------------------------------------------------------------
-- Permissões de execução
-- -----------------------------------------------------------------------------

revoke execute on function
  public._professor_historico(uuid, uuid, text, text, jsonb),
  public._professor_perfil_acesso(uuid, uuid, boolean),
  public._professor_mudar_situacao(uuid, public.situacao_professor, text),
  public.validar_professor(),
  public.validar_perfil_tecnico(),
  public.validar_disponibilidade(),
  public.professor_salvar(uuid, uuid, jsonb),
  public.professor_alterar_situacao(uuid, public.situacao_professor, text),
  public.professor_vincular_conta(uuid, uuid, boolean),
  public.professor_registrar_reenvio(uuid),
  public.professor_definir_acesso(uuid, text),
  public.professor_definir_permissoes(uuid, text[], text[]),
  public.professor_acesso_resumo(uuid),
  public.professor_meu_cadastro(),
  public.professor_registrar_documento(uuid, text, text, text, text, integer),
  public.professor_remover_documento(uuid),
  public.professor_definir_foto(uuid, text),
  public.professores_indicadores(uuid),
  public.nomes_usuarios(uuid, uuid[])
from public, anon, authenticated;

grant execute on function
  public.professor_salvar(uuid, uuid, jsonb),
  public.professor_alterar_situacao(uuid, public.situacao_professor, text),
  public.professor_vincular_conta(uuid, uuid, boolean),
  public.professor_registrar_reenvio(uuid),
  public.professor_definir_acesso(uuid, text),
  public.professor_definir_permissoes(uuid, text[], text[]),
  public.professor_acesso_resumo(uuid),
  public.professor_meu_cadastro(),
  public.professor_registrar_documento(uuid, text, text, text, text, integer),
  public.professor_remover_documento(uuid),
  public.professor_definir_foto(uuid, text),
  public.professores_indicadores(uuid),
  public.nomes_usuarios(uuid, uuid[])
to authenticated;
