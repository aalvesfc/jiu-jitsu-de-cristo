# CJJ: plano para reduzir o consumo de CPU na Vercel

> Atualizado em 2026-12-21 · Daniel Tech Lead · Status: **proposta** (aguarda o OK do Felipe)
> Baseado em: código da `main` (v1.2.0) lido nesta tarefa; documentação da Vercel lida em 2026-12-21 (links em "Fontes").
> Suposições: o CJJ tem poucos usuários (uma academia, poucos admins e professores); o painel da Vercel ainda não foi consultado, então nenhum número de consumo real aparece aqui.

## Resumo

- **O que aconteceu** `[Fato, tarefa]`: em 21/12/2026 a conta Hobby (8 projetos) foi pausada por passar do limite de "Fluid Active CPU". O Felipe assinou o Pro.
- **Conclusão principal:** pelo código, a importação do CJJ **dificilmente explica sozinha** o estouro. A espera pelo Gemini (até 270 s) **não conta como CPU ativa**. O que de fato gasta CPU é a redução de foto com `sharp`, e isso custa frações de segundo por arquivo. O limite do Hobby é de 4 horas de CPU por mês, somando todos os projetos. **A causa precisa ser confirmada no painel antes de qualquer mudança grande** (passo a passo na seção 3).
- **Tamanho das melhorias no CJJ:** P (até 2 dias com IA). Dá para fazer agora, mas o primeiro passo é medir.

## 1. Onde o CJJ gasta CPU ativa

### A regra da Vercel (com fonte)

`[Observado]` Em https://vercel.com/docs/functions/usage-and-pricing (lida em 2026-12-21, página atualizada em 2026-12-16):

- *"Time spent waiting for a database query or an AI model response doesn't count toward Active CPU."* Exemplo da própria página: 100 ms processando mais 400 ms esperando o banco contam só os **100 ms**.
- *"If your code waits for I/O, Active CPU billing pauses but Provisioned Memory billing continues."* A espera custa **memória provisionada** (GB-hora), não CPU.
- *"Active CPU includes Routing Middleware"*: o `proxy.ts` conta como CPU.
- O código que roda depois da resposta (`after()`, `waitUntil()`) também conta.
- Limites do Hobby: **4 h de Active CPU**, 360 GB-h de memória e 1 milhão de invocações por mês. No Pro não há franquia: tudo é cobrado por uso e abatido do crédito mensal. Em `pdx1`, a região do CJJ (`vercel.json`), o preço é **US$ 0,128 por hora de CPU** e US$ 0,0106 por GB-hora.

**Tradução:** as 4 tentativas de 90 s ao Gemini quase não gastam CPU. O relógio de CPU só anda quando o servidor está calculando alguma coisa.

### O ranking (do mais pesado por requisição para o mais leve)

| # | Onde | O que gasta CPU | Frequência | Evidência |
|---|---|---|---|---|
| 1 | Importação: `prepararParaLeitura` | O `sharp` decodifica a foto, gira, redimensiona para 2048 px e codifica um JPEG. Roda sempre que a foto passa de 1,5 MB **ou** de 2048 px de lado, ou seja, em quase toda foto de celular. | Uma vez por foto importada | `[Fato]` `src/modules/financeiro/importacao/leitor-ia.ts:100-110` (limites nas linhas 42-43) |
| 1b | O mesmo fluxo, no navegador | O navegador só reduz fotos **acima de 4 MB**, e para 2560 px. Uma foto de 3 MB e 4000 px chega inteira, e o servidor faz o trabalho. Fotos acima de 4 MB são reduzidas duas vezes (2560 px no navegador e 2048 px no servidor). | Por foto | `[Fato]` `src/lib/arquivos/preparar-envio.ts:9-10,41` |
| 2 | Geração do PDF da prestação de contas | O `jsPDF` e o `autoTable` montam o PDF. O `sharp` converte a logo, mas só na primeira vez de cada instância, porque o resultado fica guardado (`logoCache`). | Rara (sob pedido) | `[Fato]` `src/modules/financeiro/relatorio.ts:31-47`, `src/app/api/financeiro/prestacao/route.ts:42` |
| 3 | Exportação de alunos e professores (XLSX, PDF, CSV) | `exceljs` e `jsPDF` | Rara | `[Fato]` `src/lib/exportacao/tabela.ts:2-4` |
| 4 | Preparo do envio ao Gemini | Converte o arquivo para base64 e monta o JSON **a cada tentativa** (até 4 vezes), e ainda calcula o `sha256`. São dezenas de ms por documento `[Hipótese]`. | Por documento | `[Fato]` `leitor-ia.ts:120-121`, `importacao/acoes.ts:198` |
| 5 | Renderização das páginas do painel | Todo o `/admin` e o `/professor` são dinâmicos (`force-dynamic`), então cada navegação e cada prefetch rodam a função. | A mais frequente, mas leve | `[Fato]` `src/app/admin/layout.tsx:5`, `src/app/professor/layout.tsx:7`; `next.config.ts` (Cache Components desligado) |
| 6 | Middleware (`proxy.ts`) | Renova a sessão e valida o token (`getClaims`). O `matcher` já cobre só `/admin`, `/professor`, `/login` e `/redefinir-senha`, então o site público não passa por ele. | Por requisição do painel | `[Fato]` `src/proxy.ts:8-10`, `src/lib/supabase/proxy.ts:27` |
| 7 | Espera pelo Gemini (até 270 s) | **Quase nada de CPU.** Gasta memória provisionada. | Por documento | `[Observado]` documentação acima; `leitor-ia.ts:35-38,169-180` |

Fora da Vercel, e portanto sem custo de CPU: o backup roda no GitHub Actions (`.github/workflows/backup.yml:27`, `runs-on: ubuntu-latest`) `[Fato]`.

### A conta de ordem de grandeza

São estimativas `[Hipótese]`, a medir no painel:

- 4 h equivalem a 14.400 s de CPU no mês, somando os 8 projetos.
- Se o `sharp` gastar entre 0,3 s e 1 s por foto de 12 megapixels, seriam necessárias **de 14 mil a 48 mil fotos** para chegar a 4 h. Uma tarde de comprovantes tem dezenas de fotos, talvez uma centena.
- Se cada página do painel gastar 50 a 150 ms de CPU, seriam **de 100 mil a 290 mil** visualizações.

**Conclusão:** a importação foi provavelmente a gota d'água num mês já perto do limite, e não o balde. A suspeita principal passa a ser um projeto com mais tráfego (o MissionHub, com clientes), robôs batendo numa rota dinâmica, ou alguma coisa em laço. Isso só se confirma pelo painel.

## 2. Propostas de redução

| # | Proposta | Ganho estimado | Esforço | Recomendação |
|---|---|---|---|---|
| A | **Reduzir a foto no navegador antes do envio**, com os mesmos parâmetros do servidor: reduzir sempre que passar de 1,5 MB ou de 2048 px, para 2048 px em JPEG com qualidade 0,85. O `sharp` do servidor fica só como rede de segurança e quase nunca roda. Fotos HEIC continuam indo como estão (o servidor já não mexe nelas). | Tira o maior consumo de CPU do CJJ (item 1 do ranking) `[Hipótese: de 80% a 95% da CPU da importação]`. De quebra, o envio fica menor e mais rápido no 4G. | P (meio dia) | **Fazer.** |
| B | **Montar o corpo do pedido ao Gemini uma vez só** (o base64 calculado antes do laço), em vez de repetir a cada tentativa. | Pequeno: dezenas de ms por documento que falha. | P (1 h) | Fazer junto com a A. |
| C | **Encurtar as tentativas:** 3 tentativas e prazo de 180 s (`maxDuration` de 200 s). | Não muda a CPU. Reduz a memória provisionada no pior caso em cerca de 1/3. | P | Opcional. Só vale se o painel mostrar memória alta. Tem custo: mais falhas em pico do Gemini, e foram os picos de 15 e 16/12 que levaram ao desenho atual. |
| D | **Enviar o arquivo direto do navegador para o Supabase Storage** (URL de envio assinada), e a função só recebe o caminho. | Reduz bytes e memória na função. A CPU cai pouco. | M | Depois, se o painel mostrar transferência ou memória altas. |
| E | **Reduzir o prefetch** de links do painel pouco usados (`prefetch={false}`). | Menos invocações e menos CPU de renderização. | P | Só depois de medir no Observability. Hoje não há evidência. |
| F | **Mover a leitura para uma fila ou uma Supabase Edge Function.** | Quase nenhum na CPU da Vercel, porque a espera já não conta. | G | **Não fazer agora.** É complexidade sem motivo medido (ver "simples primeiro"). Reavaliar só se o volume de importação crescer muito. |
| G | **Não mudar a região para `gru1` (São Paulo).** | `gru1` custa US$ 0,221 por hora de CPU contra US$ 0,128 em `pdx1` `[Observado]`. | n/a | Manter `pdx1`. |

O middleware (item 6) já está enxuto. Não proponho mudança sem medição.

## 3. Como ver o consumo por projeto e que limite de gasto colocar

### Ver o consumo (no painel, sem instalar nada)

`[Observado]` Fontes: https://vercel.com/docs/pricing/manage-and-optimize-usage e a página de preços acima.

1. Entre em vercel.com, escolha o time no seletor de times (canto superior esquerdo) e abra **Usage** na barra lateral.
2. Em **Time Range**, escolha o ciclo de cobrança anterior ou **Last 30 Days**.
3. Em **Add Filter → Product**, escolha **Functions** (ou a linha de Fluid Active CPU).
4. Em **Group By**, escolha **Project**. A tabela mostra quanto de CPU ativa cada projeto gastou. Ordene pela coluna de uso.
5. Mude o gráfico para **Daily** e procure o dia do pico: foi em 20/12 (o dia da importação) ou o consumo veio crescendo o mês todo?
6. No projeto campeão, abra **Observability → Functions**, filtre por **Production** e ordene por **Active CPU**. Divida a CPU de cada rota pelo número de invocações:
   - se as invocações dispararam, é tráfego (robôs, prefetch, laço);
   - se a CPU por invocação subiu, é trabalho pesado.

   Sem o Observability Plus, o Pro só guarda **1 dia**, então faça isso logo.
7. A CPU do middleware não aparece na aba Functions, só no total do **Usage**. Se o total do Usage for bem maior que a soma das rotas, o middleware é suspeito.
8. Alternativa pela linha de comando (a orquestração faz, com o OK do Felipe): `vercel billing usage --since 30d --group-by project`.

### Limite de gasto (Spend Management)

`[Observado]` Em https://vercel.com/docs/spend-management:

- No Pro, o **orçamento do time conta só o que passar do crédito mensal** (US$ 20).
- O orçamento padrão de um time Pro novo é de **US$ 200, só com aviso, sem pausar**.
- Os avisos saem com 50%, 75% e 100% do orçamento. A conferência é feita a cada poucos minutos, não em tempo real.
- Pausar derruba **todos** os projetos do time, inclusive o MissionHub.

**Recomendação** `[Decisão técnica]`: Settings → Billing → Spend Management → **Add Budget**:

1. **Orçamento do time: US$ 20 acima do crédito**, ou seja, até cerca de US$ 40 por mês no total, **sem pausar** e com aviso por e-mail e SMS. O motivo: o problema de hoje foi justamente a pausa derrubar o cliente pagante. Um alerta cedo resolve, e o teto financeiro fica baixo.
2. **Orçamento por projeto, com "Pause production", só nos projetos experimentais** (os que não são o MissionHub nem o CJJ), com US$ 5 cada. Assim um projeto de teste fora de controle se desliga sozinho sem levar os outros junto. Lembre que o orçamento de projeto conta **inclusive** o uso coberto pelo crédito.
3. **Nunca** coloque pausa automática no MissionHub.

**Alternativa:** um orçamento de time de US$ 50 **com pausa**. É um teto rígido, mas, se for atingido, repete o problema de hoje.

## 4. Outros projetos em `S:\SO\projetos\`

Só existem duas pastas: `jiu-jitsu-de-cristo` e `missionhub`. Dentro de `missionhub` há **apenas o `webinar`** `[Fato, ls]`.

- **`missionhub/webinar`**: Next.js 16.3.4. A página é `'use client'` e estática. O `setInterval` em `app/page.tsx:43` só troca slides no navegador e não chama o servidor. Há uma rota (`app/api/inscricao/route.ts`, com 74 linhas) que grava no Supabase e envia e-mail pelo Resend: é espera de rede, com pouca CPU. Não tem middleware. **Suspeita baixa.**
- **O aplicativo principal do MissionHub e os outros 6 projetos da Vercel não estão nessa pasta.** Não dá para avaliar pelo código `[Hipótese: o MissionHub, por ter clientes e mais tráfego, é o candidato mais provável]`. O painel (seção 3) responde isso em 5 minutos.

## Tarefas

| # | Responsável | O que fazer | Depende de | Pronto quando |
|---|---|---|---|---|
| 1 | Felipe, com o Daniel Tech Lead | Seguir a seção 3 e anotar a CPU por projeto e por dia. Para o projeto campeão, anotar as 5 rotas com mais CPU. | Nada | Existe uma tabela "projeto × CPU" do último ciclo neste arquivo ou no diário |
| 2 | Felipe | Criar os orçamentos da seção 3 | Nada | O Spend Management mostra o orçamento do time (sem pausa) e os orçamentos dos projetos experimentais (com pausa) |
| 3 | Thiago Front | Em `preparar-envio.ts`, criar uma função de preparo para leitura que reduz sempre que a foto passar de 1,5 MB ou de 2048 px, para 2048 px em JPEG 0,85, e usá-la no `modal-importacao.tsx`. O envio de foto do perfil continua como está. | 1 (confirma a prioridade) | Uma foto de 3 MB e 4000 px sai do navegador com no máximo 2048 px; PNG transparente fica com fundo branco; HEIC e PDF passam sem mudança |
| 4 | João Back | Em `leitor-ia.ts`: o `sharp` só roda se a imagem ainda vier acima dos limites (o comportamento já é esse, então basta confirmar com teste), e o base64 é calculado uma vez antes do laço | 3 | Teste unitário: uma imagem de 2048 px e 1 MB não chama o `sharp.resize`; o corpo é montado uma vez por modelo |
| 5 | Almeida QA | Teste E2E da importação com uma foto grande (simulada) e conferência do tamanho enviado | 3, 4 | O E2E passa; `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` passam |
| 6 | Daniel Tech Lead | Revisar as tarefas 3 e 4 e comparar a CPU por invocação da rota `/admin/financeiro` antes e depois, no Observability | 5 e o deploy | A revisão está registrada e a CPU por invocação caiu |

**Ordem:** 1 e 2 já (hoje, sem código) → 3 → 4 (pode correr em paralelo com o fim da 3) → 5 → 6. As propostas C, D e E só entram se a tarefa 1 apontar memória, transferência ou invocações.

## Riscos e decisões em aberto

- **O risco principal é otimizar o projeto errado.** Por isso a tarefa 1 vem antes de qualquer código.
- **Redução no navegador:** celulares antigos podem ficar mais lentos ao reduzir várias fotos. O `SIMULTANEOS = 2` (`modal-importacao.tsx:30`) já limita isso.
- **Qualidade da leitura:** o 2048 px já é o padrão do servidor hoje, então a IA recebe a mesma imagem de antes. O risco é baixo.
- **Em aberto:** pausar ou não o time no orçamento (recomendo não pausar).

## Revisão (as 7 perguntas)

1. **Um engenheiro exigente aprovaria?** Sim. O plano separa CPU de memória com fonte oficial e manda medir antes de mexer.
2. **Dá para simplificar?** Sim, e já foi feito: a fila e a Edge Function foram cortadas (F), e C, D e E ficaram condicionadas à medição.
3. **Cada tarefa tem responsável, dependência e critério de pronto?** Sim.
4. **Padrão sênior e separação de clientes?** Nada muda no servidor além do preparo da imagem. A validação do arquivo no servidor (`validarArquivo`) continua.
5. **Moldes e tokens?** Não há mudança de tela.
6. **Afirmei algo sem ler ou rodar?** Os tempos de CPU são estimativas marcadas como `[Hipótese]`. Não rodei lint, testes nem build, porque este plano não muda código.
7. **"Para o Felipe aprender"** está abaixo, curta.

## Para o Felipe aprender

- **CPU ativa × memória provisionada:** a Vercel cobra a CPU só enquanto o código calcula, e cobra a memória enquanto a requisição está aberta. *No CJJ:* os 270 s esperando o Gemini quase não gastam CPU, mas gastam memória.
- **Trabalho no cliente (client-side processing):** mover um cálculo pesado para o navegador do usuário, que é de graça para você. *No CJJ:* reduzir a foto no celular antes de enviar, em vez de o `sharp` reduzir na Vercel.
- **Medir antes de otimizar (profiling):** descobrir onde o tempo realmente vai antes de mudar o código. *No CJJ:* o painel de Usage agrupado por projeto pode mostrar que o problema nem é o CJJ.
- **Orçamento com alerta × teto rígido (spend cap):** o alerta avisa e mantém tudo no ar; o teto rígido protege o bolso, mas derruba os sites. *Na ATOS:* um teto rígido no time derrubaria de novo o MissionHub.
- **Ordem de grandeza (back-of-the-envelope):** uma conta rápida para ver se uma suspeita faz sentido. *No CJJ:* 4 h equivalem a 14.400 s; com cerca de 0,5 s por foto, seriam necessárias umas 29 mil fotos.

## Para a orquestração fazer, com o OK do Felipe

- Rodar `vercel billing usage --since 30d --group-by project`. Só leitura, mas usa o login da Vercel.
- Depois do diagnóstico, delegar as tarefas 3 a 5 ao Thiago Front, ao João Back e ao Almeida QA.

## Perguntas para o Felipe

1. O que o painel mostra: qual projeto gastou mais CPU e em que dia?
2. Algum projeto experimental tinha cron, monitor de disponibilidade ("uptime") ou tela que se atualiza sozinha?
3. Topa o orçamento do time sem pausa (US$ 20 acima do crédito)?

## Fontes

- Vercel, *Functions Pricing with Fluid compute*: https://vercel.com/docs/functions/usage-and-pricing (lida em 2026-12-21)
- Vercel, *Spend Management*: https://vercel.com/docs/spend-management (lida em 2026-12-21)
- Vercel, *Manage and optimize usage*: https://vercel.com/docs/pricing/manage-and-optimize-usage (lida em 2026-12-21)
