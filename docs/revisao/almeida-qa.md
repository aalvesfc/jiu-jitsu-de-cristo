# Revisão de qualidade (Almeida QA) — CJJ | Jiu-Jitsu de Cristo v1.1.0

> Data: 2026-12-20. Ramo `docs/revisao-geral`. Só levantamento: nenhum código de produção nem teste existente foi alterado. Um teste temporário foi criado para provar um bug e apagado em seguida (`git status` só mostra `docs/revisao/`).

## 1. Resumo e resultado das suítes

- **Estado geral: bom para um sistema deste tamanho, com um buraco claro: o projeto só é testado como Administrador.** Os três papéis do sistema (Administrador, Administrativo, Professor) estão bem provados no banco (integração), mas nenhum teste de navegador entra como Administrativo ou Professor, e nada testa a camada do servidor (Server Actions e rotas de exportação) com outro papel.
- **Nota: 7,0 de 10.** Pontos a favor: 187 testes verdes, regras de dinheiro, isolamento entre academias e permissões bem cobertos, testes de integração honestos (rodam no banco local de verdade). Pontos contra: nenhum CI, nenhum teste de acessibilidade automática (axe), LGPD (anonimizar) sem teste, menor/autorização do responsável sem teste de tela, E2E contra `next dev` e não contra o build, e 1 bug real de busca encontrado (QA-01).
- **Bugs reproduzidos:** 1 (QA-01, busca). Mais 6 achados lidos no código, sem teste de reprodução (marcados "lido no código").
- Cobertura numérica (`vitest --coverage`): **não rodei**, porque o provedor `@vitest/coverage-v8` não está instalado e eu não instalo pacote. A matriz abaixo é estimada pela leitura.

| Conferência | Comando | Resultado real (2026-12-20) |
|---|---|---|
| Lint | `npm run lint` | passou, sem avisos |
| Tipos | `npm run typecheck` | passou |
| Unidade | `npm test` | 8 arquivos, **69 passaram**, 0 falharam, 2,8 s |
| Integração | `npm run test:integracao` | 5 arquivos, **89 passaram**, 0 falharam, 16 s (Supabase local) |
| E2E | `npx playwright test` | **29 passaram**, 0 falharam, 10,7 min |
| Build | não rodei de novo (o Felipe informou que passou hoje; o E2E usa `next dev`) | — |
| Axe, celular em prints | não existe axe no projeto; celular é conferido só por "sem rolagem lateral" | — |

E2E: **29 passaram**, 0 falharam, 10,7 min (executei hoje, contra `next dev` na porta 3610 e Supabase local). Lint e tipos limpos.

## 2. O que está bom

- **Testes de integração de alto valor:** cada função do banco que escreve dados é chamada por um usuário real (login de verdade) em uma academia criada só para o teste. Isso prova a permissão no lugar certo (o banco), que é o que importa. Exemplos: "administrativo não arquiva professor", "gestor não concede Administrador a si mesmo", "outra academia não vê nem altera".
- **Isolamento entre academias** tem teste em alunos, professores e financeiro (3 arquivos), com "administrador de outra academia".
- **Dinheiro:** centavos exatos, saldo calculado, R$ 800,00 como caso-âncora, duplicidade, cancelamento com motivo, sem exclusão. Há teste unitário da soma `0,10 + 0,20`.
- **Importação por IA** bem pensada para teste: a leitura é simulada (`CJJ-LEITURA:` dentro do arquivo), travada por `NODE_ENV !== "production"`, e a parte real do Gemini (tentativas, modelo reserva, sobrecarga) tem teste unitário com relógio falso (`vi.useFakeTimers`).
- **Trava de ambiente:** os testes recusam rodar se a URL do Supabase não for local (`carregar-env.ts` e `ambiente.ts`). Isso protege o banco oficial.
- **E2E com bons seletores:** quase tudo é `getByRole` e `getByLabel`; só existem `getByTestId("saldo-disponivel")` e poucos `locator`. Usam `expect.poll` e `toHaveURL`, e a limpeza no `globalTeardown` apaga o que o teste criou.
- **Varredura de telas** (`varredura.spec.ts`) visita todas as telas, abas e primeiro modal nos temas claro e escuro, em notebook, tablet e celular, e falha se algo rolar para o lado.
- **Disciplina:** zero `test.skip` permanente em teste de regra, zero `.only`/`.todo`, o "Antes de entregar" do CLAUDE.md lista todos os comandos.

## 3. Matriz de cobertura (estimada pela leitura)

Legenda: **S** = coberto com profundidade, **P** = parcial, **N** = nada. "E2E" = navegador (Playwright). Todo E2E hoje é só como Administrador.

| Funcionalidade | Unidade | Integração (banco, por papel) | E2E |
|---|---|---|---|
| Cadastro público (adulto) | S (schema) | S | S (celular) |
| Cadastro público de **menor** + autorização do responsável | S (schema) | S (link de uso único, token inválido) | **N** (nenhuma tela do link `/cadastro/autorizacao/[token]`) |
| Aprovação, matrícula sequencial, transições de situação | N | S (concorrência incluída) | P (só aprovar) |
| Duplicidade de aluno | N | S | N |
| Cadastro/edição pela equipe (`cadastro_administrativo_salvar`) | N | P (só indiretamente) | **N** (modal de aluno nunca é preenchido) |
| Saúde (ver/editar por papel) | N | S | N |
| Observações internas, documentos do aluno (upload) | N | P (observações S; upload do aluno N) | N |
| Documentos legais (versões, aprovação, imutável) | N | S | N |
| Papéis e permissões (concessão, sem elevação) | N | S | **N** (nenhum login de Administrativo/Professor) |
| Papel **Professor** (área `/professor`, `/admin` barrado) | N | S | **N** |
| Papel **Administrativo** (botões que somem, 403) | N | S | **N** |
| Isolamento entre academias | N | S (alunos, professores, financeiro) | N (só 1 academia no E2E) |
| Professores (cadastro, código, convite, situação) | S | S | S (1 fluxo) |
| Financeiro (entrada, saída, saldo, cancelar, comprovantes) | S | S | S |
| Prestação de contas (PDF) | N | S (dados e auditoria) | P (status 401; conteúdo do PDF não é conferido) |
| Importação por IA (extrato, comprovante, pendência, duplicidade) | S | S | S |
| Gemini **real** (formato da resposta de verdade) | S (simulado) | N | N (inevitável, mas falta "amostra de ouro", ver QA-13) |
| Exportação alunos (CSV/XLSX/PDF, fórmulas, sem CPF) | S | N | P (CSV conferido; XLSX e PDF só checam tipo) |
| Exportação **sensível** (`campos=completo`) e 403 por papel | N | N | **N** |
| Exportação professores | S | N | S |
| **LGPD: arquivar e anonimizar** | N | **N** (zero teste) | **N** |
| Login, limite de tentativas, recuperação de senha | N | S (limite) | S (recuperar senha) |
| Troca de senha / perfil / tema | N | S (perfil) | P (tema) |
| Dashboard (indicadores e gráfico) | S (gráfico) | S (indicadores de alunos e professores) | P (só carrega) |
| Estados de erro (erro 500, 404, sem rede, sem permissão na tela) | N | N | **N** (e não existem `error.tsx` nem `not-found.tsx`, ver QA-05) |
| Acessibilidade automática (axe) | N | N | **N** (axe não está instalado) |
| Celular (390 px) | N | N | P ("sem rolagem lateral" e prints; nenhuma regra de toque/teclado) |
| Teclado (Tab/Esc/foco do modal) | N | N | P (só `Escape` fecha modal) |

Funções do banco sem nenhuma citação em teste (95 funções públicas; 34 são auxiliares internas `_xxx` e gatilhos, cobertas indiretamente). As **públicas** sem citação: `aluno_anonimizar`, `aluno_solicitar_correcao`, `aluno_concluir_correcao`, `aluno_definir_foto`, `aluno_descartar_duplicidade`, `aluno_vincular_responsavel`, `aluno_desvincular_responsavel`, `aluno_salvar_responsavel`, `aluno_registrar_documento`, `aluno_remover_documento`, `aluno_revogar_aceite`, `aluno_registrar_aceites_presenciais`, `cadastro_administrativo_salvar`, `alunos_indicadores`, `usuarios_da_academia`, `nomes_usuarios`, `professor_definir_foto`, `professor_acesso_resumo`. (Várias são exercitadas por dentro de outro teste, mas não há asserção própria sobre papel/outra academia para elas.)

## 4. Achados

Esforço: P = até meio dia, M = 1 a 2 dias, G = mais de 2 dias.

| ID | Sev. | Título | Evidência | Impacto | Sugestão | Esforço | Quem |
|---|---|---|---|---|---|---|---|
| QA-01 | **Alto** | Busca de alunos não acha nome com apóstrofo nem ponto ("D'Ávila", "J. Silva") | **Reproduzido** (teste temporário contra o banco local, apagado): cadastro "Carlos D'Ávila" e "Maria J. Silva". Busca `D'Ávila` devolve 0; `J. Silva` devolve 0; `Avila` e `Silva` acham. Código: `normalizarBusca` troca `'` e `.` por espaço (`src/modules/alunos/consultas.ts`), mas a coluna `nome_normalizado` (`normalizar_texto`) só tira acento e põe em minúscula: guarda `d'avila` e `j. silva`. O teste unitário só prova que a busca "limpa" o texto, não que ela acha alguém. | A secretária digita o nome exato, vê "nenhum resultado" e cadastra a pessoa de novo (duplicidade). | Ou aplicar a mesma limpeza na coluna gerada (migration de Pedro DBA), ou parar de remover `'` e `.` da busca (só proteger o que quebra o filtro do PostgREST: `,` `(` `)`). Criar teste de integração: busca de nomes com `'`, `.`, `-`. | P | João Back (busca) + Pedro DBA |
| QA-02 | **Alto** | Não existe CI: nada impede commit com teste quebrado | `.github/` não existe. A regra "Antes de entregar" depende da disciplina de quem roda 6 comandos (E2E leva ~14 min). | Uma regressão pode ir para a `main` e para a Vercel sem alarme. | Criar pipeline (seção 6). | M | Daniel Tech Lead (aprova) + Almeida QA (escreve) |
| QA-03 | **Alto** | Camada do servidor nunca testada com Administrativo ou Professor | Todo E2E entra com o admin criado em `preparar.ts`. Nenhum teste chama `exportar` com Administrativo (esperado 200 CSV, 403 em `campos=completo`) nem com Professor (esperado negado), nem abre `/admin` como Professor (esperado ir para `/professor`). A matriz está provada no banco, mas `exigirPermissao`, `exigirPainel` e as rotas `/api/*/exportar` e `/api/financeiro/prestacao` só têm teste de "sem login = 401". | Um `if` esquecido numa rota ou ação nova dá a um papel menor um dado que ele não deveria ter, e nenhum teste avisa. A exportação "sensível" (CPF e mais campos) é a mais arriscada. | E2E de papéis: preparar 3 logins (Admin, Administrativo, Professor) com `storageState` e uma tabela papel x tela x botão x rota de API. Ver suíte mínima (seção 6). | M | Almeida QA |
| QA-04 | **Alto** | LGPD "anonimizar" e "arquivar" sem teste automático | `aluno_anonimizar` não aparece em `tests/` nem `e2e/` (grep). O teste temporário que fiz **passou** (aluno menor rejeitado, depois anonimizado: nome, CPF e responsável viram "anonimizado", nascimento vira 1º de janeiro, histórico apagado, auditoria registrada, reativar é recusado), então a função hoje funciona; mas nada impede que uma migration futura quebre isso sem alarme. | É a obrigação legal mais séria do sistema e não tem rede de proteção. | Teste de integração permanente com a lista do que precisa sumir (saúde, emergência, endereço, observações, documentos, link de autorização), o que precisa ficar (aceites sem nome/IP) e quem pode (só `lgpd.gerenciar`; Administrativo recusado; outra academia recusado). Ver QA-09 (chamar duas vezes). | P | Almeida QA (com Pedro DBA) |
| QA-05 | Médio | Não há página de erro nem de "não encontrado" personalizadas | Nenhum `error.tsx`, `global-error.tsx` ou `not-found.tsx` em `src/app` (só `loading.tsx`). Se o banco cair ou uma consulta falhar numa página do servidor, o usuário vê a tela genérica do Next; uma URL errada (`/admin/alunos/<id inexistente>`) cai no 404 padrão sem a identidade visual nem caminho de volta. | Quebra "mensagem de erro sem termo técnico" e a identidade visual (regra do CLAUDE.md). | Criar `error.tsx` (com botão "Tentar de novo") e `not-found.tsx` com a marca, em `admin` e raiz. Teste E2E: abrir aluno com UUID inexistente e ver a mensagem. | P | Thiago Front (com Sofia UX) |
| QA-06 | Médio | Sem teste de acessibilidade automática (axe) e nenhum teste de teclado | `@axe-core/playwright` não está nas dependências; nenhum `toHaveAccessible*`/foco. Os modais são regra do projeto ("todo criar/editar em modal"), então foco preso/devolvido ao fechar é risco real. Há 34 usos de `aria-live`/`role="alert"`/`aria-invalid`/`aria-describedby` no código, sinal de boa intenção sem prova. | Erros de contraste, campo sem rótulo e modal sem foco chegam ao usuário sem alarme. | Instalar `@axe-core/playwright` (aval do Daniel), rodar axe (tags wcag2a, wcag2aa, wcag21aa, wcag22aa) nas 12 telas, nos dois temas, com `reducedMotion: 'reduce'`. Teste manual de teclado no modal do aluno e no de lançamento. | M | Almeida QA (aval do Daniel Tech Lead) |
| QA-07 | Médio | E2E roda contra `next dev`, não contra o build de produção | `playwright.config.ts`: `webServer.command = next dev --webpack`. O comentário em `preparar.ts` mostra o custo: "primeira página demora a hidratar e um clique precoce se perdia" e o `networkidle` em todo login. | O que o usuário usa é o build. Diferenças de cache, `proxy`, CSP e otimização só aparecem no build. Os cabeçalhos de segurança (CSP) provavelmente nem estão ativos em dev. | Segundo modo do E2E: `next build && next start -p 3610` (mesmo `.next-e2e`). Mais rápido e mais fiel. Manter dev só para depuração. | M | Almeida QA |
| QA-08 | Médio | Esperas fixas e `networkidle` espalhados (fonte de teste instável) | `waitForTimeout`: `fluxo-principal.spec.ts:70` (4000 ms, que é o tempo mínimo anti-spam, legítimo, mas o certo é `page.clock`), `:127` (500 ms no loop do Mailpit, aceitável), `financeiro-importacao.spec.ts:140,145` (400 ms para "animação"), `varredura.spec.ts:50` (500 ms). `waitForLoadState("networkidle")` em todo `entrar()` e na varredura (o Playwright desaconselha). `retries: 0` e `workers: 1`, todos os arquivos em `serial`, com um arquivo `.estado.json` e uma senha mudada no meio da suíte (o teste "recuperação de senha" muda a senha do admin e os seguintes dependem disso). | Os testes passaram hoje, então não há instabilidade observada. O risco é de futuro: ordem importa (um teste novo no meio da série quebra os seguintes) e a suíte não roda em paralelo. | Trocar `waitForTimeout` por sinal real (dialog com `animation` terminada, `toHaveCSS`), usar `page.clock.install()` no tempo mínimo do cadastro, separar o teste de recuperação de senha para um usuário próprio (não o admin compartilhado), e rodar cada teste novo com `--repeat-each=3`. | M | Almeida QA |
| QA-09 | Baixo | Anonimizar o mesmo aluno duas vezes é aceito | **Reproduzido** no teste temporário: segunda chamada de `aluno_anonimizar` no mesmo aluno retornou `ok` e gravou novo histórico/auditoria. | Sem dano de dado, só ruído na auditoria e a interface pode mostrar o botão num aluno já anonimizado. | Recusar com "Este cadastro já foi anonimizado." (`anonimizado_em is not null`). | P | Pedro DBA |
| QA-10 | Baixo | Busca: `_` funciona como curinga | **Reproduzido**: busca `_ _` devolveu 2 de 2 alunos. O código limpa `%` mas não `_` (curinga de um caractere no `ilike`). | Resultado estranho, sem risco. | Escapar `_` junto com `%`. | P | João Back |
| QA-11 | Baixo | Exportação corta em 10.000 linhas sem avisar | Lido no código: `LIMITE_LINHAS = 10000` em `src/app/api/alunos/exportar/route.ts`, o laço para silenciosamente. | Hoje o CJJ não chega perto; com multi-academia ou histórico de anos, o relatório sai incompleto sem aviso (e a auditoria registra `total` truncado). | Se passar do limite, devolver 413 ou incluir a linha "exportação limitada a 10.000". Teste unitário do laço com lote simulado. | P | João Back |
| QA-12 | Baixo | Mensagem errada para Professor que chama a exportação | Lido no código: as rotas `/api/alunos/exportar`, `/api/professores/exportar` e `/api/financeiro/prestacao` respondem `401 "Sessão expirada. Entre novamente."` quando a pessoa está logada mas **sem** `painel.acessar` (caso do Professor). O certo é 403 "Você não tem permissão". | O Professor vê "sessão expirada", faz login de novo e o erro volta. | Separar "sem sessão" (401) de "sem painel" (403). Cobrir no E2E de papéis (QA-03). | P | João Back |
| QA-13 | Baixo | Gemini real não tem "amostra de ouro" | Os testes usam leitura simulada. O parser (`sanitizarLeitura`) é testado com JSON inventado pelos devs. Já houve mudança de formato (a resposta em lista, "visto no gemini-3-flash-preview"). | Mudança do modelo pode quebrar a leitura sem alarme; só se descobre em produção. | Guardar 3 a 5 respostas reais **anonimizadas** (sem nome, CPF ou conta) como arquivos de teste e passá-las por `sanitizarLeitura`. Não chamar o Gemini no CI. | P | Almeida QA |
| QA-14 | Baixo | Asserções fracas em testes de "anônimo não acessa" | `tests/integracao/alunos.test.ts` e outros usam `expect(error ?? (data.length === 0 ? "vazio" : null)).toBeTruthy()`: passa com **qualquer** erro (tabela com nome errado, rede) e não prova que foi a permissão que barrou. 42 usos de `toBeTruthy`/`not.toBeNull` nas integrações. | O teste passa pelo motivo errado (viola "falha quando deve"). | Conferir o código do erro (`42501` ou 0 linhas **depois** de provar que a linha existe pelo `servico()`). Fazer teste de mutação (Stryker) em `tem_permissao` e `_exigir` depois. | P | Almeida QA |
| QA-15 | Baixo | Datas fixas que vão envelhecer | `dadosMenor` usa nascimento 2015-03-20 (vira maior de idade em 2033); `financeiro.test.ts:25` e `:129` usam a data real do relógio (`new Date()`); E2E de importação usa `2026-12-05`. | Teste que passa hoje e quebra sozinho na virada de um ano ou perto da meia-noite (fuso). | Usar `vi.setSystemTime`/`page.clock` e datas relativas ("hoje menos 10 anos"). | P | Almeida QA |
| QA-16 | Baixo | Limite por IP no cadastro público e no login pode barrar gente de verdade | Lido no código: 30 cadastros/h por IP (`cadastro:ip`), 20 logins/15 min por IP, 10 autorizações/h por IP. Numa palestra ou evento da igreja, 40 famílias no mesmo Wi-Fi (ou rede móvel com IP compartilhado, comum no Brasil) esbarram no limite. | Mensagem "Muitas tentativas" para pessoas honestas num dia de campanha. | Decisão do Felipe/Marcos: aumentar o limite com CAPTCHA, ou avisar a equipe. Teste da mensagem na tela (hoje só o banco é testado). | P | Marcos Security (decide) |

### Bug com passos de reprodução (QA-01)

1. No banco local, crie a academia de teste e cadastre pelo cadastro público o aluno `Carlos D'Ávila` (adulto, dados válidos).
2. Entre como Administrador em Alunos e digite na busca `D'Ávila`.
3. **Esperado:** 1 resultado (Carlos D'Ávila). **Obtido:** 0 resultados ("nenhum aluno"). A busca por `Avila` ou `Silva` (parte sem pontuação) acha normalmente. O mesmo vale para "Maria J. Silva" com a busca `J. Silva`.
4. Causa (lida no código): a busca vira `d avila` e a coluna guarda `d'avila`.

## 5. Pontos fortes e lacunas por papel e assunto (resumo)

| Assunto | Situação |
|---|---|
| Administrador | Bem coberto (integração e E2E). |
| Administrativo | Integração boa (não arquiva professor, não vê saúde, não convida). **Falta** E2E e rotas de API. |
| Professor (conta com perfil `professor`) | Integração boa (só vê o próprio cadastro, não lê alunos). **Falta** E2E: login, ir para `/professor`, `/admin` barrado. |
| Aluno e Responsável legal (perfis do modelo, sem painel) | Sem necessidade de teste hoje (sem acesso). Quando virarem portais, entram na matriz. |
| Isolamento entre academias | Só no banco. No E2E existe uma academia só, então vazamento de tela/cache entre academias não é testado (`obterSessao` pega a academia pelo `slug` do ambiente ou, se não achar, **a primeira da lista**: um usuário de duas academias vê a primeira sem aviso; caso não testado). |
| Menores e autorização | Regras no banco bem testadas; **tela do responsável** (`/cadastro/autorizacao/[token]`: link inválido, expirado, confirmado, CPF diferente) sem E2E. |
| Financeiro | Muito bem. Falta só conferir o conteúdo do PDF da prestação de contas (hoje só o status). |
| Importação por IA | Boa; falta amostra real (QA-13). |
| Exportações | Sensível (`campos=completo`) e 403 sem teste. XLSX/PDF só têm checagem de tipo. |

## 6. Suíte mínima de regressão e pipeline de CI (proposta)

**Suíte mínima (smoke), rodando em ~3 min, antes de todo commit:**
1. `lint` + `typecheck` (já existem).
2. `npm test` (2,8 s) e `npm run test:integracao` (16 s) inteiros: já são rápidos, rodar sempre.
3. **E2E de fumaça (novo recorte, ~3 min):** 1 login por papel (Admin, Administrativo, Professor) com `storageState`; tabela papel x tela x rota de API (exportar alunos, exportar sensível, prestação de contas, `/admin`, `/professor`); cadastro público adulto; aprovação; um lançamento financeiro. Marcar com `@fumaca` e rodar com `--grep @fumaca`.
4. Os 29 E2E completos (~14 min) rodam só no pipeline noturno e antes de cada tag.

**Pipeline sugerido (GitHub Actions; decisão do Daniel Tech Lead):**
- **A cada pull request:** Node 24, `npm ci`, `lint`, `typecheck`, `npm test`, subir Supabase local no runner (`supabase start`, imagem Docker), `npm run test:integracao`, `next build`, E2E `@fumaca` contra `next start`.
- **Toda noite e antes de tag:** E2E completo, axe nas telas (depois do QA-06) e, mensal, teste de mutação (Stryker) em `tem_permissao`, `_exigir` e nas regras de dinheiro.
- **Segredos:** só o Supabase local no runner (`.env.teste.local` gerado pelo próprio pipeline, chaves do `supabase status`). Nenhuma chave da nuvem, da Vercel ou do Gemini no CI. A proteção de URL local dos testes continua valendo.
- **Bloqueio:** proteção de branch exigindo o pipeline verde antes do merge para a `main`; a tag `vX.Y.Z` só depois.

## 7. Top 5 recomendações, em ordem de ataque

1. **Corrigir a busca (QA-01)** e cobrir com teste de integração (nomes com `'`, `.`, `-`, acento). Menor esforço e é o único bug real de uso que achei.
2. **Criar o CI (QA-02)** com o recorte de fumaça. Sem isso, o resto dos testes depende da memória de quem entrega.
3. **E2E e rotas de API por papel (QA-03, QA-12)**: 3 logins com `storageState`, tabela papel x ação, 403 em exportação sensível, `/admin` barrado para Professor.
4. **Testes de LGPD (QA-04, QA-09)**: anonimizar e arquivar, com quem pode e o que sobra; recusar anonimizar duas vezes.
5. **Rede de segurança de tela:** `error.tsx` e `not-found.tsx` (QA-05), axe nos 12 telas (QA-06) e E2E contra o build de produção (QA-07), em duas rodadas curtas.

## Veredito de qualidade (para a decisão de amanhã)

**Aprovado com ressalvas para continuar usando em v1.1.0.** Nenhum bug crítico encontrado. Há 1 alto (busca) e 4 pontos altos de cobertura (CI, papéis no servidor, LGPD). Nenhum deles perde dado hoje, mas todos deixam uma regressão passar sem alarme.

## O que explorei à mão e o que ficou de fora

- **Explorei (lendo o código e rodando contra o banco local):** busca de alunos com acento, apóstrofo, ponto e curinga; anonimização de menor; transição proibida depois de anonimizar; rotas de exportação; limites de requisição; cadastro público e link do responsável; importação por IA (guarda de ambiente e fluxo de falha).
- **Não explorei:** a interface no navegador com teclado, zoom 200% e rede lenta (sem axe e sem rodar o app como Professor); 10.000 alunos na lista e na exportação; duas abas editando o mesmo aluno (conflito de versão); fusos perto da meia-noite; Gemini real; upload de arquivo grande na Vercel (limite 4,5 MB).

## Para o Felipe aprender

1. **Teste de integração x E2E:** o de integração é como "chamar o cozinheiro direto e ver se ele serve só quem pode" (rápido, 16 s, 89 testes). O E2E é "uma pessoa de verdade sentada à mesa" (lento, 14 min, 29 testes). O CJJ tem muito do primeiro e pouco do segundo para papéis diferentes de Administrador.
2. **Teste que passa pelo motivo errado:** "anônimo não consegue ler alunos" que aceita qualquer erro é como confirmar que a porta está trancada porque ninguém conseguiu entrar, sem checar se a pessoa tentou a porta certa (QA-14).
3. **CI (integração contínua):** um robô do GitHub que roda os testes a cada alteração. Hoje o robô é você; num dia de pressa ele esquece (QA-02).
4. **axe:** ferramenta que lê a tela e acusa problemas de acessibilidade (contraste, campo sem nome). Pega mais ou menos metade; a outra metade é teste com teclado.
5. **Teste de mutação:** a ferramenta estraga o código de propósito (troca `>` por `>=`) e vê se algum teste percebe. Mutante que sobrevive = teste fraco.
