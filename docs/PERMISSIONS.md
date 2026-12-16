# Permissões, segurança e LGPD

## Modelo

Permissão efetiva = permissões das **funções** ativas do usuário na academia + permissões **concedidas** individualmente − permissões **revogadas** individualmente. Calculada no banco por `tem_permissao(academia, codigo)` e conferida em três camadas: interface (o que aparece), servidor (`exigirPermissao` nas Server Actions e na exportação) e banco (`_exigir` nas funções + RLS nas leituras).

Nesta fase só a equipe entra no painel. Os perfis Aluno e Responsável legal existem no modelo, sem acesso ao painel.

| Permissão | Administrador | Administrativo | Professor |
|---|:-:|:-:|:-:|
| `painel.acessar` | ✓ | ✓ | |
| `alunos.ver` | ✓ | ✓ | ✓ |
| `alunos.criar`, `alunos.editar` | ✓ | ✓ | |
| `alunos.aprovar`, `alunos.situacao` | ✓ | ✓ | |
| `alunos.observacoes` | ✓ | ✓ | |
| `alunos.saude.ver` | ✓ | | ✓ |
| `alunos.saude.editar` | ✓ | | |
| `alunos.documentos.ver`, `alunos.documentos.enviar` | ✓ | ✓ | |
| `alunos.exportar` | ✓ | ✓ | |
| `alunos.exportar_sensivel` | ✓ | | |
| `graduacao.validar` | ✓ | | ✓ |
| `documentos_legais.gerenciar`, `documentos_legais.aprovar` | ✓ | | |
| `configuracoes.gerenciar`, `usuarios.gerenciar` | ✓ | | |
| `lgpd.gerenciar`, `auditoria.ver` | ✓ | | |

### Professores (Fase 02)

| Permissão | Administrador | Administrativo | Professor |
|---|:-:|:-:|:-:|
| `professores.ver`, `professores.criar`, `professores.editar` | ✓ | ✓ | |
| `professores.situacao` (ativar/inativar) | ✓ | ✓ | |
| `professores.arquivar` | ✓ | | |
| `professores.documentos` | ✓ | ✓ | |
| `professores.convidar`, `professores.acessos` | ✓ | | |
| `professores.exportar` | ✓ | ✓ | |
| `portal_professor.acessar` (área `/professor`) | ✓ | | ✓ |

Preparadas para módulos futuros, cadastradas com `disponivel = false` (não aparecem para concessão): `tecnico.alunos_autorizados`, `tecnico.turmas`, `tecnico.frequencia`, `tecnico.planejar_aulas`, `tecnico.avaliar_alunos`, `tecnico.indicar_graduacao`, `tecnico.aprovar_graduacao`.

**Mudança na Fase 02:** o perfil `professor` deixou de ter `alunos.ver`, `alunos.saude.ver` e `graduacao.validar` (nenhuma conta usava esse perfil). Esses acessos voltarão por turma, com as permissões `tecnico.*`, quando os módulos existirem.

Regras:
- **Função técnica ≠ perfil de acesso.** Professor-chefe não ganha acesso administrativo. O convite liga só o perfil `professor`; acesso ao painel continua em Configurações → Usuários.
- **Convite:** só para professor ativo com e-mail; conta existente com o mesmo e-mail só é vinculada com confirmação explícita; o banco recusa conta com e-mail diferente. Nunca há senha padrão nem senha por e-mail/WhatsApp. Limite: 20 convites por hora por usuário e 3 reenvios por hora por professor.
- **Inativar ou arquivar** o professor suspende apenas o perfil `professor` da conta; papéis de aluno ou administrativos continuam. Reativar o acesso é sempre uma ação explícita.
- **Permissões individuais** do professor só do módulo técnico e disponíveis; ninguém altera as próprias.
- **Área do professor:** mostra só o próprio cadastro (`professor_meu_cadastro`); RLS impede ler outros professores e alunos.

### Financeiro (Fase 03)

| Permissão | Administrador | Administrativo | Professor |
|---|:-:|:-:|:-:|
| `financeiro.ver` | ✓ | | |
| `financeiro.entradas`, `financeiro.saidas` | ✓ | | |
| `financeiro.editar`, `financeiro.cancelar` | ✓ | | |
| `financeiro.comprovantes` | ✓ | | |
| `financeiro.relatorio` (prestação de contas) | ✓ | | |

| `financeiro.importar` (Fase 03.1) | ✓ | | |

Regras: escrita só pelas funções `financeiro_*` (sem INSERT/UPDATE/DELETE diretos); nada é excluído (cancelamento com motivo); toda criação, edição, cancelamento, comprovante e prestação de contas vai para a auditoria; a prestação de contas não traz CPF, dados bancários, chaves Pix, telefones, comprovantes nem observações internas, e o nome dos contribuintes só aparece se marcado.

**Importação (Fase 03.1):** a IA roda só no servidor; a chave `GEMINI_API_KEY` nunca vai ao navegador. Documentos financeiros só devem ser enviados com chave de projeto **com faturamento ativo** — nos termos da Gemini API, o uso gratuito permite que a Google use o conteúdo para melhorar produtos (inclusive com revisão humana). Os logs registram apenas códigos HTTP e contadores, nunca o conteúdo lido. A leitura de um comprovante não verifica a autenticidade dele junto ao banco.

## Primeiro administrador

Não existe cadastro aberto (o signup do Auth fica desligado). O primeiro administrador é criado por quem tem a chave secreta, na própria máquina:

```bash
# senha temporária exibida uma única vez no terminal
npm run admin:criar -- --email pessoa@exemplo.com --nome "Nome Completo"
# ou convite por e-mail (exige envio de e-mails configurado no Supabase)
npm run admin:criar -- --email pessoa@exemplo.com --nome "Nome Completo" --convite
# contra a nuvem: um arquivo de variáveis separado, fora do Git
npm run admin:criar -- --email ... --nome "..." --env .env.producao.local
```

Depois disso, a equipe entra por **Configurações → Usuários e acessos → Convidar**. O banco impede remover ou desativar o último administrador.

## Controles de segurança

- RLS ligada em todas as tabelas. `anon` não tem permissão em nenhuma; `authenticated` só **lê** o que a permissão permite. Desde a migration 0014 nenhuma tabela aceita gravação direta (nem do Administrador): toda escrita passa por função `security definer` com `_exigir` e auditoria. Não há DELETE de alunos pela interface.
- **Sem elevação de privilégio** (`usuario_definir_acesso`): função ou permissão desconhecida é recusada; `financeiro.*` não é concedido individualmente (só vem pela função Administrador); quem tem `usuarios.gerenciar` sem ser Administrador não concede a função Administrador (nem a si), não altera o acesso de um Administrador e não concede permissão que ele mesmo não tem. O banco continua impedindo desativar o último administrador e o próprio acesso.
- `registrar_auditoria` só aceita as ações que a aplicação registra por fora das funções (exportações, visualização de documento e saúde, troca de senha, convites): ninguém grava um registro de auditoria arbitrário.
- Saúde e contato de emergência ficam em tabelas próprias, legíveis só com `alunos.saude.ver`; cada visualização da aba Saúde é auditada.
- A chave secreta existe só no servidor (`src/lib/supabase/admin.ts`, marcado `server-only`).
- Cadastro público: honeypot, tempo mínimo de preenchimento, limite por IP (30/h) e global (300/h), payload com campos explícitos, IP guardado apenas como hash com sal.
- Login: limite de 20 tentativas a cada 15 min por IP, mensagem genérica. A recuperação de senha não revela se o e-mail existe. Redirecionamento após o login só para `/admin*`.
- Senhas: 10+ caracteres com letras e números. A troca no perfil exige a senha atual.
- Link do responsável: token aleatório de 32 bytes, só o SHA-256 no banco, 7 dias, uso único, CPF obrigatório (e igual ao já cadastrado, se houver).
- Arquivos: bucket privado, URL assinada de 5 min, tipo conferido pelos bytes, 10 MB.
- Cabeçalhos: CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS em produção. Páginas marcadas `noindex`.
- Logs: nenhum CPF, dado de saúde, senha, token ou documento é registrado. Erros vão ao console só com o código.
- Documentos legais: só versões aprovadas valem em produção; aprovação recusada se houver marcação de texto provisório; versão aprovada é imutável.

## Auditoria

`logs_auditoria` registra, entre outras ações: cadastro e edição pela equipe, mudanças de situação, visualização de dados de saúde, abertura de arquivos, exportações (formato, total, filtros sem números), alterações de configuração, convites e acessos, aprovação de documentos, troca de senha e anonimização. O histórico do aluno (`alunos_historico`) mostra a linha do tempo no perfil.

## LGPD — retenção e eliminação

Procedimento adotado nesta fase (deve ser validado pelo jurídico do CJJ):

1. **Encerramento:** aluno que sai vira `inativo`. Inscrição não aceita vira `rejeitada`. Nada é apagado automaticamente.
2. **Arquivamento:** cadastros sem relação ativa podem ser `arquivados` (somem das listagens e indicadores, mas ficam no banco).
3. **Pedido do titular ou fim do prazo de guarda:** quem tem `lgpd.gerenciar` usa **Anonimizar** no perfil (o cadastro precisa estar arquivado ou rejeitado e o motivo é obrigatório). A função `aluno_anonimizar`:
   - apaga saúde, contatos de emergência, endereço, observações, arquivos anexados e links de autorização;
   - troca nome, CPF, WhatsApp, e-mail e foto por valores anônimos e reduz a data de nascimento ao ano;
   - anonimiza o responsável quando ele não tem outro aluno vinculado;
   - mantém os aceites (prova de consentimento) sem nome, IP ou navegador;
   - apaga o histórico detalhado, registra a anonimização e devolve a lista de arquivos, que a aplicação remove do Storage.
4. **Prazo de guarda:** ainda não definido. Sugestão a validar: anonimizar cadastros rejeitados após 6 meses e inativos após 5 anos. A rotina automática fica para uma fase futura.
5. **Pedidos de acesso ou correção:** atendidos pela equipe a partir do perfil do aluno; a exportação completa é auditada.
