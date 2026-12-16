-- Nova mensagem de boas-vindas do cadastro público (pedido do responsável em 2026-12-15).
-- Troca o padrão e atualiza apenas as academias que ainda usam o texto antigo,
-- preservando qualquer mensagem já personalizada no painel.

alter table public.configuracoes_academia
  alter column mensagem_boas_vindas set default
    'Seja bem-vindo ao Jiu-Jitsu de Cristo. Preencha seus dados para fazer parte da nossa equipe.';

update public.configuracoes_academia
   set mensagem_boas_vindas =
     'Seja bem-vindo ao Jiu-Jitsu de Cristo. Preencha seus dados para fazer parte da nossa equipe.'
 where mensagem_boas_vindas =
     'Seja bem-vindo ao CJJ — Jiu-Jitsu de Cristo. Preencha seus dados para fazer parte da nossa equipe.';
