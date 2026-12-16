-- Configurações da academia: a equipe só altera as colunas editáveis pela tela
-- (nunca academia_id, que mudaria o dono da linha).
revoke update on public.configuracoes_academia from authenticated;
grant update (
  telefone, email, cep, logradouro, numero, complemento, bairro, cidade, estado,
  inscricoes_abertas, mensagem_boas_vindas, mensagem_confirmacao, campos_opcionais, atualizado_por
) on public.configuracoes_academia to authenticated;

alter table public.configuracoes_academia
  add constraint configuracoes_mensagens_tamanho check (
    char_length(mensagem_boas_vindas) <= 600 and char_length(mensagem_confirmacao) between 10 and 600
  );

-- Faixas: o limite de graus de uma faixa não pode ficar abaixo dos graus já
-- registrados para alunos nessa faixa.
create or replace function public.validar_max_graus_faixa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_maior int;
begin
  if new.max_graus < old.max_graus then
    select max(greatest(
      case when pe.faixa_declarada_id = new.id then coalesce(pe.graus_declarados, 0) else 0 end,
      case when pe.faixa_validada_id = new.id then coalesce(pe.graus_validados, 0) else 0 end))
    into v_maior
    from public.alunos_perfil_esportivo pe
    where pe.faixa_declarada_id = new.id or pe.faixa_validada_id = new.id;
    if coalesce(v_maior, 0) > new.max_graus then
      raise exception 'Há alunos com % grau(s) nesta faixa. O limite não pode ficar abaixo disso.', v_maior
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$$;

create trigger faixas_validar_max_graus before update of max_graus on public.faixas
  for each row execute function public.validar_max_graus_faixa();
