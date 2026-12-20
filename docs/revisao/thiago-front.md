# Revisão Front-end (Thiago Front) — CJJ v1.1.0

> 2026-12-20 · só levantamento, nenhum arquivo do projeto foi alterado. `npm run lint` e `npx tsc --noEmit` passaram sem erros [Fato]. Não rodei build, testes nem servidor (regra da missão). Peso real do pacote (bundle) não foi medido: as notas de desempenho são pelo código.

## 1. Resumo
- Base sólida: 46 arquivos "use client" em ~16 páginas, Server Components por padrão, RHF+Zod, máscaras de CPF/telefone/CEP/data, `loading.tsx` em quase toda rota, tema claro/escuro por variáveis.
- Falhas de rede de segurança: não existe nenhum `error.tsx`, `global-error.tsx` nem `not-found.tsx`. Um erro inesperado mostra a tela padrão do Next.
- Alguns arquivos grandes (modal-professor 922 linhas, configuracoes/componentes 819, campos-cadastro 781, alunos/[id]/page 751) e movimento sem respeitar `prefers-reduced-motion`.
- Gráficos (recharts) entram direto no bundle do painel; exportação (exceljs/jspdf) fica só no servidor, o que é correto.
- **Nota 7,5/10**: código limpo e tipado, estados de carregamento e acessibilidade básica bem cuidados; perde pontos por erro/404 ausentes, arquivos gigantes e detalhes de desempenho/acessibilidade.

## 2. O que está bom
- Lint e tsc limpos; sem `dangerouslySetInnerHTML`/`innerHTML` em `src` [Fato: grep].
- `loading.tsx` em 12 rotas (raiz, auth, publico, admin e subrotas) com esqueleto.
- Formulário público: honeypot, estado "enviando", máscaras com `inputMode="numeric"`, busca de CEP, `autoComplete` em 22 pontos.
- ~254 usos de `aria-*`, `aria-sort` na tabela, `role="alert"/aria-live` em 21 pontos.
- Tema: tokens em `globals.css` (`--background`, `--primary`; `.dark`), `themeColor` claro/escuro, `viewportFit: cover`.
- PWA: `manifest.ts` completo (ícones 192/512/maskable, standalone) e decisão consciente de não ter service worker (dados pessoais).
- SEO: `robots noindex` global (correto, sistema privado), metadata por página, openGraph no cadastro público.
- Exportação XLSX/PDF roda no servidor (`api/financeiro/prestacao`, `modules/alunos/exportacao.ts`): não pesa no navegador.

## 3. Achados

| ID | Sev. | Título | Evidência | Impacto | Sugestão | Esf. | Quem |
|---|---|---|---|---|---|---|---|
| FRONT-01 | alto | Sem `error.tsx`, `global-error.tsx` e `not-found.tsx` | `find src -name error.tsx` retorna vazio; só `loading.tsx` existe | Falha em qualquer página mostra tela genérica do Next, sem "tentar de novo" nem volta ao painel; URL inválida (ex.: /admin/alunos/uuid-errado) cai no 404 padrão sem marca | Criar `src/app/error.tsx` (botão "Tentar de novo" via `reset`), `global-error.tsx`, `not-found.tsx` com a marca, e `error.tsx` em `admin/` e `professor/` mantendo o menu | P | Thiago Front |
| FRONT-02 | médio | Nenhum respeito a `prefers-reduced-motion` | grep em `src` = 0 ocorrências; 38 arquivos com `animate-`/`transition`; `tw-animate-css` em `globals.css:2` | Quem desativa animações no aparelho continua vendo movimento (WCAG 2.2 AA, critério 2.3.3 é AAA, mas é exigência da nossa régua) | Regra global em `globals.css` `@media (prefers-reduced-motion: reduce)` zerando animações/transições; ou `motion-reduce:` nos modais | P | Thiago Front |
| FRONT-03 | médio | Gráficos recharts no pacote do painel sem carregamento sob demanda | `admin/page.tsx:14-17` importa `grafico-mensal`, `grafico-financeiro`, `abas-distribuicao` direto; recharts importado em `grafico-*.tsx` (cliente); nenhum `next/dynamic` no projeto | recharts é pesado (dezenas de KB); entra no JS da página inicial do admin, piora LCP/INP no celular | Carregar os gráficos com `next/dynamic` (ou Suspense) abaixo da dobra, com esqueleto de mesma altura (evita CLS). Medir antes/depois com `npx next experimental-analyze` ou build | M | Thiago Front |
| FRONT-04 | médio | Arquivos gigantes misturando responsabilidades | `modal-professor.tsx` 922 linhas; `configuracoes/componentes.tsx` 819; `campos-cadastro.tsx` 781; `admin/alunos/[id]/page.tsx` 751; `professores/[id]/page.tsx` 549; `perfil/ilhas.tsx` 673; `admin/page.tsx` 394 | Difícil revisar, testar e reaproveitar; risco de regressão a cada ajuste | Quebrar por seção (um arquivo por bloco/ilha de perfil), extrair buscas de dados para funções com `React.cache`. Fazer só quando for tocar na tela, com os testes E2E do Almeida QA de rede | G | Thiago Front (com Daniel Tech Lead) |
| FRONT-05 | médio | Duplicação entre telas de aluno e professor | pares paralelos: `alunos/componentes/perfil/ilhas.tsx` vs `professores/componentes/perfil/ilhas.tsx`; `modal-aluno.tsx` vs `modal-professor.tsx`; `acoes-aluno.tsx` vs `acoes-professor.tsx`; `[id]/page.tsx` dos dois | Correção feita em um lado e esquecida no outro ("um sistema, um jeito") | Levantar o que é igual (cabeçalho de perfil, ilha de documentos, ações de status, foto) e extrair componentes compostos em `src/components/` | G | Thiago Front |
| FRONT-06 | médio | `<img>` cru em 4 lugares, sem `next/image` nem aviso de lint | `ui/avatar.tsx:30`, `acoes-cabecalho.tsx:161`, `modal-detalhes.tsx:376`, `modal-professor.tsx:455`; sem `images` no `next.config` | Foto de aluno sem tamanho definido nem lazy: pode pular layout (CLS) e baixar imagem grande em listas | Para URLs assinadas do Supabase, manter `<img>` mas com `width/height`, `loading="lazy"`, `decoding="async"`; QR e prévia local (blob) podem seguir como estão. Registrar a decisão num comentário | P | Thiago Front |
| FRONT-07 | médio | Erros engolidos em silêncio em alguns `catch` | `acoes-cabecalho.tsx:121` (`catch(() => setQr(null))`), `:130`; `ilhas.tsx:254` (clipboard `.catch(() => null)` e ainda mostra sucesso?); `acoes-cabecalho-financeiro.tsx:127`; `modal-importacao.tsx:99` | Usuário clica e nada acontece, ou vê "copiado" sem ter copiado | Revisar cada um: mostrar aviso curto ("Não foi possível gerar o QR. Tente de novo") e só confirmar depois do sucesso real | P | Thiago Front |
| FRONT-08 | baixo | Cores soltas fora dos tokens | 6 ocorrências de `#hex` ou `text/bg-(red\|green\|blue\|amber…)-NNN` em `src/**/*.tsx` (grep) | Tema escuro/claro e marca podem divergir nesses pontos | Trocar por tokens (`--destructive`, `--success` etc.), criando token novo se faltar (pedido à Fernanda Brand) | P | Thiago Front |
| FRONT-09 | baixo | `themeColor` do manifest só escuro | `manifest.ts:18-19` `#050505`, enquanto o layout tem claro `#f2ede5` | Barra do app instalado fica escura mesmo com tema claro; pequena incoerência | Aceitar como identidade do app, ou alinhar. Decisão visual | P | Sofia UX / Thiago Front |
| FRONT-10 | baixo | `loading.tsx` ausente em `cadastro/autorizacao/[token]`, `sucesso` e `login` próprios | só existe `(auth)/loading.tsx` e `(publico)/loading.tsx` genéricos | Tela herda esqueleto genérico; aceitável | Só criar se medir lentidão na autorização do responsável | P | Thiago Front |
| FRONT-11 | baixo | Estado "busca sem resultado" e "vazio com ação" não verificados em todas as tabelas | não li cada tabela; `tabela-alunos.tsx` e `tabela-financeiro.tsx` são os candidatos | Possível tela vazia sem caminho de ação | Almeida QA conferir nos prints 390/1280 px; corrigir o que faltar | P | Almeida QA → Thiago Front |
| FRONT-12 | baixo | Fontes: Outfit e Geist Mono carregadas no layout raiz | `layout.tsx:7-8` | Geist Mono pode estar sem uso na maior parte das telas; 1 fonte extra por visita | Conferir se `font-mono` é usado; se pouco, remover ou carregar só onde precisa. Já usa `next/font` (sem requisição externa) | P | Thiago Front |
| FRONT-13 | baixo | Sem verificação automática de acessibilidade | não há axe/Playwright a11y no repositório (não rodei; só conferi dependências do código lido) | Contraste dourado `#996515` sobre `#f2ede5`/branco no tema claro não foi medido | Rodar axe no E2E; checar contraste do texto dourado pequeno | M | Almeida QA |

## 4. Top 5 em ordem de ataque
1. **FRONT-01** — criar `error.tsx`, `global-error.tsx` e `not-found.tsx` (rápido, protege contra tela quebrada em produção).
2. **FRONT-07** — corrigir os `catch` mudos (clipboard, QR, importação) para o usuário saber o que houve.
3. **FRONT-03** — `next/dynamic` nos gráficos do painel, medindo o bundle antes e depois.
4. **FRONT-02** — `prefers-reduced-motion` global (uma regra de CSS).
5. **FRONT-05 + FRONT-04** — unificar componentes de aluno/professor e quebrar os arquivos gigantes, tela por tela, sempre amparado pelos testes E2E.
