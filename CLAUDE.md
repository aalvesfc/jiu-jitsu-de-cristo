@AGENTS.md

# CJJ | Jiu-Jitsu de Cristo — regras do projeto

## Ambiente
- Next.js 16 com **webpack** (`npm run dev`, porta 3600). `proxy.ts` substitui o middleware. Rode `npx next typegen` antes do `tsc` (tipos `PageProps`/`LayoutProps`).
- Supabase local: `npm run db:start` (API 57321, banco 57322, Studio 57323, Mailpit 57324). Não há `psql`: aplique migrations com `npx supabase migration up`.
- E2E: `npm run test:e2e` sobe servidor próprio na porta **3610** (pasta `.next-e2e`, Supabase local); o dev server da 3600 pode ficar no ar.
- Tipos do banco: `database.types.ts` é gerado (`npm run db:tipos:local` ou `db:tipos`), nunca editado; o código importa `Database` de `src/lib/supabase/tipos.ts`, que lista os parâmetros que aceitam `null`. Sem `any` nem supressões de tipo.
- Banco principal: Supabase Cloud, projeto oficial `akrfgfmnkofidruhssok` (CJJ, us-west-2), vinculado em 15/12/2026; o `.env.local` aponta para ele. Não criar outro projeto. Migration nova, `db push` ou qualquer escrita na nuvem só com aval explícito do responsável. O banco oficial não guarda dados fictícios: testes rodam no Supabase local (`.env.teste.local`).

- Produção: Vercel, projeto `jiu-jitsu-de-cristo` (https://jiu-jitsu-de-cristo.vercel.app, região `pdx1`), deploy pela CLI. Envio de arquivo do navegador passa por `prepararArquivoEnvio` (limite de 4,5 MB por requisição na Vercel). PWA sem service worker.

## Versões e tags
- Toda versão que vai para a `main` no GitHub (https://github.com/aalvesfc/jiu-jitsu-de-cristo) leva **tag anotada `vX.Y.Z`** no commit, com mensagem resumindo o que entrou, e o `version` do `package.json` igual à tag. Recurso novo sobe o número do meio; correção sobe o último; mudança grande de fase pode subir o primeiro. Sequência: `git tag --sort=-creatordate`.
- O deploy na Vercel sai sempre de um commit com tag (a versão no ar tem que existir no GitHub). Antes de subir, conferir `npx supabase migration list --remote=akrfgfmnkofidruhssok`: migration pendente na nuvem precisa ser aplicada (com aval) antes do código que depende dela.
- Fluxo: branch por tarefa → pull request → `main` → tag → push da tag → deploy.

## Regras inegociáveis
- Todo criar, editar e configurar acontece em **modal**.
- Escrita em dados de alunos passa **somente** por funções `security definer` do banco que validam permissão (`_exigir`). Não crie políticas de INSERT/UPDATE/DELETE diretas em tabelas de alunos. Desde a migration 0014 isso vale para **todas** as tabelas de `public` (configurações, faixas, documentos, perfis, acessos): nenhuma gravação direta do papel `authenticated`. Concessão de acesso nunca permite elevar privilégio (quem não é Administrador não concede Administrador nem o que não tem; `financeiro.*` só pela função Administrador).
- Permissão é conferida no servidor (`exigirPermissao`) **e** no banco. Esconder botão não é segurança.
- A chave secreta (`SUPABASE_SECRET_KEY`) só é usada em `src/lib/supabase/admin.ts`, e apenas no servidor.
- Nunca registrar CPF, dados de saúde, senhas, tokens ou documentos em logs, auditoria ou mensagens de erro.
- Nada de dados sensíveis em `localStorage`.
- Professores (Fase 02): escrita só pelas funções `professor_*` do banco. Função técnica (Professor-chefe, Instrutor...) **não** é perfil de acesso: o convite liga apenas o perfil `professor` (área `/professor`), nunca acesso administrativo. Inativar/arquivar suspende só esse perfil e preserva os outros papéis da conta. Vínculo professor ↔ aluno só por escolha explícita (`aluno_id`), nunca por semelhança de nome. Professor não é apagado (arquivar).
- Financeiro (Fase 03): escrita só pelas funções `financeiro_*`; só o Administrador tem `financeiro.*`. O saldo é sempre calculado (entradas confirmadas − saídas confirmadas): nunca criar tabela/campo de saldo nem lançamento automático (os R$ 800,00 já no banco entram como entradas retroativas registradas pelo administrador). Dinheiro em centavos inteiros na interface e `numeric(14,2)` no banco, nunca float. Nada é excluído: cancelar com motivo. Prestação de contas sem CPF, dados bancários, Pix, telefones, comprovantes ou observações internas. Mensalidades, cobranças e contas a pagar/receber estão fora do escopo.
- Importação financeira (Fase 03.1): leitura por IA só no servidor (`GEMINI_API_KEY`, projeto com faturamento ativo); a resposta da IA sempre passa por `sanitizarLeitura` e as regras (titular, duplicidade, pendência) ficam em `financeiro_importacao_processar`. Sem etapa de aprovação; nunca cadastrar sem valor/data/titular identificados. Arquivos enviados um por requisição (limite de 11 MB).
- Não apagar alunos: o fluxo é arquivar e, quando a lei exigir, anonimizar (`aluno_anonimizar`).
- Textos jurídicos: não inventar conteúdo definitivo. Versões aprovadas são imutáveis.
- Mensagem de sucesso do cadastro: manter o texto oficial (ver `src/app/(publico)/cadastro/sucesso/page.tsx`).
- Visual: paleta principal — preto absoluto `#050505` (fundo escuro e texto no claro), dourado metálico `#D4A037` (destaque e item ativo), branco perolado `#F2EDE5` (fundo claro e texto no escuro), vermelho intenso `#B91C1C` (perigo). Complementares: preto grafite `#141414` (menu e cartões no escuro), cinza carvão `#262626` (campos e bordas no escuro), dourado claro `#F5D078` (foco e realces), dourado bronze `#996515` (primária no tema claro, por contraste), cinza prata `#A6A6A6` (textos secundários). Botões, campos e abas em pílula, ícones em círculo, fonte Outfit; navegação inferior no celular e tablet. Cores só por tokens de `src/app/globals.css`. Sem emojis, sem gradientes decorativos, logo oficial em `public/brand/LOGO.webp` (não redesenhar).
- Toda tela é conferida em notebook, tablet (800×1334) e celular, nos temas claro e escuro.

## Antes de entregar
`npm run lint && npm run typecheck && npm test && npm run test:integracao && npm run test:e2e && npm run build`
