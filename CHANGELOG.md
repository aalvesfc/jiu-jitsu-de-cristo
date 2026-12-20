# Changelog

O que mudou em cada versão. Cada versão tem uma tag anotada `vX.Y.Z` no GitHub, igual ao `version` do `package.json`.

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
