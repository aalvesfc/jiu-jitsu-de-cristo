# Changelog

O que mudou em cada versão. Cada versão tem uma tag anotada `vX.Y.Z` no GitHub, igual ao `version` do `package.json`.

## v1.2.0 (em preparação: a data entra com a tag)

Contas do CJJ na importação financeira. Plano em `docs/planos/contas-do-cjj.md`.

- **Correção:** um Pix do titular para a conta do CJJ, que tem o mesmo nome nos dois lados (por exemplo, um aporte), era ignorado em silêncio como "transferência entre contas próprias". Agora ele vira entrada quando a conta prova que é do CJJ. Sem essa prova, vira pendência: nunca mais é ignorado sem aviso.
- **Contas do CJJ:** cadastro de banco, agência e conta na configuração da importação. A tela mostra só os últimos dígitos. Dá para desativar uma conta, mas não apagar. O limite é de 10 contas.
- A IA passa a ler banco, agência e conta de quem pagou e de quem recebeu, além da conta do próprio extrato. A conta é o critério principal, e o nome do titular fica como reserva. A comparação tolera o dígito verificador e exige que o banco confira, porque quase todo banco digital usa a agência 0001. Contas mascaradas ou duvidosas viram pendência.
- Transferências entre duas contas confirmadas do CJJ aparecem no resumo e no histórico ("o saldo não muda") em vez de "ignoradas".
- **Liberar para novo envio:** no histórico, um documento que não gerou lançamento nem pendência (por exemplo, só linhas ignoradas) pode ser liberado para ser enviado de novo.
- **Privacidade:** as contas de quem paga não são guardadas nos lançamentos e ficam mascaradas (`****1234`) nas pendências. A auditoria guarda só o banco e os 4 últimos dígitos.
- Migration `20261220000016_financeiro_contas.sql`, com o plano de volta no cabeçalho.
- Testes: 91 unitários, 109 de integração e 37 de ponta a ponta (E2E).

## v1.1.2 (2026-12-21)

- Backup diário passa a rodar à 01:00 de Brasília (antes 03:00), de madrugada, sem ninguém usando o sistema.

## v1.1.1 (2026-12-21)

Segurança da conta e backup (Onda 0 da revisão geral).

- Correção de segurança: a tela "Nova senha" (`/redefinir-senha`) só abre para quem chegou pelo link do e-mail (recuperação ou convite), aberto há no máximo 15 minutos. Antes, qualquer sessão aberta trocava a senha sem e-mail e podia tomar a conta. A regra usa o `amr` do token assinado pelo Supabase. Quem entrou com senha vai para o Perfil, onde a troca pede a senha atual. Testes: unidade (`sessao-do-link`) e ponta a ponta.
- Backup diário cifrado (AES-256) do banco (inclusive `auth`) e de todos os arquivos do Storage, como artefato privado do GitHub por 30 dias. Ver `docs/BACKUP.md`.
- Revisão geral da v1.1.0 pelos 7 agentes da ATOS, em `docs/revisao/` (levantamento em `LEVANTAMENTO.md`).

## v1.1.0 (2026-12-20)

Painel do administrador (Dashboard) reorganizado.

- Gráfico financeiro mensal: entradas, saídas e saldo acumulado dos últimos 12 meses, calculado em centavos inteiros (`financeiro-mensal.ts`, com teste de unidade).
- Distribuições dos alunos em abas, em vez de vários blocos empilhados.
- Clicar na logo recolhe e expande o menu lateral (o Dashboard continua no primeiro item do menu).
- Modo compacto para notebook com janela baixa (1366×768 com a barra do navegador): o painel cabe na altura sem rolar.
- Correção: a tabela acessível do gráfico de cadastros fazia a página rolar para o lado.

## v1.0.0 (2026-12-16)

Primeira versão publicada.

- Cadastro de alunos (Fase 01), professores (Fase 02), financeiro com prestação de contas (Fase 03) e importação de extratos e comprovantes por IA (Fase 03.1).
- Publicada na Vercel como PWA, com o banco oficial e as 15 migrations.
