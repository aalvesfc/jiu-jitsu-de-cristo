# Banco de dados

Postgres do Supabase. Chaves `uuid`, isolamento por `academia_id` em todas as tabelas, chaves estrangeiras compostas `(id, academia_id)` entre aluno e satélites (um registro nunca aponta para aluno de outra academia). O CPF não é chave: é opcional e serve só para detectar duplicidade.

## Migrations

| Arquivo | Conteúdo |
|---|---|
| `20261215000001_base_acesso.sql` | extensões, utilitários (`cpf_valido`, `normalizar_texto`), academias, unidades, configurações, perfis, funções, permissões, `tem_permissao`, proteção do último administrador |
| `20261215000002_alunos.sql` | faixas, objetivos, responsáveis, alunos e satélites, documentos legais e versões, aceites, autorizações do responsável, arquivos, histórico, auditoria, limites de requisição |
| `20261215000003_rls.sql` | RLS em todas as tabelas, revogação total para `anon`, políticas por permissão, view `alunos_listagem` |
| `20261215000004_funcoes_alunos.sql` | funções transacionais (cadastro, situação, responsável, aceites, arquivos, LGPD, documentos, dashboard, usuários) |
| `20261215000005_storage.sql` | buckets `alunos-documentos` (privado) e `academia-marca`, políticas e foto do aluno |
| `20261215000006_dados_iniciais.sql` | academia CJJ, 21 faixas, objetivos, 5 documentos (rascunho provisório), funções e permissões |
| `20261215000007_nomes_usuarios.sql` | nomes da equipe para o histórico |
| `20261215000008_configuracoes_colunas.sql` | colunas editáveis das configurações e trava do limite de graus |
| `20261215000009_mensagem_boas_vindas.sql` | nova mensagem de boas-vindas do cadastro público (preserva mensagens já personalizadas) |
| `20261215000010_professores.sql` | Fase 02: funções técnicas, modalidades, professores e satélites (perfil técnico, modalidades, disponibilidade, documentos, histórico), código `PROF-`, gatilhos (graus × faixa, sobreposição de horários, código imutável), novas permissões (as técnicas futuras com `disponivel = false`), RLS, view `professores_listagem`, bucket `professores-documentos` |
| `20261215000011_funcoes_professores.sql` | Fase 02: funções `professor_*` (salvar, situação, convite/vínculo de conta, acesso, permissões, documentos, foto, área do professor) e `professores_indicadores` |

| `20261215000012_financeiro.sql` | Fase 03: `financeiro_movimentacoes` e `financeiro_comprovantes`, permissões `financeiro.*` (só Administrador), RLS de leitura, view `financeiro_listagem`, bucket `financeiro-comprovantes`, funções `financeiro_*` |
| `20261215000013_financeiro_importacao.sql` | Fase 03.1: titular do CJJ em `configuracoes_academia`, colunas de origem/identificadores nas movimentações (únicos por academia), `financeiro_importacoes`, `financeiro_importacao_documentos` (SHA-256 único enquanto processando/processado), `financeiro_pendencias`, permissão `financeiro.importar`, HEIC/HEIF no bucket e funções de importação |
| `20261215000014_seguranca_escrita.sql` | Consolidação: retira **toda** escrita direta do papel `authenticated` (políticas de INSERT/UPDATE/ALL e grants de tabela e de coluna) em `alunos_observacoes`, `academias`, `configuracoes_academia`, `faixas`, `documentos_legais_versoes`, `perfis`, `usuarios_funcoes` e `usuarios_permissoes`; cria as funções auditadas que substituem essas gravações; endurece `usuario_definir_acesso` contra elevação de privilégio; limita `registrar_auditoria` às ações previstas; tira as políticas de envio do bucket público `academia-marca`. Aplicada no local e, com aval, na nuvem em 15/12/2026. |
| `20261216000015_reenvio_pendencia_descartada.sql` | `financeiro_pendencia_resolver`: descartar a última pendência de um documento sem lançamento libera o mesmo arquivo para reenvio (status `erro`, fora do índice de SHA-256) |
| `20261220000016_financeiro_contas.sql` | Versão 1.2.0: `financeiro_contas` (contas do CJJ: banco, código COMPE, agência, conta; RLS forçada, só leitura com `financeiro.ver`), coluna `financeiro_importacao_documentos.transferencias_internas`, utilitários internos de comparação de conta e banco, `financeiro_conta_salvar`/`financeiro_conta_desativar`, `financeiro_documento_liberar` e nova regra em `financeiro_importacao_processar` (conta primeiro, nome como reserva, mesmo nome dos dois lados vira pendência). **Só no Supabase local** até o aval para a nuvem. Plano de volta no cabeçalho do arquivo |

As 16 migrations estão no Supabase local e no **Supabase Cloud oficial** (`akrfgfmnkofidruhssok`), com o histórico em `supabase_migrations` (0001–0013 em 15/12/2026; 0014 em 15/12/2026, com aval; 0015 em 16/12/2026; 0016 em 20/12/2026, com aval, na v1.2.0). Depois da 0014 o catálogo da nuvem foi comparado ao local por impressão digital: 95 funções (código, `security definer`, configuração e permissão de execução), 52 políticas, views, colunas, gatilhos, permissões de tabela e RLS ligada em todas as tabelas — **idênticos**. A nuvem tem a mais só `rls_auto_enable()`, criada pelo próprio Supabase.

### Tipos TypeScript

- `src/lib/supabase/database.types.ts` é **gerado** e não se edita à mão. O oficial vem da nuvem: `npm run db:tipos`. Para trabalhar numa migration ainda não aplicada na nuvem, use `npm run db:tipos:local` (formatado por `scripts/formatar-tipos.mjs`) e volte ao da nuvem depois do aval. Os dois geradores diferem só na forma: o da nuvem (PostgREST 17.1) marca colunas de view como anuláveis e traz `__InternalSupabase`; o código compila com ambos.
- `src/lib/supabase/tipos.ts` é o que o código importa: estende o gerado e é passado a todos os clientes (`createBrowserClient<Database>`, `createServerClient<Database>`, `createClient<Database>`).
- O gerador tipa todo argumento de função como obrigatório e não nulo. Os parâmetros que aceitam `null` por regra de negócio estão listados em `tipos.ts` (`FuncoesAjustadas`), conferidos contra o SQL. Parâmetro com `DEFAULT NULL` não entra na lista: é só omiti-lo.
- Auxiliares: `paraJson` (objeto → `Json` com as regras do `JSON.stringify`), `objetoJson` (lê `jsonb` como objeto), `umDe`/`ehUmDe` (estreitam texto do banco ou da entrada para uma lista conhecida, sem `as` cego).

## Tabelas principais

- `academias` (`sigla_matricula`, `proxima_matricula`), `unidades`, `configuracoes_academia` (inscrições abertas, mensagens, campos opcionais).
- `perfis` (1:1 com `auth.users`, criado por gatilho), `funcoes`, `permissoes`, `funcoes_permissoes`, `usuarios_funcoes`, `usuarios_permissoes` (concedida = acrescenta; não concedida = revoga).
- `alunos` — dados pessoais, `situacao` (`pendente`, `ativo`, `inativo`, `suspenso`, `rejeitado`, `arquivado`), `matricula` (imutável), canal e origem do cadastro, correção solicitada, duplicidade (`nenhuma`/`suspeita`/`descartada`), autorização do responsável, `usuario_id` (para a futura conta do aluno), `anonimizado_em`.
- Satélites: `alunos_enderecos`, `alunos_perfil_esportivo` (faixa e graus declarados × validados), `alunos_objetivos`, `alunos_saude`, `alunos_contatos_emergencia`, `alunos_responsaveis` + `responsaveis`, `alunos_observacoes`, `alunos_documentos`, `alunos_historico`.
- Termos: `documentos_legais` → `documentos_legais_versoes` (rascunho → aprovado → arquivado; aprovada não muda) → `alunos_aceites` (versão aceita, quem aceitou, forma, hash do IP, revogação).
- `autorizacoes_responsavel` (hash do token, validade, status).
- `logs_auditoria`, `limites_requisicoes`.
- Professores (Fase 02): `funcoes_tecnicas` e `modalidades` (por academia); `professores` — dados pessoais próprios, `codigo` (`PROF-0001`, imutável, de `academias.proximo_codigo_professor`), `situacao` (`ativo`/`inativo`/`arquivado`), `acesso_status` (`sem_acesso`/`convite_enviado`/`ativo`/`suspenso`), `aluno_id` (opcional, mesma pessoa como aluno) e `usuario_id` (conta). Únicos por academia: CPF, e-mail, aluno e conta. Satélites: `professores_perfil_tecnico`, `professores_modalidades`, `professores_disponibilidades`, `professores_documentos` (exclusão lógica), `professores_historico`.
- **Decisão (professor que também é aluno):** o professor tem cópia própria dos dados pessoais e um vínculo explícito `aluno_id`; a conta de acesso é a mesma (`usuario_id`), sem criar outro usuário. As situações de aluno, de professor e da conta são independentes. Unificar numa tabela `pessoas` exigiria refatorar a Fase 01 e não foi feito sem aval.

- Financeiro (Fase 03): `financeiro_movimentacoes` — `tipo` (`entrada`/`saida`, imutável), `descricao`, `nome_pessoa` (contribuinte, obrigatório na entrada; destinatário opcional na saída), `valor numeric(14,2) > 0`, `data_movimentacao` (não futura, retroativa permitida), `forma_pagamento` (cartão só em saída), `observacoes` (internas), `status` (`confirmado`/`cancelado` com motivo), `chave_envio` (única por academia: evita lançamento duplicado por reenvio), quem criou/alterou/cancelou e quando. `financeiro_comprovantes` — arquivo, tipo, tamanho, remoção lógica. **Não existe tabela de saldo:** o saldo é sempre a soma das movimentações confirmadas. Histórico de alterações vem de `logs_auditoria` (dados anteriores e atualizados).

- Importação (Fase 03.1): `configuracoes_academia.financeiro_titulares` (nomes de quem recebe os recursos) e `financeiro_conta_exclusiva`; movimentações ganharam `origem` (`manual`/`importacao`), `hora_movimentacao`, `e2e_id`, `identificador_transacao`, `codigo_autenticacao`, bancos e `importacao_documento_id`. `financeiro_importacoes` (lote, quem enviou) → `financeiro_importacao_documentos` (arquivo, hash, status `processando`/`processado`/`duplicado`/`erro`, contadores) → `financeiro_pendencias` (motivo, dados lidos, status `aberta`/`resolvida`/`descartada`). Um mesmo arquivo pode comprovar várias movimentações (extrato).

- Contas do CJJ (1.2.0): `financeiro_contas` — `apelido`, `banco_nome`, `banco_codigo` (COMPE, 3 dígitos; preenchido pelo nome dos bancos mais comuns quando não informado), `agencia` e `conta` (só dígitos, como digitados), `ativa` (desativar em vez de apagar; quem e quando), no máximo 10 ativas por academia e a mesma conta não fica ativa duas vezes (índice único parcial). É **dado pessoal** quando a conta é de pessoa física: a auditoria guarda só o banco e os 4 últimos dígitos. As contas das contrapartes lidas pela IA **não** são guardadas nas movimentações; em `financeiro_pendencias.dados` ficam mascaradas (`****1234`). `financeiro_importacao_documentos.transferencias_internas` conta as transferências entre duas contas confirmadas do CJJ (não mudam o saldo).

## Funções (RPC)

Todas `security definer`, `search_path` vazio, erros de regra com `errcode P0001` e mensagem em português.

| Função | Quem executa | Faz |
|---|---|---|
| `cadastro_publico_registrar` | só `service_role` | cadastro público completo em uma transação |
| `responsavel_consultar_link`, `responsavel_confirmar_link` | só `service_role` | página do responsável |
| `consumir_limite` | só `service_role` | limite de requisições |
| `cadastro_administrativo_salvar` | equipe (`alunos.criar`/`editar`) | cadastro e edição pela equipe |
| `aluno_alterar_situacao` | `alunos.aprovar` / `alunos.situacao` | transições e matrícula |
| `aluno_solicitar_correcao`, `aluno_concluir_correcao`, `aluno_descartar_duplicidade` | equipe | análise |
| `responsavel_gerar_link`, `aluno_registrar_aceites_presenciais`, `aluno_revogar_aceite` | equipe | autorizações e aceites |
| `aluno_salvar_responsavel`, `aluno_vincular_responsavel`, `aluno_desvincular_responsavel` | `alunos.editar` | responsáveis |
| `aluno_registrar_documento`, `aluno_remover_documento`, `aluno_definir_foto` | `alunos.documentos.enviar` / `alunos.editar` | arquivos |
| `aluno_anonimizar` | `lgpd.gerenciar` | anonimização |
| `documento_nova_versao`, `documento_aprovar_versao` | `documentos_legais.*` | versões dos termos |
| `documento_editar_rascunho` | `documentos_legais.gerenciar` | edita só rascunho (aprovada é imutável), auditado (0014) |
| `aluno_observacao_adicionar` | `alunos.observacoes` | observação interna; confere o aluno, recusa cadastro anonimizado; a auditoria não leva o texto (0014) |
| `configuracoes_salvar_academia` | `configuracoes.gerenciar` | nome da academia e contato numa só transação, auditado (0014) |
| `configuracoes_salvar_formulario` | `configuracoes.gerenciar` | inscrições, mensagens e campos opcionais (só as chaves conhecidas), auditado (0014) |
| `faixa_salvar` | `configuracoes.gerenciar` | limite de graus (0 a 10) e ativação, auditado (0014) |
| `perfil_atualizar_proprio` | o próprio usuário (membro da academia) | nome e telefone do próprio perfil; auditoria sem os valores (0014) |
| `usuarios_da_academia`, `usuario_definir_acesso` | `usuarios.gerenciar` | equipe e acessos; desde a 0014 recusa função/permissão desconhecida, `financeiro.*` individual e, para quem não é Administrador, conceder a função Administrador, alterar um Administrador ou conceder o que não tem |
| `dashboard_resumo`, `alunos_indicadores` | equipe (RLS de quem chama) | indicadores |
| `professor_salvar`, `professor_alterar_situacao` | `professores.criar`/`editar`, `professores.situacao`/`arquivar` | cadastro, edição e situação (inativar/arquivar suspende o acesso técnico) |
| `professor_vincular_conta`, `professor_registrar_reenvio` | `professores.convidar` | vínculo da conta (e-mail precisa ser o mesmo) e reenvio do convite |
| `professor_definir_acesso`, `professor_definir_permissoes`, `professor_acesso_resumo` | `professores.acessos` | suspender/reativar e permissões técnicas individuais |
| `professor_registrar_documento`, `professor_remover_documento`, `professor_definir_foto` | `professores.documentos` / `editar` | arquivos |
| `professor_meu_cadastro` | o próprio professor (`portal_professor.acessar`) | área do professor (só o próprio cadastro) |
| `professores_indicadores` | RLS de quem chama | indicadores da equipe |
| `financeiro_salvar` | `financeiro.entradas` / `saidas` / `editar` | cria ou edita; devolve `ok`, `confirmar_duplicidade` (mesmo tipo, valor, data e nome) ou `confirmar_saldo` (saída acima do saldo) |
| `financeiro_cancelar` | `financeiro.cancelar` | cancela com motivo obrigatório |
| `financeiro_resumo` | `financeiro.ver` | saldo geral e, no período, entradas, saídas, saldo anterior e final |
| `financeiro_historico` | `financeiro.ver` | eventos da movimentação |
| `financeiro_registrar_comprovante`, `financeiro_remover_comprovante` | `financeiro.comprovantes` | comprovantes (caminho precisa ser da própria movimentação) |
| `financeiro_relatorio` | `financeiro.relatorio` | dados da prestação de contas (nomes só se autorizados; sem observações), auditado |
| `financeiro_configurar_importacao` | `financeiro.importar` | titular(es) do CJJ e se a conta é exclusiva |
| `financeiro_importacao_iniciar`, `financeiro_importacao_documento`, `financeiro_importacao_falha` | `financeiro.importar` | lote, registro do arquivo (duplicado por SHA-256) e erro de leitura |
| `financeiro_importacao_processar` | `financeiro.importar` | aplica as regras sobre a leitura já validada. Lado do CJJ (desde a 0016): 1) conta do recebedor é do CJJ e a do pagador não → entrada; 2) o inverso → saída; 3) duas contas confirmadas e diferentes do CJJ → transferência interna (sem lançamento); 4) contas ilegíveis ou nenhuma cadastrada → nome do titular (reserva); 5) titular dos dois lados sem prova pela conta → pendência. Conta legível de fora do CJJ anula o nome daquele lado. No extrato, decide a `conta_extrato` (crédito/débito do próprio titular: entrada/saída se o CJJ tem uma conta só e a do extrato é confirmada; senão pendência). Ignora saldo, agendado, pendente, cancelado e recusado; duplicidade confirmada vira só comprovante extra; o resto vira pendência. Devolve também `transferencias_internas`. Transacional |
| `financeiro_conta_salvar`, `financeiro_conta_desativar` | `financeiro.importar` | cadastra (recusa conta repetida, inclusive com dígito verificador separado, e mais de 10) ou desativa uma conta do CJJ; auditado com banco e 4 últimos dígitos |
| `financeiro_documento_liberar` | `financeiro.importar` | libera para novo envio o documento processado sem lançamento e sem pendência aberta ou resolvida (ex.: só linhas ignoradas); auditado |
| `_financeiro_conta_do_cjj` e demais `_financeiro_*` | interno (sem `execute` para o app) | compara a conta lida com as cadastradas: só dígitos, sem zeros à esquerda, tolera o dígito verificador; o banco precisa conferir (código COMPE ou nome). Devolve `confirmada`, `provavel` (banco ilegível ou conta mascarada única com banco certo), `duvida`, `nao` ou `sem_dado` |
| `financeiro_pendencia_resolver` | `financeiro.importar` | liga a pendência ao lançamento feito pela equipe (anexa o documento) ou descarta |
| `registrar_auditoria` | membros da academia | auditoria de leituras sensíveis e exportações; desde a 0014 só aceita as ações previstas (exportações, visualização de documento/saúde, senha e convites) |

## Storage

- `alunos-documentos` (privado, 10 MB, PDF/JPG/PNG/WebP). Caminho `{academia}/{aluno}/...`. Leitura só por URL assinada de 5 minutos, gerada no servidor e auditada. O servidor confere o tipo real do arquivo (assinatura dos bytes).
- `professores-documentos` (privado, 10 MB, PDF/JPG/PNG/WebP), caminho `{academia}/{professor}/...`; fotos com prefixo `foto-`. Mesmas regras de URL assinada e conferência do tipo real.
- `financeiro-comprovantes` (privado, 10 MB, PDF/JPG/PNG/WebP), caminho `{academia}/{movimentação}/...`; URL assinada de 5 minutos; arquivo removido fica guardado (remoção lógica).
- `academia-marca` (público, 2 MB) — reservado para a identidade visual; desde a 0014 ninguém envia arquivos a ele pelo painel. A logo oficial em uso fica em `public/brand/LOGO.webp`.

**Escrita direta:** depois da 0014 nenhuma tabela de `public` aceita INSERT/UPDATE/DELETE do papel `authenticated` (conferido em `pg_policies`, `role_table_grants` e `column_privileges`). As únicas gravações diretas que restam são os envios de arquivos aos buckets privados (`*_enviar`/`*_remover` em `storage.objects`), todas condicionadas à permissão da academia dona do caminho.

## Matrícula

`academias.proxima_matricula` é incrementado com `update ... returning` dentro da transação de aprovação (bloqueio de linha). Formato `SIGLA-000000`. Um gatilho impede alterar a matrícula depois de gerada. Testado com aprovações simultâneas.

## Comandos

```bash
npx supabase migration new nome     # nova migration
npx supabase migration up           # aplica as pendentes no banco local (nunca na nuvem sem aval)
npm run db:tipos:local              # regenera os tipos a partir do banco local
npm run db:reset                    # recria o banco local do zero (apaga os dados locais)
```

> O `supabase link` grava em `supabase/.temp/rest-version` a versão do PostgREST da nuvem (`v17.1`), que não existe nos registros de imagens, e o `supabase start` local falha ao baixá-la. Se acontecer, apague esse arquivo (é só cache do vínculo) e rode `npm run db:start` de novo: o local volta à imagem padrão. O Auth local (`supabase/config.jsonc`) aceita redirecionamento para as portas 3600 (dev) e 3610 (E2E).
