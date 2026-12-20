# CJJ | Jiu-Jitsu de Cristo — Sistema de cadastro e gestão de alunos, professores e financeiro

Fase 01: cadastro público de alunos, painel administrativo e gestão de alunos. Fase 02: professores. Fase 03: controle financeiro simples (entradas, saídas, comprovantes e prestação de contas). Fase 03.1: importação automática de extratos e comprovantes lidos por IA (Gemini), sem etapa de aprovação.

- **Stack:** Next.js 16 (App Router, webpack) · React 19 · TypeScript strict · Tailwind CSS v4 · componentes no padrão shadcn/ui (Radix) · React Hook Form + Zod · Supabase (Postgres, Auth, Storage, RLS).
- **Idioma:** pt-BR. **Temas:** claro e escuro. **Porta local:** 3600.

## Rodar localmente

Pré-requisitos: Node 22+, Docker Desktop em execução.

```bash
npm install
npm run db:start            # sobe o Supabase local (portas 57321–57324) e aplica as migrations
cp .env.example .env.local  # preencha com os valores exibidos pelo db:start (ver abaixo)
npm run admin:criar -- --email voce@exemplo.com --nome "Seu Nome"   # primeiro administrador
npm run dev                 # http://localhost:3600
```

Valores do `.env.local` para o ambiente local:

| Variável | Valor local |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `http://127.0.0.1:57321` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` exibida pelo `npx supabase status` |
| `SUPABASE_SECRET_KEY` | `SECRET_KEY` exibida pelo `npx supabase status` |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3600` |
| `HASH_SALT` | texto aleatório com 16+ caracteres |
| `GEMINI_API_KEY` | chave da Gemini API para a importação financeira (**projeto com faturamento ativo**); vazia = importação desligada |
| `GEMINI_MODELO` | opcional; padrão `gemini-3.5-flash` (o mais rápido nas medições de 15/12/2026) |
| `GEMINI_MODELO_RESERVA` | opcional; padrão `gemini-3-flash-preview` — alternado com o principal nas novas tentativas quando ele está sobrecarregado (precisa ser outro modelo) |
| `FINANCEIRO_IA_SIMULADA` | `true` só nos testes locais (lê uma marcação no arquivo; ignorado em produção) |
| `CJJ_PERMITIR_DOCUMENTOS_PROVISORIOS` | `true` (só funciona fora de produção) |

> No Windows o `next dev` usa `--webpack` (o SWC nativo é bloqueado); os scripts já fazem isso.

Endereços locais úteis: Studio do Supabase `http://127.0.0.1:57323`, caixa de e-mails de teste (Mailpit) `http://127.0.0.1:57324`.

## Trabalhar em equipe

Repositório privado: https://github.com/aalvesfc/jiu-jitsu-de-cristo. Cada pessoa desenvolve **no próprio Supabase local** e nunca precisa das chaves da nuvem.

**Primeira vez na sua máquina**

1. Instale Node 22+, Git e Docker Desktop (deixe o Docker aberto).
2. `git clone https://github.com/aalvesfc/jiu-jitsu-de-cristo.git` e, dentro da pasta, `npm install`.
3. `npm run db:start` — sobe o banco local com todas as migrations. No fim aparecem as chaves locais (ou rode `npx supabase status`).
4. Crie **dois** arquivos a partir do `.env.example`, ambos com os valores locais da tabela acima:
   - `.env.local` — usado pelo `npm run dev`;
   - `.env.teste.local` — usado pelos testes de integração e E2E. Nele use `FINANCEIRO_IA_SIMULADA=true` e `CJJ_PERMITIR_DOCUMENTOS_PROVISORIOS=true`.
   Esses arquivos nunca vão para o Git (o `.gitignore` já barra `.env*`).
5. `npm run admin:criar -- --email voce@exemplo.com --nome "Seu Nome"` e `npm run dev` → http://localhost:3600.

**No dia a dia**

- Antes de começar: `git checkout main && git pull`.
- Uma branch por tarefa: `git checkout -b feat/nome-da-tarefa`. Commit e `git push -u origin feat/nome-da-tarefa`, depois abra um *pull request* no GitHub. Nada vai direto para a `main`.
- Antes do pull request, rode `npm run lint && npm run typecheck && npm test && npm run test:integracao && npm run test:e2e && npm run build`.
- Mudança no banco = migration nova em `supabase/migrations` (nunca editar uma já aplicada), testada com `npx supabase migration up` no local.
- **Versões:** cada versão que entra na `main` recebe uma tag anotada `vX.Y.Z` (igual ao `version` do `package.json`), por exemplo `git tag -a v1.1.0 -m "v1.1.0 — o que entrou"` e `git push origin v1.1.0`. A versão publicada na Vercel é sempre uma versão com tag.
- Leia o `CLAUDE.md`: são as regras do projeto (modais, permissões no servidor e no banco, LGPD, paleta).

**Só o responsável pelo projeto** aplica migration no banco oficial, publica na Vercel e guarda as chaves da nuvem (`SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`). O banco oficial tem dados reais de alunos (CPF, saúde): não copie dados dele para o ambiente local.

## Rotas

| Rota | Acesso |
|---|---|
| `/` | público — apresentação e acesso ao cadastro |
| `/cadastro` | público — formulário em 7 etapas (mais revisão) |
| `/cadastro/sucesso` | público — confirmação |
| `/cadastro/autorizacao/[token]` | público — confirmação do responsável legal (link de uso único) |
| `/login`, `/redefinir-senha` | equipe |
| `/admin` | painel (dashboard) |
| `/admin/alunos`, `/admin/alunos/[id]` | listagem e perfil do aluno |
| `/admin/professores`, `/admin/professores/[id]` | listagem e perfil do professor (Fase 02) |
| `/professor` | área do professor (conta convidada; só o próprio cadastro) |
| `/api/professores/exportar` | exportação da equipe técnica (exige login e `professores.exportar`) |
| `/admin/financeiro` | financeiro: saldo, entradas, saídas, comprovantes e prestação de contas (Fase 03; só administrador) |
| `/api/financeiro/prestacao` | PDF da prestação de contas (exige login e `financeiro.relatorio`) |
| `/admin/configuracoes` | academia, formulário público, documentos legais, faixas, usuários e acessos |
| `/admin/perfil` | dados pessoais, tema e senha |
| `/api/alunos/exportar` | exportação xlsx/csv/pdf (exige login e permissão) |

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento (porta 3600) |
| `npm run build` / `npm start` | build e servidor de produção |
| `npm run lint` | ESLint |
| `npm run typecheck` | gera os tipos de rota e roda o `tsc` |
| `npm test` | testes de unidade (Vitest) |
| `npm run test:integracao` | testes contra o Supabase **local** (RLS, funções, isolamento) |
| `npm run test:e2e` | Playwright: fluxo completo em notebook, tablet e celular, num servidor próprio na **porta 3610** (pasta `.next-e2e`): não conflita com o `npm run dev` da 3600 |
| `npm run db:start` / `npm run db:reset` | sobe / recria o banco local |
| `npm run admin:criar` | cria ou promove um administrador (ver docs/PERMISSIONS.md) |
| `npm run db:tipos:local` / `npm run db:tipos` | regenera `src/lib/supabase/database.types.ts` a partir do banco local / da nuvem (ver docs/DATABASE.md) |

Os testes de integração e E2E leem `.env.teste.local` (Supabase local) e se recusam a rodar contra uma URL que não seja local. O `.env.local` aponta para o Supabase Cloud oficial; para desenvolver só no local, use os valores do `.env.teste.local`.

## Documentação

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — organização do código e fluxos
- [docs/DATABASE.md](docs/DATABASE.md) — tabelas, funções, migrations e storage
- [docs/PERMISSIONS.md](docs/PERMISSIONS.md) — funções, permissões, segurança e LGPD
- [docs/ROADMAP.md](docs/ROADMAP.md) — fases seguintes
- [docs/NEXT_STEPS.md](docs/NEXT_STEPS.md) — o que falta para publicar em produção
- [docs/BACKUP.md](docs/BACKUP.md) — backup diário cifrado e como restaurar

## Publicação

No ar em https://jiu-jitsu-de-cristo.vercel.app (Vercel, deploy com `vercel deploy --prod`). Detalhes e pendências em [docs/NEXT_STEPS.md](docs/NEXT_STEPS.md).

## Antes de publicar

Leia [docs/NEXT_STEPS.md](docs/NEXT_STEPS.md). Resumo: os textos jurídicos atuais são **provisórios** e o formulário público **não abre em produção** até que todos os documentos obrigatórios tenham versão aprovada.
