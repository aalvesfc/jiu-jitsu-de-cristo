# Roadmap

## Fase 01 — Cadastro e gestão de alunos (esta entrega)
Cadastro público em etapas, autorização do responsável legal, painel com dashboard, gestão de alunos (listagem, filtros, perfil, situações, matrícula, arquivos, histórico), exportação, configurações (academia, formulário, documentos legais, faixas, usuários e acessos), Meu perfil, LGPD (arquivamento e anonimização), testes.

## Fase 02 — Gestão de professores (entregue em 15/12/2026, só no ambiente local)
Cadastro da equipe técnica em modal (dados pessoais, perfil técnico com faixa e graus, vínculo, modalidades, disponibilidade semanal), código `PROF-0001`, listagem com indicadores, abas, busca, filtros e paginação no servidor, perfil com 8 abas, documentos privados, convite por e-mail e vínculo de conta existente com confirmação, suspensão do acesso sem afetar outros papéis, permissões técnicas individuais, exportação, indicadores no dashboard e uma área inicial do professor (`/professor`). Fora do escopo: turmas, agenda, frequência, graduações, avaliações, remuneração.

## Fase 03 — Controle financeiro (entregue em 15/12/2026, só no ambiente local)
Uma página (`/admin/financeiro`) com saldo disponível calculado (entradas confirmadas − saídas confirmadas, sem saldo manual), totais de entradas e saídas do período filtrado, entradas (contribuições e doações) e saídas (despesas já pagas) em modal, comprovantes privados (vários por movimentação; ver, baixar, substituir, remover), edição com histórico, cancelamento com motivo (sem exclusão), avisos de possível duplicidade e de saída acima do saldo, busca, filtros, paginação no servidor, prestação de contas em PDF e indicador de saldo no dashboard. Acesso só do Administrador. Fora do escopo: mensalidades, planos, cobranças, contas a pagar/receber, integrações bancárias, cadastro de contribuintes/fornecedores, centros de custo e múltiplas contas.

## Fase 03.1 — Importação automática de documentos financeiros (entregue em 15/12/2026, só no ambiente local)
No próprio Financeiro (sem item novo no menu): envio de vários extratos, comprovantes, fotos e prints (PDF, JPG, PNG, WEBP, HEIC, HEIF) de uma vez; leitura no servidor com IA multimodal (Gemini); cadastro automático das movimentações válidas, sem aprovação; descarte de duplicidades (SHA-256 do arquivo, EndToEndId, identificador, autenticação e transação completa); pendências para o que não puder ser decidido com segurança; resumo de conclusão; histórico de importações com acesso aos documentos.

## Próximas fases (sugestão, a priorizar com o CJJ)
- **Presença e turmas:** horários, chamada pelo professor (no celular), frequência por aluno.
- **Graduação:** histórico de faixas e graus, critérios por faixa, validação pelo professor (o modelo já separa faixa declarada × validada).
- **Área do professor (completa):** turmas, chamada e alunos autorizados — as permissões `tecnico.*` já estão cadastradas como indisponíveis e serão liberadas com cada módulo.
- **Área do aluno e do responsável:** conta própria (o aluno já tem `usuario_id` reservado), dados, frequência e documentos.
- **Comunicação:** avisos e lembretes pelo WhatsApp, hoje feitos com links manuais.
- **Financeiro (ampliação):** mensalidades e isenções, se o CJJ quiser — hoje não há nenhuma estrutura para isso, de propósito.
- **Multiunidade:** seletor de unidade e permissões por unidade (o banco já guarda `unidade_id`).
- **LGPD automatizada:** rotina de retenção e relatório de dados do titular.
