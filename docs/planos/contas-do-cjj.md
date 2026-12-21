# CJJ: plano técnico de "contas do CJJ" na importação financeira

> Atualizado em 2026-12-20 · Daniel Tech Lead · Status: **aprovada** pelo Felipe em 2026-12-20 ("Vamos fazer as correções 1.2.0"); implementada no ramo `feat/contas-do-cjj`; revisão final: **aprovado com ajustes** (ver "Situação da implementação")
> Baseado em: `src/modules/financeiro/importacao/leitor-ia.ts`, `leitura.ts`, `acoes.ts`; `src/modules/financeiro/componentes/modal-importacao.tsx` e `modal-historico-importacoes.tsx`; `supabase/migrations/20261215000013_financeiro_importacao.sql`, `..._000014_seguranca_escrita.sql`, `20261216000015_reenvio_pendencia_descartada.sql`; `tests/integracao/financeiro-importacao.test.ts`; `docs/ARCHITECTURE.md`, `docs/DATABASE.md`; relato do Felipe de 2026-12-20.
> Suposições: (1) o CJJ tem hoje uma conta só (C6, em nome de pessoa física); (2) o nome do Felipe está cadastrado em "Titular do CJJ" na nuvem `[Hipótese: não li o banco da nuvem; ver "Como confirmar"]`; (3) a versão atual é a 1.1.2 `[Fato: package.json, linha 3]`.

## Situação da implementação (revisão final, 2026-12-20)

| # | Tarefa | Situação |
|---|---|---|
| 1-2 | Pedro DBA: migration `20261220000016_financeiro_contas.sql` | Feita. Só no Supabase local; a nuvem espera o aval do Felipe |
| 3-4 | João Back: leitura da IA (`leitura.ts`, `leitor-ia.ts`) e ações (`acoes.ts`, `contas.ts`) | Feita |
| 5 | Thiago Front: `contas-cjj.tsx`, resumo e histórico, "Liberar para novo envio" | Feita, com o BUG-001 (abaixo) |
| 6 | Almeida QA | Pronto com ressalvas: 91 unitários, 109 de integração, 37/37 E2E |
| 7 | Marcos Security | Pode publicar: 1 achado médio (SEG-001) e 4 baixos (SEG-002 a SEG-005) |
| 8 | Daniel Tech Lead: revisão final | **Aprovado com ajustes.** Nada bloqueia o merge. Antes da tag e do deploy: versão 1.2.0 no `package.json`, BUG-001 corrigido e tipos regenerados da nuvem |
| 9 | Nuvem e deploy | Aguardam o aval do Felipe |

Conferido por mim no ramo, em 2026-12-20: `npm run typecheck` sem erro, `npm run lint` sem erro e `npm test` com 10 arquivos e 91 testes passando. Os testes de integração e o E2E são os números do Almeida QA: não rodei de novo.

**Antes do deploy da 1.2.0:**
1. **BUG-001:** o botão "Liberar para novo envio" espreme o histórico no celular (390 px). Thiago Front. O caso do Felipe usa exatamente essa tela.
2. `package.json` com `"version": "1.2.0"`. Hoje ainda está 1.1.2.
3. Aplicar a 0016 na nuvem (com aval), rodar `npm run db:tipos` (tipos oficiais da nuvem), `npm run typecheck`, fazer o commit e só então a tag `v1.2.0`.
4. Atualizar em `docs/DATABASE.md` o parágrafo "As 14 migrations estão..." depois de aplicar na nuvem.

**Para a 1.2.1:**
- **SEG-001 (médio):** a transferência entre contas do CJJ não deixa rastro por item (valor, data, contas). Não tem efeito hoje, porque com uma conta só não existe transferência interna. Precisa estar resolvido antes de cadastrar a segunda conta.
- **SEG-002:** a leitura direta de `financeiro_contas` devolve a conta inteira a quem tem `financeiro.ver`. Hoje só o Administrador tem essa permissão.
- **SEG-003:** `descricao` e `identificador` sem máscara nas pendências.
- **SEG-004:** uma consulta roda antes da checagem de permissão.
- **SEG-005:** aviso de LGPD na tela das contas.
- **BUG-002:** formulário de login sem `method="post"`. Os campos não têm `name`, então um envio antes de a página carregar não manda a senha na URL. Por isso fica como L.
- **Revisão de código:** XP com o código errado, "X" no fim da conta, linha de contas na etapa "escolher" e lista de contas desatualizada depois de "Cancelar". Detalhes no relatório da revisão.
- **Almeida QA:** um E2E contra o `next build` antes de cada deploy e testes de acessibilidade com `@axe-core/playwright`.

## Resumo

1. **O problema:** a importação decide "de que lado está o CJJ" só pelo **nome**. Quando a conta do CJJ está no nome de uma pessoa, qualquer Pix dessa pessoa para o CJJ (aporte) ou do CJJ para ela (reembolso) é classificado errado, e em silêncio.
2. **A solução:** cadastrar as **contas do CJJ** (banco + agência + conta) e fazer a IA ler agência e conta dos dois lados. A conta passa a ser o critério principal; o nome vira reserva; e "mesmo nome dos dois lados" sem prova pela conta vira **pendência**, nunca "ignorado".
3. **Tamanho total: M** (cerca de 4 a 5 dias de trabalho com IA). Versão **1.2.0**.

## 1. Diagnóstico (conferido no código)

O diagnóstico preliminar está **certo**, com dois acréscimos.

**1.1 A IA não lê agência nem conta.** `[Fato: leitor-ia.ts, linhas 63-64 e 72]` O formato pedido tem `pagador`, `recebedor`, `banco_origem` e `banco_destino`, e nada de agência ou conta. A validação com Zod também não tem esses campos `[Fato: leitura.ts, linhas 9-25 e 102-118]`.

**1.2 O lado do CJJ é decidido só pelo nome.** `[Fato: 20261215000013_financeiro_importacao.sql]`
- `_financeiro_eh_titular` compara o nome normalizado com a lista `financeiro_titulares` (linhas 245-256).
- Em comprovante (linhas 392-394): se o pagador **e** o recebedor batem com o titular, a linha é **ignorada** como "transferência entre contas próprias". Não vira lançamento nem pendência.
- Em extrato (linhas 385 e 389): crédito cujo pagador é o titular também é ignorado.
- Se o nome não estiver na lista: pendência "titular não encontrado" (linha 412).
- As migrations 0014 e 0015 **não alteraram** `financeiro_importacao_processar` `[Fato: grep nas duas; a 0015 só reescreve financeiro_pendencia_resolver]`.
- Esse comportamento é **intencional e testado**: o teste "ignora transferência entre contas próprias" manda exatamente `pagador: TITULAR, recebedor: TITULAR` e espera `ignoradas: 1` `[Fato: tests/integracao/financeiro-importacao.test.ts, linhas 116-127]`. Ou seja, o caso do Felipe foi tratado como regra, não por acidente.

**1.3 Acréscimo: o erro é silencioso.** Com a linha ignorada e sem pendência, `mensagemConclusao` mostra "Nenhuma movimentação nova para cadastrar" `[Fato: leitura.ts, linhas 164-165]`. O histórico mostra "0 cadastrada(s) · 0 pendência(s) · 1 ignorada(s)" `[Fato: modal-historico-importacoes.tsx, linha 195]`. Nada diz **por que** foi ignorado.

**1.4 Acréscimo: o arquivo fica preso.** O índice `financeiro_imp_docs_hash` recusa o mesmo sha256 enquanto o documento está `processado` (linhas 76-77), e o reenvio aparece como "Arquivo já importado antes (ignorado)" `[Fato: modal-historico-importacoes.tsx, linha 197]`. A saída criada na 0015 (descartar a pendência libera o reenvio) **só funciona quando existe pendência**. Um documento só com linhas ignoradas não tem pendência para descartar, então não tem saída pela tela.

**Como confirmar qual dos dois casos aconteceu** (só leitura, pela tela, sem tocar no banco): abrir **Financeiro > Histórico de importações**.
- Se o documento mostrar "1 ignorada(s)" e não houver pendência: foi o caso "contas próprias" (o mais provável).
- Se aparecer uma pendência "titular não encontrado" com R$ 100,00: o nome dele não está na lista, e a tela já oferece "Registrar entrada".

## 2. A solução

### 2.1 Regra nova de decisão (o coração da mudança)

Para cada movimentação, a função descobre o lado do CJJ nesta ordem:

| Passo | Sinal | Resultado |
|---|---|---|
| 1 | **Conta** do recebedor bate com uma conta do CJJ, e a do pagador não | **entrada** (nome = pagador) |
| 2 | **Conta** do pagador bate com uma conta do CJJ, e a do recebedor não | **saída** (nome = recebedor) |
| 3 | As **duas contas** batem com contas do CJJ (contas diferentes) | **transferência entre contas do CJJ**: não muda o saldo, mas aparece no resumo com esse nome (não "ignorada" genérica) |
| 4 | Nenhuma conta legível ou cadastrada: usa o **nome** como hoje (reserva) | entrada ou saída pelo nome |
| 5 | Pelo nome, os **dois lados** são titulares, e as contas não provam nada | **pendência**: "Pix entre contas com o mesmo nome. Confirme se é aporte, retirada ou transferência entre contas do CJJ." |

`[Decisão técnica]` O passo 5 troca "ignorar em silêncio" por "perguntar". Ignorar dinheiro que entrou é o erro mais caro numa prestação de contas; uma pendência a mais custa um clique.

No caso de referência (um aporte de pessoa física para a conta do CJJ): recebedor C6, agência 0001, conta 87654321 = conta do CJJ; pagador XP, conta 1234567 = não é do CJJ. Passo 1: **entrada de R$ 100,00 em nome de JOSE CARLOS DA SILVA.**

### 2.2 Como comparar contas (com tolerância)

Tudo é feito numa função do banco, `_financeiro_conta_do_cjj(banco, agencia, conta)`, que devolve `confirmada`, `provavel` ou `nao`.

- **Normalização:** guardar e comparar só os dígitos, sem zeros à esquerda. O dígito verificador é tolerado: "87654321" bate com "8765432-1" e com "87654321-X", porque se compara com e sem o último dígito.
- **Banco:** bancos digitais quase todos usam a agência **0001** (no caso real, XP e C6 têm 0001). Então agência sozinha não serve: **o banco precisa conferir.** A comparação é pelo código do banco (3 dígitos, ex.: 336) quando a IA ler, ou pelo nome normalizado ("C6", "Banco C6 S.A.", "C6 Bank") contra os apelidos cadastrados.
- **Confirmada:** conta igual e banco igual. A agência, se legível, também precisa ser igual.
- **Contas mascaradas** (ex.: "****4321"): se os dígitos visíveis batem com o final de **uma única** conta do CJJ **e** o banco confere, resultado `provavel`. Um lado `provavel` e o outro claramente fora do CJJ: lança. Os dois lados `provavel`, ou banco ilegível com conta mascarada: **pendência**. `[Decisão técnica]` Máscara sem banco é pouca prova para mexer no saldo.
- **Banco ilegível e conta completa igual:** `provavel`. Mesma regra acima.

### 2.3 Extratos

No extrato, a conta que importa é a **do próprio extrato** (cabeçalho), não a de cada linha.
- A IA passa a devolver `conta_extrato: { banco, banco_codigo, agencia, conta }`.
- Se essa conta bate com uma conta do CJJ, o extrato é do CJJ, **seja qual for o nome do titular**. Isso resolve o extrato da conta C6 em nome do Felipe.
- Se a conta do extrato não for legível: usa o nome do titular como hoje (reserva).
- **Crédito no extrato do CJJ vindo do próprio titular (o mesmo bug, na versão extrato, linha 385):**
  - se a linha mostra a conta de origem e ela é do CJJ: transferência entre contas do CJJ;
  - se não mostra e o CJJ tem **uma conta só** cadastrada: é **entrada** (só pode ter vindo de fora);
  - se não mostra e o CJJ tem **mais de uma conta**: pendência (pode ser transferência interna).
- O mesmo vale, espelhado, para o débito.
- A regra `financeiro_conta_exclusiva` continua valendo como hoje.

### 2.4 Compatibilidade

- `financeiro_titulares` **continua existindo** e continua obrigatório para importar (a IA às vezes não lê conta). Ninguém precisa reconfigurar nada para continuar funcionando.
- Sem contas cadastradas, o comportamento é o de hoje, com **uma diferença**: o caso "mesmo nome dos dois lados" vira pendência (passo 5) em vez de ignorado. O teste da linha 116 muda junto.
- Documentos já processados não são relidos automaticamente.
- As movimentações **não** passam a guardar agência ou conta da outra pessoa (ver 2.6).

### 2.5 Tela de configuração

A etapa "Configurar" do modal de importação (`modal-importacao.tsx`, componente `Configurar`, linhas 337-400) ganha uma seção **"Contas do CJJ"**: uma lista com banco, agência, conta e apelido (ex.: "C6 principal"), com botões para adicionar e desativar, no máximo 10 contas.
- Reaproveitar `Campo`, `Input`, `Button` e o padrão de lista com ação que já existe nas configurações. Nada de cor escrita à mão: só os tokens de `globals.css`.
- O texto de ajuda passa a dizer que o nome é usado só quando o comprovante não mostra a conta.
- A linha "Titular do CJJ: ..." da etapa "escolher" (linha 190) passa a mostrar também "Contas: C6 ••4321".
- Sem conta cadastrada: um aviso discreto, "Cadastre a conta do CJJ para reconhecer aportes e reembolsos com mais segurança." Não bloqueia.

### 2.6 Privacidade e segurança (para o Marcos Security revisar)

- A conta do CJJ em nome de pessoa física é **dado pessoal** do titular (LGPD). Guardar o mínimo, ler só com `financeiro.ver` e gravar só com `financeiro.importar`, por função auditada. O log de auditoria guarda **o banco e os 4 últimos dígitos**, não o número inteiro.
- As contas **dos contribuintes** lidas pela IA servem só para decidir. **Não** vão para `financeiro_movimentacoes`. Em `financeiro_pendencias.dados`, que hoje guarda o item inteiro (linhas 420 e 460), entram **mascaradas** (só os 4 últimos dígitos).
- Nunca aparecem no PDF da prestação de contas nem na listagem.
- O prompt continua dizendo "nunca invente; se não estiver legível, null". Conta inventada pela IA seria o pior caso, e a regra de banco obrigatório mais a pendência no caso `provavel` são a rede de proteção.

## 3. Como recuperar o Pix de R$ 100,00

| Opção | Como | Prós | Contras |
|---|---|---|---|
| **A. Lançar à mão agora** (recomendada) | Felipe abre "Nova entrada": R$ 100,00, 10/12/2026, Pix, nome JOSE CARLOS DA SILVA, e anexa o mesmo comprovante | Resolve hoje, sem código, sem tocar no banco, com trilha de auditoria normal | Fica com `origem = manual` e sem o identificador do Pix (e2e) |
| B. Reler o documento já guardado | Ação nova "Reler com as regras atuais" para documentos sem lançamento | Corrige este e outros casos antigos | Mais código e mais uma chamada paga à IA; só depois da 1.2.0 |
| C. Liberar o reenvio pelo banco | `update` manual no documento, na nuvem | Rápido | Escrita manual na nuvem, sem tela, sem auditoria: **não recomendado** |

**Recomendação:** opção A, agora.
- Se o histórico mostrar uma **pendência** com esse Pix: usar "Registrar entrada" na própria pendência, que já liga o comprovante `[Fato: modal-historico-importacoes.tsx, linhas 159 e 226]`.
- Se mostrar só "1 ignorada(s)": usar "Nova entrada" e anexar o arquivo.
- Depois **não** reenviar esse arquivo. Se alguém reenviar após a 1.2.0, a regra de "possível duplicidade" (mesmo valor, data e nome, com hora ausente no lançamento manual) manda para pendência em vez de duplicar `[Fato: 0013, linhas 452-463]`.

Para não repetir o "arquivo preso", a 1.2.0 também estende a regra da 0015: documento **sem nenhum lançamento e sem pendência aberta ou resolvida** (só ignoradas) ganha no histórico o botão **"Liberar para novo envio"**. Custa P e fecha o buraco do item 1.4 sem precisar da opção B. A opção B fica como sugestão futura.

## Modelo de dados inicial (para o Pedro DBA revisar)

```
financeiro_contas
  id uuid pk
  academia_id uuid not null -> academias (on delete restrict)
  apelido text (1..60)               ex.: "C6 principal"
  banco_nome text (2..120)           como o Felipe digitou
  banco_codigo text null (^\d{3}$)   código COMPE, se souber
  agencia text (^\d{1,6}$)           só dígitos
  conta text (^\d{3,20}$)            só dígitos, com o dígito verificador se houver
  ativa boolean default true
  criado_por, criado_em, atualizado_em
  unique (academia_id, banco_codigo/banco_nome normalizado, agencia, conta)
  no máximo 10 ativas por academia (checado na função)
```

- RLS: `select` com `tem_permissao(academia_id, 'financeiro.ver')`; nenhuma escrita direta (padrão da 0014).
- Funções `security definer`, `search_path = ''`: `financeiro_conta_salvar`, `financeiro_conta_desativar` (exigem `financeiro.importar`, auditadas com os dígitos mascarados) e `_financeiro_conta_do_cjj` (interna, sem `grant`).
- `financeiro_importacao_documentos` ganha `transferencias_internas int default 0`, para o resumo deixar de chamar isso de "ignorada".
- Desativar em vez de apagar: um documento antigo pode ter sido decidido por aquela conta.

## Contratos

**Leitura da IA** (`leitura.ts` e `INSTRUCOES` em `leitor-ia.ts`), campos novos e todos opcionais (`null` se não legível):
- no topo: `conta_extrato: { banco, banco_codigo, agencia, conta } | null`;
- por movimentação: `banco_codigo_origem`, `agencia_origem`, `conta_origem`, `banco_codigo_destino`, `agencia_destino`, `conta_destino`.
- Zod: `agencia` e `conta` ficam só com dígitos e com `*` ou `x` de máscara (até 20 caracteres); `banco_codigo` precisa ser `^\d{3}$`, senão vira `null`. Uma conta toda mascarada vira `null`.

**Server Actions** (`acoes.ts`, todas com `exigirPermissao` e Zod):
- `estadoImportacao()` passa a devolver também `contas: { id, apelido, banco, agenciaMascarada, contaMascarada }[]`.
- `salvarContaCjj(entrada)`: devolve `{ ok: true, dados: { id } }` ou `{ ok: false, erro }`. Erros: "Conta já cadastrada.", "No máximo 10 contas.", "Banco, agência e conta são obrigatórios."
- `desativarContaCjj(id)`.
- `liberarDocumentoParaReenvio(documentoId)`: erro "Este documento gerou lançamentos ou pendências e não pode ser reenviado." quando não se aplica.

**RPC** `financeiro_importacao_processar`: mesma assinatura (sem quebrar o servidor atual). O retorno ganha `transferencias_internas`.

## Tarefas

| # | Responsável | O que fazer | Depende de | Pronto quando |
|---|---|---|---|---|
| 1 | Pedro DBA | Migration `..._financeiro_contas.sql`: tabela, RLS, funções salvar/desativar, `_financeiro_conta_do_cjj` com normalização e tolerância do dígito, coluna `transferencias_internas` | - | `npx supabase migration up` no **local** aplica sem erro; teste de RLS mostra que `authenticated` não grava direto e que outra academia não lê |
| 2 | Pedro DBA | Na mesma migration: nova versão de `financeiro_importacao_processar` com a regra 2.1 e 2.3, dados de contrapartes mascarados nas pendências, e a nova `financeiro_documento_liberar` (só para documento sem lançamento e sem pendência não descartada) | 1 | Os casos 1 a 12 do Almeida QA passam no Supabase local |
| 3 | João Back | `leitura.ts` e `INSTRUCOES`: campos novos, Zod, ajuste do modo simulado (`CJJ-LEITURA`) | - | Testes unitários: conta com hífen, com máscara, com letras, ausente, e banco com código inválido viram o valor certo ou `null` |
| 4 | João Back | `acoes.ts`: `estadoImportacao` com contas, `salvarContaCjj`, `desativarContaCjj`, `liberarDocumentoParaReenvio`; regenerar os tipos com `db:tipos:local` | 1, 2 | `npm run typecheck` e `npm run lint` limpos, sem `any`; erros com mensagem em português |
| 5 | Thiago Front | Seção "Contas do CJJ" no `Configurar`, linha de contas na etapa "escolher", aviso sem conta, "transferência entre contas do CJJ" no resumo e no histórico, botão "Liberar para novo envio" | 4 | Conferido em notebook, tablet (800×1334) e celular, nos temas claro e escuro; só tokens de cor; navegável por teclado |
| 6 | Almeida QA | Casos de integração (lista abaixo), atualizar o teste da linha 116, um E2E de configurar a conta e importar o comprovante simulado do caso real | 2, 3 (E2E: 5) | `npm test`, `npm run test:integracao` e `npm run test:e2e` verdes |
| 7 | Marcos Security | Revisar: mascaramento no log e nas pendências, RLS e grants da tabela nova, prompt (injeção de texto pelo documento), nada de conta no PDF | 2, 4 | Parecer sem achado C ou G aberto |
| 8 | Daniel Tech Lead | Revisão de código, `DATABASE.md` e `ARCHITECTURE.md` atualizados, CHANGELOG, versão 1.2.0 | 5, 6, 7 | Bateria completa do `CLAUDE.md` verde, rodada de verdade |
| 9 | Felipe (orquestração com OK) | Aplicar a migration na nuvem e publicar | 8 | Aval explícito do Felipe registrado |

## Ordem de execução

- **Frente 1 (banco):** 1 → 2.
- **Frente 2 (servidor):** 3 em paralelo com 1 e 2; depois a 4.
- Depois, em sequência: 5 → 6 (o E2E) → 7 → 8 → 9.
- A recuperação do R$ 100,00 (opção A) **não espera nada disso**: o Felipe faz hoje.

## Estratégia de testes (o que é crítico, para o Almeida QA detalhar)

Integração no Supabase local (`tests/integracao/financeiro-importacao.test.ts`), com uma conta do CJJ "Banco C6, 0001, 87654321" e titular "Jose Carlos da Silva" (dado fictício do caso de referência: um aporte de pessoa física para a conta do CJJ):

1. **O caso de referência:** pagador com o mesmo nome, XP, 0001, 1234567; recebedor com o mesmo nome, C6, 0001, 87654321; R$ 100,00; 2026-12-10 15:58; concluída. Esperado: **1 entrada de 100.00**, `nome_pessoa` = pagador.
2. O inverso (C6 do CJJ para a XP): 1 saída.
3. As duas contas são do CJJ (duas cadastradas): 0 lançamentos e `transferencias_internas = 1`, saldo igual.
4. Mesmo nome dos dois lados e sem conta legível: **pendência**, não ignorado.
5. Conta mascarada "****4321" e banco C6: entrada. Mascarada sem banco: pendência.
6. Mesma agência 0001 e mesmo número de conta, mas outro banco: **não** é do CJJ.
7. Conta com dígito ("8765432-1"): bate.
8. Extrato com `conta_extrato` do CJJ e titular com outro nome: tratado como extrato do CJJ.
9. Extrato do CJJ com crédito do próprio titular, com uma conta só: entrada; com duas contas: pendência.
10. Sem contas cadastradas: entrada e saída normais pelo nome continuam funcionando (regressão).
11. Pendência não guarda conta completa de contraparte (só os 4 últimos dígitos).
12. `financeiro_documento_liberar`: libera só o documento sem lançamento e sem pendência; recusa o resto; e outra academia ou quem não tem permissão recebe 42501.

Unitários: normalização de agência e conta em `leitura.ts`. E2E: configurar a conta e importar o comprovante simulado do caso 1.

## Riscos e decisões em aberto

- **Técnico:** a IA pode ler a conta errado (troca de dígito). Mitigação: o banco precisa conferir, o caso `provavel` vira pendência, e o nome continua como reserva. **Médio.**
- **Negócio:** mais pendências no começo (o passo 5 deixa de ignorar). É o comportamento desejado, mas o Felipe vai ver mais itens para decidir. **Baixo.**
- **Conformidade (LGPD):** passamos a ler contas de contribuintes. Mitigação: não guardar, mascarar nas pendências e manter o Gemini no plano pago (já está no `leitor-ia.ts`). **Médio**, por isso a tarefa 7.
- **Fornecedor:** custo da IA praticamente igual (só alguns campos a mais na resposta).
- **Evolução:** um sinal extra possível é o EndToEndId do Pix, cujos 8 primeiros dígitos depois do "E" identificam a instituição do **pagador** `[Hipótese: conferir na documentação do Bacen antes de usar]`. Fica fora desta versão.
- **Em aberto:** a conta exclusiva vale para todas as contas (como hoje) ou por conta? Proposta: global, até existir uma segunda conta.

## Versão

**1.2.0** (recurso novo, número do meio). Tag anotada `v1.2.0` e `package.json` igual, conforme o `CLAUDE.md`.

## Revisão (as 7 perguntas)

1. **Um engenheiro exigente aprovaria?** Sim. A regra fica no banco, numa transação, como já é; nada de dado de terceiro guardado; teste para o caso real.
2. **Dá para simplificar?** Cortei a opção B (reler com a IA) e a conta exclusiva por conta. Mantive "liberar para novo envio" porque fecha um buraco real e custa P.
3. **Tarefas com responsável, dependência e pronto?** Sim, as 9.
4. **Padrão sênior e separação por academia?** `academia_id` em tudo, RLS só de leitura, escrita por função com `_exigir`, sem `any`, erros tratados.
5. **Moldes e tokens?** O projeto não tem `moldes.md` da Sofia UX; a tela reaproveita os componentes atuais e os tokens de `globals.css`.
6. **Afirmei algo sem ler ou rodar?** O que aconteceu na nuvem com este documento está marcado `[Hipótese]`, porque não li o banco da nuvem. Rodei só os testes unitários (abaixo).
7. **"Para o Felipe aprender" curta?** Sim, 4 conceitos.

## O que foi rodado

- `npx vitest run tests/unidade/financeiro-importacao.test.ts tests/unidade/leitor-ia.test.ts`: **2 arquivos, 15 testes, todos passaram** (2026-12-20). Mostra só que a base atual está estável; não testa o caso novo.
- Não rodei os testes de integração, o E2E nem o build. Não consultei o banco da nuvem.

## Para o Felipe aprender

- **Chave de identificação (identificador natural):** o dado que identifica algo sem ambiguidade. Nome é fraco (duas contas suas têm o mesmo nome); banco + agência + conta é forte. Foi exatamente o que faltou no seu Pix de R$ 100.
- **Falha silenciosa:** quando o sistema erra sem avisar. "Ignorada" sem motivo é pior que um erro, porque você nem sabe que precisa olhar. A correção troca isso por pendência.
- **Idempotência por hash (sha256):** a "impressão digital" do arquivo impede importar duas vezes. É boa, mas precisa de uma saída controlada ("Liberar para novo envio") para os casos em que a primeira leitura estava errada.
- **Minimização de dados (LGPD):** usar um dado para decidir não obriga a guardá-lo. A conta do contribuinte serve para saber que é entrada e depois é descartada, ou fica só com 4 dígitos.

## Sugestões para o Eduardo PS

- A opção B (reler documentos antigos com as regras novas) pode virar um item futuro se aparecerem outros casos antigos.

## Perguntas para o Felipe

1. Você aprova trocar "ignorar em silêncio" por "pendência" quando o nome é igual dos dois lados?
2. O CJJ tem, ou vai ter, uma segunda conta (por exemplo, uma conta PJ)? Isso muda a regra do extrato (item 2.3).
3. Pode lançar o R$ 100,00 à mão hoje (opção A)?

## Fontes

Código e migrations do repositório listados no cabeçalho. Nenhuma fonte externa consultada.
