# CJJ | Jiu-Jitsu de Cristo: diagnóstico técnico geral

> Atualizado em 2026-12-20 · Daniel Tech Lead · Status: **proposta** (só levantamento; nada foi alterado no projeto)
> Base: ramo `docs/revisao-geral` (mesmo código da tag `v1.1.0`, commit `1d6617e`). Lidos: `CLAUDE.md`, `AGENTS.md`, `README.md`, `CHANGELOG.md`, `docs/*.md`, `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `vercel.json`, `.gitignore`, `.vercelignore`, `vitest.config.mts`, `playwright.config.ts`, `src/proxy.ts`, `src/lib/**`, ações de todos os módulos e as páginas maiores. Padrão da ATOS: `S:\Felipe Alves\06 - ATOS\padrao-de-repositorio.md`.
> Suposições: o escopo de segurança profunda é do Marcos Security, o do banco é do Pedro DBA, o de testes é do Almeida QA, o de telas é do Thiago Front e da Sofia UX. Só cito essas áreas quando o problema é de arquitetura.

## O que foi rodado de verdade

| Comando | Resultado |
|---|---|
| `npm run lint` | `[Fato]` passou (código de saída 0, nenhum aviso) |
| `npx tsc --noEmit` | `[Fato]` passou (código de saída 0). Obs.: usa os tipos de rota que já estavam em `.next/types`; não rodei `next typegen` para não escrever no `.next` enquanto o Almeida QA testa. |
| `npm ls sharp` | `[Fato]` `sharp@0.35.6` só existe como dependência do `next` |
| `git log`, `git branch -a`, `git ls-files`, `git check-ignore` | ver achados |
| testes, build, dev server | **não rodados** (combinado: é do Almeida QA) |

---

## 1. Resumo em 5 linhas

1. O CJJ é um sistema bem construído para o tamanho dele: TypeScript estrito sem nenhum `any`, lint e tipos limpos, regra de negócio e permissão dentro do banco (funções `security definer` + RLS), testes em 3 camadas e documentação acima da média.
2. Os problemas não estão no núcleo, estão **em volta dele**: não há conferência automática (CI) no GitHub, o `.env.example` não está no repositório (o passo a passo do README quebra para quem clona), e o deploy sai da máquina local sem garantia de que é o código da tag.
3. Dentro do código, a dívida principal é **repetição**: o mesmo "embrulho" de Server Action, o mesmo tipo `Resultado`, a mesma busca com atraso e o mesmo convite por e-mail aparecem de 3 a 5 vezes, e há arquivos de 750 a 920 linhas misturando várias responsabilidades.
4. Há erros de banco ignorados em silêncio (37 leituras que descartam o `error`) e logs de erro sem contexto suficiente para investigar um problema em produção.
5. **Nota: 7 de 10.** Núcleo de 9 (segurança no banco, tipos, testes), mas perde pontos pela falta de CI e de rastreabilidade do deploy, pela documentação que já envelheceu em 5 dias e pela duplicação que vai encarecer a Fase 04 (presença e turmas).

## 2. O que está bom (manter)

- **Defesa em duas camadas.** Toda escrita passa por `exigirPermissao` no servidor (`src/lib/auth/sessao.ts:113`) e de novo pela função do banco. Esconder botão não é a única barreira. `[Fato]`
- **Tipos do banco gerados e ajustados num lugar só** (`src/lib/supabase/tipos.ts`): a lista de parâmetros que aceitam `null` fica centralizada e comentada. Solução elegante. `[Fato]`
- **Chave secreta isolada** em `src/lib/supabase/admin.ts` com `import "server-only"`, e variáveis de servidor em `src/lib/env.server.ts`, também com `server-only`. `[Fato]`
- **Dinheiro em centavos inteiros** e `numeric(14,2)` no banco, com conversão concentrada em `src/modules/financeiro/dinheiro.ts`. `[Fato]`
- **Fuso de Brasília tratado** em `hojeISO` (`src/lib/validacao/idade.ts:11`), importante porque a Vercel roda em Portland (`vercel.json`). `[Fato]`
- **Limite de requisições que falha fechado** (`src/lib/seguranca/requisicao.ts:36-39`): se o banco não responder, bloqueia em vez de liberar. `[Fato]`
- **Testes que não encostam na nuvem**: integração e E2E leem `.env.teste.local` e usam porta e pasta próprias (`playwright.config.ts`). `[Fato]`
- **Consultas com limite** na maioria dos históricos e buscas (`.limit(200)`, `.limit(50)`, `.limit(40)`, paginação nas listagens). `[Fato]`
- **Organização por domínio** (`src/modules/<area>/acoes.ts, consultas.ts, schema.ts, componentes/`) é clara e fácil de achar. `[Fato]`

## 3. Achados

Severidade: **crítico** (segurança, perda de dados, quebra em produção), **alto** (atrapalha evoluir ou trabalhar em equipe), **médio** (custo crescente), **baixo** (limpeza). Esforço com IA: **P** até 2 dias, **M** até 1 semana, **G** mais que isso.

| ID | Sev. | Título | Evidência | Impacto | Sugestão de correção | Esf. | Quem |
|---|---|---|---|---|---|---|---|
| DAN-01 | alto | Sem conferência automática (CI) no GitHub | `[Fato]` não existe `.github/` no repositório; o padrão pede em `padrao-de-repositorio.md:18` e `:27` | Nada impede um merge na `main` com teste quebrado. A regra "se algo falhar, não sobe" depende só da memória de quem faz o merge. | Criar `.github/workflows/ci.yml` com `npm ci`, `lint`, `typecheck`, `test` (unidade) e `build` a cada push e PR. Fase 2: job com `supabase start` para `test:integracao`. Proteger a `main` (merge só com CI verde). | P | Almeida QA (desenho) + orquestração (Git), revisão Daniel |
| DAN-02 | alto | `.env.example` não está no repositório | `[Fato]` `git check-ignore -v .env.example` → `.gitignore:59:.env*`. A exceção `!.env.example` (linha 44) é anulada pela repetição de `.env*` na linha 59. O arquivo existe só no disco local. | O README manda `cp .env.example .env.local` (`README.md:15` e `:48`): quem clona (o sócio, um dev novo, o próprio Felipe em outra máquina) não tem o arquivo. Viola `padrao-de-repositorio.md:15`. | Apagar as linhas 58-59 duplicadas do `.gitignore`, conferir que o `.env.example` só tem nomes (sem valores reais) e versionar. | P | orquestração, revisão Marcos Security (conferir que não há valor real) |
| DAN-03 | alto | Deploy pela CLI, sem amarra com a tag | `[Fato]` `docs/NEXT_STEPS.md:12` "Deploy pela CLI (`vercel deploy --prod`), sem Git"; a regra "deploy sai de commit com tag" existe só como texto em `CLAUDE.md` | A CLI envia a pasta local como ela está: arquivo não commitado ou ramo errado vai para produção, e a versão no ar pode não existir no GitHub. Não há botão de "voltar para a versão anterior" confiável. | Opção recomendada: ligar a Vercel ao repositório e publicar só a `main` (produção) com prévias por PR. Alternativa barata: script `deploy:prod` que recusa rodar se `git status` não estiver limpo ou se `HEAD` não tiver tag `v*`. Ver ADR-0003 abaixo. | P | orquestração, com OK do Felipe (mexe na Vercel) |
| DAN-04 | médio | Embrulho de Server Action copiado 5 vezes | `[Fato]` `executar` em `src/modules/alunos/acoes.ts:21`, `financeiro/acoes.ts:20`, `professores/acoes.ts:25`, `configuracoes/acoes.ts:16`; `falha` em `financeiro/importacao/acoes.ts:17`. Tipo `Resultado` idêntico em `alunos/acoes.ts:17`, `financeiro/acoes.ts:16`, `professores/acoes.ts:20`, `financeiro/importacao/acoes.ts:13` | Uma melhoria (ex.: log melhor, `unstable_rethrow`, novo tipo de erro) precisa ser feita em 5 lugares; é aí que um dos 5 fica para trás. | Criar `src/lib/acoes/resultado.ts` com `type Resultado<T>`, `acaoComPermissao(permissao, nomeAcao, fn)` e `invalido(zodError)`. Migrar um módulo por vez, sem mudar comportamento. | P | João Back, revisão Daniel |
| DAN-05 | médio | Erros do banco descartados em silêncio | `[Fato]` 37 ocorrências de `const { data } = await supabase...` sem ler `error` (ex.: `src/modules/financeiro/importacao/acoes.ts:37-42`, `src/app/admin/configuracoes/page.tsx:211`, `src/app/admin/professores/[id]/page.tsx:144`). `auditar` ignora a falha da auditoria (`src/modules/configuracoes/acoes.ts:33-42`). `obterSessao` não confere o erro de `minhas_academias` e `minhas_permissoes` (`src/lib/auth/sessao.ts:63-73`) | Uma falha de rede vira "lista vazia" ou "sem acesso" na tela, sem log. Ex.: queda do banco manda o usuário para `/sem-acesso` como se ele não tivesse permissão. Auditoria que falha passa despercebida (ruim para LGPD). | Regra no `padroes.md`: toda leitura confere `error`; em página, mostra o estado de erro; em ação, devolve `{ ok: false }` e registra. Na sessão, distinguir "sem permissão" de "falha ao consultar". Na auditoria, decidir: falhar a operação ou ao menos registrar o erro. | M | João Back (ações e sessão), Thiago Front (estados de erro nas páginas) |
| DAN-06 | médio | Log de erro inesperado sem contexto | `[Fato]` `console.error("[alunos] erro inesperado", e instanceof Error ? e.name : "desconhecido")` em `alunos/acoes.ts:27` e iguais em `financeiro/acoes.ts:26`, `professores/acoes.ts:31`, `configuracoes/acoes.ts:24`, `financeiro/importacao/acoes.ts:19` | O log diz só `Error` ou `TypeError`: não diz qual ação falhou nem onde. Investigar um erro em produção vira adivinhação. A intenção (não vazar CPF no log) é correta, mas exagerou no corte. | No embrulho único (DAN-04), registrar o nome da ação, `e.name`, `e.message` truncada (mensagens do próprio código não têm dado pessoal; mensagens do Postgres trazem só `code`) e a primeira linha da pilha. Marcos Security valida a regra do que pode ir para o log. | P | João Back, revisão Marcos Security |
| DAN-07 | médio | `sharp` usado sem estar no `package.json` | `[Fato]` `import sharp from "sharp"` em `src/modules/financeiro/relatorio.ts:5` e `src/modules/financeiro/importacao/leitor-ia.ts:2`; `npm ls sharp` mostra só `next@16.5.1 → sharp@0.35.6` | Dependência fantasma: se o Next deixar de trazer o `sharp` (ou trocar a versão), o PDF da prestação de contas e a importação por IA quebram no build ou em produção sem nenhuma mudança no código do CJJ. | Declarar `sharp` em `dependencies` com a mesma versão que o Next usa. | P | João Back (com OK para instalar pacote) |
| DAN-08 | médio | Arquivos grandes demais misturando responsabilidades | `[Fato]` `src/modules/professores/componentes/modal-professor.tsx` 922 linhas (8 componentes, 13 `useState`); `src/modules/configuracoes/componentes.tsx` 819 linhas (9 modais e botões num arquivo só); `src/app/admin/alunos/[id]/page.tsx` 751; `src/app/admin/page.tsx` 394 (carga de dados + 2 componentes + layout) | Arquivo grande é mais difícil de revisar, gera conflito quando duas pessoas mexem e consome mais contexto do Claude Code a cada edição. | Dividir por responsabilidade, sem mudar comportamento: uma seção do modal por arquivo (`modal-professor/secao-*.tsx`); um arquivo por modal em `configuracoes/componentes/`; no Dashboard, `carregarFinanceiro` para `modules/dashboard/dados.ts` e `PainelFinanceiro` para `modules/dashboard/`. Meta: até ~300 linhas por arquivo. Fazer junto de quando a área for mexida, não num "big bang". | M | Thiago Front, revisão Daniel |
| DAN-09 | médio | Acesso a dados sem um lugar padrão | `[Fato]` alunos e financeiro têm `consultas.ts` / `perfil-dados.ts`, mas `src/app/admin/configuracoes/page.tsx` faz 18 chamadas diretas ao Supabase, `src/app/admin/professores/[id]/page.tsx` faz as consultas na própria página (linhas 86-144), e o Dashboard lê `financeiro_listagem` direto (`src/app/admin/page.tsx:47-55`) | Cada tela consulta de um jeito; ao mudar uma tabela, é preciso caçar consultas espalhadas por `app/` e `modules/`. | Regra: página só chama funções de `modules/<area>/consultas.ts` (ou `dados.ts`). Mover as consultas de Configurações e do perfil do professor. | M | João Back, revisão Pedro DBA |
| DAN-10 | médio | Gráfico do Dashboard soma movimentações no Node, sem teto | `[Fato]` `src/app/admin/page.tsx:43-60`: laço `for (let de = 0; ; de += LOTE)` que baixa todas as movimentações confirmadas de 12 meses, de 1000 em 1000, para somar por mês no servidor Next | Hoje é pouco dado e funciona. Mas cada lote é uma ida e volta de ~200 ms ao banco em Oregon (`docs/NEXT_STEPS.md:56`), e o laço não tem limite máximo. É a única consulta do sistema sem teto. | Criar função `financeiro_mensal(p_academia_id, p_de)` no banco que devolve os 12 meses já somados (1 ida, poucas linhas). Até lá, pôr um teto (ex.: 10 lotes) com aviso. | P | Pedro DBA (função) + João Back |
| DAN-11 | médio | Documentação desatualizada em 5 dias | `[Fato]` `docs/ROADMAP.md:6,9,12` dizem "entregue só no ambiente local" (já está em produção desde a v1.0.0); `docs/DATABASE.md:25` diz "As 14 migrations" e a tabela não traz a `20261216000015_reenvio_pendencia_descartada.sql`; `docs/NEXT_STEPS.md:29` pede para colocar a logo, que já está versionada (`public/brand/LOGO.webp`); `docs/ARCHITECTURE.md` não cita o Dashboard novo da v1.1.0 nem a variante `baixa` | Documento que mente é pior que documento ausente: o Claude Code lê esses arquivos e pode agir com base em informação velha. | Atualizar os 4 arquivos e acrescentar ao "Antes de entregar" do `CLAUDE.md`: "atualize os `docs/` que a mudança tocou". | P | Daniel (redação) + orquestração |
| DAN-12 | médio | `docs/` fora do padrão por área da ATOS | `[Fato]` `docs/` tem 5 arquivos soltos; o padrão pede `docs/estrategia/`, `produto/`, `marca/`, `ux/`, `tecnico/` (`padrao-de-repositorio.md:17`). Não há ADRs (`docs/tecnico/decisoes/`) | As decisões importantes (região da Vercel, componentes à mão, Gemini sem aprovação, PWA sem service worker) estão espalhadas em `ARCHITECTURE.md` e `NEXT_STEPS.md`, sem data nem alternativa rejeitada. | Mover para `docs/tecnico/` (ARCHITECTURE, DATABASE, PERMISSIONS), `docs/produto/` (ROADMAP), `docs/tecnico/operacao.md` (NEXT_STEPS) e registrar os ADRs propostos no fim deste relatório. Atualizar links do README. | P | orquestração, conteúdo Daniel |
| DAN-13 | médio | Busca com atraso copiada 3 vezes | `[Fato]` o mesmo bloco `useDebounce` + `useRef(primeira)` + `useEffect` com `eslint-disable react-hooks/exhaustive-deps` em `src/modules/alunos/componentes/listagem/barra-filtros.tsx:22-35`, `financeiro/componentes/barra-filtros-financeiro.tsx:33-46`, `professores/componentes/listagem/barra-filtros-professores.tsx:38` | Três supressões de regra de hooks para o mesmo padrão. Corrigir um bug de busca exige 3 correções. A Fase 04 vai trazer a quarta listagem. | Extrair `useBuscaNaUrl(chave = "q", atraso = 350)` em `src/lib/hooks/`, sem `eslint-disable` (usar o valor anterior em ref). E avaliar um componente `BarraFiltros` genérico, que é o "molde de listagem". | P | Thiago Front |
| DAN-14 | médio | Convite por e-mail duplicado em dois módulos | `[Fato]` `inviteUserByEmail` em `src/modules/configuracoes/acoes.ts:268` e `:320` e em `src/modules/professores/acoes.ts:351` e `:401`, cada um com seu tratamento de erro e `redirectTo` | Regra sensível (criar conta no Auth com a chave secreta) em 4 pontos. A ARCHITECTURE diz que, se o vínculo falhar, a conta é removida: isso precisa valer igual nos 4. | Criar `src/lib/auth/convite.ts` (server-only) com `convidarPorEmail(email)` e `reenviarConvite(email)`. | P | João Back, revisão Marcos Security |
| DAN-15 | baixo | `siteUrl` cai em `localhost` se a variável faltar | `[Fato]` `src/lib/env.ts:15` e `src/app/layout.tsx:11` usam `?? "http://localhost:3600"` | Se `NEXT_PUBLIC_SITE_URL` sumir na Vercel, o link do responsável (`alunos/acoes.ts:196`) e os convites saem apontando para `localhost`, sem erro nenhum. | Em produção, tornar obrigatória (como `supabaseUrl`); `layout.tsx` passa a usar `env.siteUrl`. | P | João Back |
| DAN-16 | baixo | `src/lib/supabase/proxy.ts` lê `process.env` com `!` | `[Fato]` linhas 10-11 | Foge do padrão `env.ts` (mensagem clara de variável ausente). | Usar `env.supabaseUrl` e `env.supabasePublishableKey`. | P | João Back |
| DAN-17 | baixo | Validação de UUID inconsistente (Zod 4) | `[Fato]` `z.string().uuid()` (forma antiga) em `src/modules/alunos/acoes.ts:19` e `alunos/carregar-edicao.ts`; `z.uuid()` nos outros 4 módulos | No Zod 4 as duas formas não são idênticas na rigidez, e a antiga está marcada como obsoleta `[Hipótese: conferir na doc do Zod 4 antes de trocar]`. Dois jeitos para a mesma regra. | Padronizar `z.uuid()` num `schemaId` compartilhado (cabe no `resultado.ts` do DAN-04). | P | João Back |
| DAN-18 | baixo | Constantes repetidas | `[Fato]` `MARCA_PROVISORIO` em `src/app/admin/configuracoes/page.tsx:65` e `src/modules/configuracoes/componentes.tsx:417`; cor de ponteira `"#111111"` em `src/app/admin/page.tsx:366`, `admin/alunos/page.tsx:62`, `admin/professores/page.tsx:70` | Pequenas divergências futuras (um lugar muda, o outro não). | Mover para `configuracoes/constantes.ts` e `components/marca/faixa.tsx` (`COR_PONTEIRA_PADRAO`). | P | Thiago Front |
| DAN-19 | baixo | Lista de permissões escrita à mão no TypeScript | `[Fato]` união `Permissao` com 38 itens em `src/lib/auth/sessao.ts:7-45`; o valor do banco é convertido com `as Permissao[]` sem conferir (`:84`) | Permissão nova no banco e esquecida no TS passa sem aviso; permissão removida no banco continua "válida" no código. | Teste de integração que compara a lista do TS com `select codigo from permissoes`. Simples e pega a divergência no CI. | P | Almeida QA |
| DAN-20 | baixo | Versão do Node não declarada | `[Fato]` `package.json` sem `engines`; não há `.nvmrc`; README pede Node 22+ (`README.md:10`); a máquina local usa Node 24.15.0 | CI, Vercel e máquinas diferentes podem usar versões diferentes. | Adicionar `"engines": { "node": ">=22" }` e `.nvmrc` com a mesma versão usada na Vercel. | P | orquestração |
| DAN-21 | baixo | Histórico com um commit gigante | `[Fato]` `9445b64` "Fases 01 a 03.1" com 227 arquivos e 42.991 linhas | Já passou; não dá para revisar nem reverter partes desse commit. Daqui para frente o padrão (`padrao-de-repositorio.md:24`) já foi seguido na v1.1.0. | Nada a refazer (não reescrever a `main`). Só manter ramo por tarefa e commits pequenos. | — | — |
| DAN-22 | baixo | Ação pública sem `try/catch` | `[Fato]` `src/modules/cadastro-publico/acoes.ts:21-73` não tem tratamento para exceção inesperada (as outras ações têm) | Uma exceção (ex.: variável ausente, queda do banco no `carregarCadastroPublico`) vira erro genérico do Next na tela pública, sem mensagem amigável nem log com contexto. | Envolver no mesmo embrulho do DAN-04 (versão sem permissão). | P | João Back |

Sobreposições que deixo para os colegas (só cito porque mexem na arquitetura): o tempo mínimo do cadastro público usa `iniciadoEm` enviado pelo navegador (`cadastro-publico/acoes.ts:27`), então é fácil de burlar, e a CSP aceita `'unsafe-inline'` em scripts (`next.config.ts:24`): **Marcos Security**. As chaves que foram coladas no chat e ainda não foram trocadas (`docs/NEXT_STEPS.md:25,66`): **Marcos Security, com prioridade**.

### Revisão de código no estilo Google (trechos críticos)

**`src/lib/auth/sessao.ts` (sessão e permissões).** Design bom: `cache()` do React evita repetir a consulta na mesma requisição, e as duas idas ao banco em paralelo foram uma otimização medida. Problema: as três consultas descartam `error` (DAN-05), então "banco fora do ar" e "usuário sem academia" dão o mesmo resultado (`null` → `/sem-acesso`). Correção: devolver um erro distinto e deixar a página mostrar "não foi possível carregar, tente de novo". **Veredito: aprovado com ajustes.**

**`src/modules/*/acoes.ts` (Server Actions).** Validação Zod no servidor, permissão conferida antes, mensagens de banco traduzidas por `mensagemErroBanco` sem vazar detalhe: tudo certo. O problema é estrutural (DAN-04 e DAN-06): o mesmo embrulho em 5 cópias e um log que não ajuda a investigar. **Veredito: aprovado com ajustes.**

**`src/app/admin/page.tsx` (Dashboard da v1.1.0).** Elogio: as três cargas em paralelo e a degradação elegante (se o gráfico falha, os totais aparecem e um aviso explica). Problemas: carga de dados dentro da página (DAN-09), laço sem teto (DAN-10), dois comentários JSDoc seguidos no mesmo componente (linhas 106-111, o primeiro fica órfão), casts de `jsonb` (`as Resumo`, linha 215) sem conferência de formato. Detalhe: as constantes de classe (`TELA_CHEIA`, `GRADE`...) são uma boa ideia para ler o layout, vale manter. **Veredito: aprovado com ajustes** (a mudança melhorou a tela; os ajustes são de organização).

**`src/lib/seguranca/requisicao.ts` (limite de requisições).** Simples e correto para serverless (o estado fica no banco). Falha fechada é a escolha certa para o cadastro público. **Veredito: aprovado.**

**`.gitignore`.** Bloco de Vercel e de `.env*` repetido no fim (linhas 58-59), o que anula a exceção do `.env.example` (DAN-02). **Veredito: bloqueado até corrigir** (é uma linha, mas quebra o onboarding).

## 4. Top 5 recomendações, em ordem de ataque

1. **Destravar o repositório para equipe (DAN-02 + DAN-20), meio dia.** Corrigir o `.gitignore`, versionar o `.env.example` (conferido pelo Marcos Security) e declarar a versão do Node. Sem isso, ninguém além do Felipe consegue rodar o projeto a partir do GitHub.
2. **Ligar a CI no GitHub Actions e proteger a `main` (DAN-01), 1 dia.** Lint, tipos, testes de unidade e build a cada PR; integração com Supabase local numa segunda etapa. É a rede de proteção que permite todas as refatorações abaixo sem medo.
3. **Amarrar o deploy à tag (DAN-03), meio dia, com OK do Felipe.** Recomendo ligar a Vercel ao GitHub (produção só da `main`). Alternativa: script que recusa publicar com árvore suja ou sem tag.
4. **Criar o embrulho único de Server Action e o padrão de erro (DAN-04, DAN-05, DAN-06, DAN-22, DAN-07), 2 a 3 dias.** Um `resultado.ts` com `acaoComPermissao`, log com contexto, leituras que conferem `error`, e o `sharp` declarado. Isso fecha o item "todo erro tratado com contexto" do padrão sênior.
5. **Atualizar e reorganizar a documentação e registrar os ADRs (DAN-11, DAN-12), 1 dia.** Docs por área, ROADMAP/DATABASE/NEXT_STEPS corretos e os 4 ADRs abaixo. Depois disso, as quebras de arquivos grandes e as extrações de duplicação (DAN-08, DAN-09, DAN-13, DAN-14) entram **junto com a Fase 04**, área por área, e não como um projeto à parte.

---

## Anexo A: ADRs propostos (status: proposta)

Registro resumido das decisões principais que já estão no código, para virarem arquivos em `docs/tecnico/decisoes/` depois do OK do Felipe.

### ADR-0001: Regra de negócio e permissão dentro do banco (proposta, 2026-12-20)
- **Contexto:** dados de menores, CPF e saúde; equipe pequena; risco de uma tela esquecer de checar permissão.
- **Opções:** (a) regras só no servidor Next; (b) regras em funções `security definer` do Postgres + RLS, conferidas também no Next; (c) backend separado.
- **Decisão:** (b), como o projeto já faz desde a migration 0014. Duas barreiras independentes; o banco recusa mesmo se o código errar.
- **Consequências boas:** segurança forte, transações atômicas, testes de integração cobrem a regra. **Ruins:** lógica em SQL é mais difícil de ler e de testar para quem vem do TypeScript; toda mudança de regra exige migration e aplicação com aval na nuvem.

### ADR-0002: Supabase em Oregon e Vercel em Portland (proposta, 2026-12-20)
- **Contexto:** banco criado em us-west-2; cada ida e volta do Brasil custa ~200 ms (`docs/NEXT_STEPS.md:56`).
- **Opções:** (a) manter e pôr as funções da Vercel perto do banco (`pdx1`); (b) migrar o banco para São Paulo; (c) manter tudo como está e reduzir o número de consultas.
- **Decisão:** (a) + (c), como já está (`vercel.json`). Migrar o banco tem risco com dados reais e não compensa no tamanho atual.
- **Consequências:** boas: sem migração arriscada. Ruins: dados pessoais fora do Brasil (a LGPD permite com as salvaguardas; registrar no aviso de privacidade, ponto para o Marcos Security e o jurídico), e cada tela precisa continuar econômica em número de consultas.

### ADR-0003: Publicação a partir do GitHub (proposta, 2026-12-20)
- **Contexto:** hoje o deploy é `vercel deploy --prod` da máquina local (DAN-03).
- **Opções:** (a) Vercel ligada ao GitHub, produção = `main`, prévias por PR; (b) continuar pela CLI com um script que exige árvore limpa e tag; (c) GitHub Actions publicando na tag.
- **Decisão recomendada:** (a): é o caminho mais simples, de graça no plano atual `[Hipótese: confirmar no painel da Vercel]`, e cada versão no ar fica ligada a um commit. Cuidado: as prévias por PR **não** podem usar o banco oficial (configurar as variáveis só no ambiente de produção).
- **Consequências:** boas: rastreabilidade e reversão com um clique. Ruins: exige configurar as variáveis de ambiente por ambiente e conferir que migration pendente é aplicada antes do merge.

### ADR-0004: Leitura de extratos por IA sem etapa de aprovação (proposta, 2026-12-20)
- **Contexto:** Fase 03.1; o usuário quer menos trabalho manual.
- **Opções:** (a) IA lê e um humano aprova cada lançamento; (b) IA lê, o banco decide pelas regras (titular, duplicidade, valor/data obrigatórios) e o que é duvidoso vira pendência; (c) só leitura manual.
- **Decisão:** (b), como já está (`financeiro_importacao_processar`, `sanitizarLeitura`). A defesa está nas regras do banco, não na IA.
- **Consequências:** boas: rapidez. Ruins: depende do fornecedor (Gemini) e de modelos em "preview" (`gemini-3-flash-preview` como reserva, `README.md:31`), que podem ser desligados pela Google; vale ter um teste mensal com comprovante real e um alerta quando a leitura falhar.

## Anexo B: Revisão (as 7 perguntas)

1. **Um engenheiro exigente aprovaria?** Sim: cada achado tem arquivo e linha; nenhum achado genérico.
2. **Mais simples possível?** Não proponho infraestrutura nova. A CI e o embrulho único são o mínimo; a quebra de arquivos grandes fica para quando a área for mexida.
3. **Responsável, dependência e pronto?** Cada achado tem quem executa e esforço; a ordem do top 5 resolve as dependências (CI antes das refatorações).
4. **Padrão sênior e separação de clientes?** Segredos isolados `[Fato]`; validação no servidor `[Fato]`; consultas com limite, exceto DAN-10; erros com contexto falham (DAN-05/06); sem `any` `[Fato]`. Separação por `academia_id` com RLS existe (`docs/ARCHITECTURE.md`); o aprofundamento é do Pedro DBA e do Marcos Security.
5. **Moldes e tokens?** Não há `ux/moldes.md` nem `tokens.json` da ATOS para este projeto; as cores vêm de `globals.css` e há poucos hex fixos, todos de faixa ou de metadados (DAN-18).
6. **Afirmei algo sem ler ou rodar?** Não. O que não confirmei está marcado `[Hipótese]` (Zod 4 em DAN-17, plano gratuito da Vercel no ADR-0003).
7. **"Para o Felipe aprender" curto?** Abaixo.

## Para o Felipe aprender

- **CI (Integração Contínua):** um robô do GitHub que roda lint, tipos, testes e build a cada push. Exemplo daqui: hoje, se alguém quebrar o `financeiro-mensal.ts`, só descobre quando lembrar de rodar `npm test`; com CI, o PR fica vermelho e o merge é bloqueado.
- **Dependência fantasma (phantom dependency):** usar um pacote que você não declarou, porque ele veio "de carona" com outro. Exemplo: o `sharp` vem com o Next; se o Next mudar, o PDF da prestação de contas quebra sem você ter mexido em nada.
- **DRY (Don't Repeat Yourself, "não se repita"):** cada regra num lugar só. Exemplo: o embrulho `executar` copiado em 5 arquivos; melhorar o log exige 5 edições, e uma delas sempre fica para trás.
- **Erro engolido (swallowed error):** ignorar o `error` que a função devolve. Exemplo: `const { data } = await supabase...` sem olhar o `error`; se o banco cair, a tela mostra "nenhum registro" em vez de "não consegui carregar".
- **ADR (registro de decisão):** uma página curta dizendo "escolhemos X, por isso, e rejeitamos Y e Z". Exemplo: daqui a 6 meses alguém vai perguntar "por que o banco está nos EUA?"; o ADR-0002 responde em 30 segundos.

## Perguntas para o Felipe

1. Pode ligar a Vercel ao GitHub (ADR-0003), ou prefere manter a CLI com o script de trava?
2. A auditoria de Configurações deve **bloquear** a operação quando falhar, ou só registrar o erro (DAN-05)?
3. O sócio ou outra pessoa vai programar no CJJ em breve? Se sim, DAN-02 e DAN-01 passam a ser urgentes.

## Fontes

Somente leitura do repositório local e do padrão da ATOS. Nenhuma busca externa feita.
