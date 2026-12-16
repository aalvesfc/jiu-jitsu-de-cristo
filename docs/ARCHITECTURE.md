# Arquitetura

## Visão geral

```
Navegador ──► Next.js (Server Components + Server Actions + Route Handler)
                 │  sessão do usuário (cookies, @supabase/ssr)  ──► Supabase: RLS + funções
                 │  chave secreta (só servidor, rotas públicas)  ──► funções liberadas só ao service_role
```

- **Páginas do painel** leem dados com o cliente do usuário: a RLS decide o que aparece.
- **Escritas** saem de Server Actions, que validam com Zod, conferem a permissão (`exigirPermissao`) e chamam funções transacionais do banco, que conferem a permissão outra vez.
- **Cadastro público e link do responsável** não têm usuário logado: a Server Action aplica anti-spam (honeypot, tempo mínimo de 4 s, limite por IP com hash) e chama, com a chave secreta, funções que só o `service_role` pode executar. Os campos aceitos são explícitos no payload (`montarPayload`) e na função.

## Pastas

```
src/
  app/                      rotas (App Router)
    (publico)/              início, cadastro, sucesso, autorização do responsável
    (auth)/                 login, redefinir senha, sem acesso
    admin/                  painel: dashboard, alunos, professores, configurações, perfil
    professor/              área do professor (conta convidada)
    api/alunos/exportar/    exportação xlsx/csv/pdf
    api/professores/exportar/ exportação da equipe técnica
    api/financeiro/prestacao/ PDF da prestação de contas
    auth/confirmar/         retorno dos e-mails (convite e recuperação)
  components/
    ui/                     componentes base (padrão shadcn/ui, sobre Radix)
    marca/                  logo oficial e desenho das faixas
    painel/                 estrutura do painel, cabeçalhos, abas, indicadores
  lib/
    supabase/               clientes: navegador, servidor, admin (chave secreta), proxy
    auth/sessao.ts          sessão, academia e permissões efetivas
    seguranca/              hash com sal, limite de requisições, mensagens de erro, validação de arquivos
    exportacao/tabela.ts    gerador comum de CSV, Excel e PDF (alunos e professores)
    validacao/              CPF, telefone, datas, CEP (ViaCEP)
  modules/
    alunos/                 schema do cadastro, consultas, ações, exportação, componentes
    professores/            schema, consultas, ações (cadastro, convite, acesso, documentos), exportação, componentes
    financeiro/             dinheiro em centavos, schema, consultas, ações (movimentações e comprovantes), PDF, componentes
    cadastro-publico/       formulário em etapas e ação de envio
    autorizacao/            confirmação do responsável legal
    configuracoes/          ações e modais de configurações
    perfil/                 meu perfil, tema, troca de senha
    dashboard/              gráficos
  proxy.ts                  exige login em /admin e renova a sessão
supabase/
  migrations/               esquema versionado
  templates/                e-mails de convite e recuperação
scripts/criar-admin.mjs     primeiro administrador
tests/                      unidade e integração (Vitest)
e2e/                        Playwright
```

## Fluxos principais

**Cadastro público** — `/cadastro` carrega configurações e documentos vigentes (somente dados de referência). O formulário valida cada etapa com o mesmo schema Zod usado no servidor (`criarSchemaCadastro`). No envio: anti-spam, validação de novo, `cadastro_publico_registrar` (transação única: aluno, endereço, perfil esportivo, saúde, emergência, responsável, aceites com versão do documento, hash do IP e histórico). O aluno nasce `pendente` e sem matrícula.

**Menor de idade** — o menor (ou quem preenche) aceita apenas a declaração que lhe cabe. A equipe gera no perfil um link de uso único (válido por 7 dias; só o hash do token fica no banco) e envia ao WhatsApp do responsável. O responsável lê os documentos, informa nome e CPF e confirma. Alternativa: registro de autorização presencial pela equipe. A aprovação do aluno fica bloqueada até essa confirmação.

**Análise e aprovação** — `aluno_alterar_situacao` aplica a matriz de transições, exige motivo para rejeitar ou suspender e, na aprovação, confere duplicidade, autorização do responsável e aceites obrigatórios. A matrícula (`CJJ-000001`) é gerada sob bloqueio da linha da academia e nunca é reaproveitada.

**Exportação** — a rota reaproveita `lerFiltros` e `consultaAlunos` da listagem, então respeita os mesmos filtros. Campos padrão: matrícula, nome, idade, faixa, graus, WhatsApp, situação e data de cadastro. Os campos adicionais (CPF, nascimento, sexo, e-mail, entrada, canal, origem) exigem `alunos.exportar_sensivel`. Toda exportação é auditada e tem limite de 30 por hora por usuário.

**Professores (Fase 02)** — mesmo desenho dos alunos: listagem pela view `professores_listagem` com filtros lidos e validados da URL (`lerFiltrosProfessores`), escrita só por funções `professor_*`, modal único de cadastro/edição com abas. O convite usa `inviteUserByEmail` no servidor (chave secreta) e o vínculo é gravado com a sessão de quem convida (`professor_vincular_conta`, que confere o e-mail); se o vínculo falhar, a conta recém-criada é removida. Quem só tem `portal_professor.acessar` é levado de `/admin` para `/professor`.

**Financeiro (Fase 03)** — tudo em `/admin/financeiro`, com modais para entrada, saída, detalhes (comprovantes e histórico) e prestação de contas. O formulário gera uma `chave_envio` por abertura; `financeiro_salvar` devolve avisos (possível duplicidade, saída acima do saldo) que a pessoa confirma sem perder o que digitou. Dinheiro: centavos inteiros na interface, texto "1234.56" para o banco, `numeric(14,2)` no banco e texto exato na volta — nunca float. O PDF é gerado no servidor com jsPDF (logo convertida com sharp).

**Importação automática (Fase 03.1)** — o navegador cria um lote e envia **um arquivo por requisição** (dois em paralelo); falha de um não para os outros. Para cada arquivo, o servidor valida formato e conteúdo, calcula o SHA-256, registra o documento (duplicado → para aqui), guarda no bucket privado, lê com o Gemini (`importacao/leitor-ia.ts`), valida a resposta com Zod (`importacao/leitura.ts`, nada é aceito sem formato) e chama `financeiro_importacao_processar`, que decide tudo dentro do banco. O resumo de conclusão é montado no navegador a partir dos resultados. Server actions aceitam até 11 MB por requisição (`next.config.ts`).

## Decisões

- **Componentes escritos à mão no padrão shadcn/ui** (a CLI do shadcn falhou na instalação); usam o pacote unificado `radix-ui`.
- **Abas por URL (`?aba=`)** no perfil do aluno e nas configurações: links compartilháveis e carregamento só da aba aberta.
- **Dashboard** é calculado em uma função (`dashboard_resumo`) que roda com a RLS de quem chama.
- **Sem cache de dados de aluno** entre usuários: as páginas do painel são dinâmicas.
- **Multiunidade preparada:** tudo tem `academia_id`; `unidades` existe e o aluno guarda `unidade_id`. A interface trata uma academia por enquanto (`NEXT_PUBLIC_ACADEMIA_SLUG`).
