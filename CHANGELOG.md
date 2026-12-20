# Changelog

O que mudou em cada versão. Cada versão tem uma tag anotada `vX.Y.Z` no GitHub, igual ao `version` do `package.json`.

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
