# Backup e restauração

> Criado em 2026-12-21 (v1.1.1) · Achado DB-01 da revisão geral

O plano gratuito do Supabase **não faz backup**. Por isso o GitHub Actions faz um todo dia.

## Como funciona

- **Quando:** todo dia à 01:00 de Brasília (o GitHub às vezes atrasa alguns minutos). Também dá para rodar na hora em *Actions > Backup diário > Run workflow*.
- **O que entra:**
  - o banco inteiro: papéis, estrutura e dados, inclusive os logins (`auth`);
  - todos os arquivos de todos os buckets do Storage: documentos de alunos e professores, comprovantes e marca.
- **Cifrado** com AES-256 (`gpg`). Sem a `BACKUP_SENHA`, o arquivo não abre. Antes de guardar, o workflow confere que o arquivo abre com a senha.
- **Onde fica:** artefato privado do repositório, guardado por **30 dias**: *Actions > Backup diário >* execução do dia *> Artifacts*.
- **Perda máxima (RPO):** 1 dia. **Tempo para voltar (RTO):** cerca de 4 horas.
- **Se falhar,** o GitHub avisa por e-mail. Um dump vazio ou um arquivo que não baixou contam como falha.
- Arquivos: [.github/workflows/backup.yml](../.github/workflows/backup.yml) e [scripts/backup-arquivos.mjs](../scripts/backup-arquivos.mjs).

## Segredos (configurar uma vez)

Em *GitHub > repositório > Settings > Secrets and variables > Actions > New repository secret*:

| Segredo | De onde vem |
|---|---|
| `SUPABASE_DB_URL` | Supabase > *Connect* > **Session pooler** (funciona em IPv4), com a senha do banco no lugar de `[YOUR-PASSWORD]` |
| `SUPABASE_URL` | `https://<ref-do-projeto>.supabase.co` |
| `SUPABASE_SECRET_KEY` | Supabase > *Project Settings > API Keys* > chave secreta |
| `BACKUP_SENHA` | Uma senha longa criada por você. **Guarde no seu gerenciador de senhas:** se ela se perder, nenhum backup abre. |

Quando trocar a senha do banco ou a chave secreta, atualize os segredos aqui também.

## Como restaurar

1. Baixe o artefato do dia escolhido e extraia o `.zip`. Dentro vem `cjj-backup-AAAA-MM-DD.tar.gz.gpg`.
2. Abra o arquivo (pede a `BACKUP_SENHA`):
   ```bash
   gpg -d cjj-backup-AAAA-MM-DD.tar.gz.gpg | tar -xzf -
   ```
   Isso cria a pasta `backup/`, com `banco/` (`roles.sql`, `schema.sql`, `data.sql`) e `arquivos/<bucket>/...`.
3. Restaure o banco num projeto Supabase **novo e vazio**. Nunca restaure por cima do banco oficial sem antes ter um backup dele.
   ```bash
   psql "$NOVA_DB_URL" --single-transaction --variable ON_ERROR_STOP=1 \
     --file backup/banco/roles.sql \
     --file backup/banco/schema.sql \
     --command 'SET session_replication_role = replica' \
     --file backup/banco/data.sql
   ```
   O `session_replication_role = replica` desliga os gatilhos durante a carga, para os dados entrarem exatamente como estavam.
4. Envie os arquivos de volta para os buckets com os mesmos caminhos: `backup/arquivos/<bucket>/<caminho>` vai para `<bucket>/<caminho>`.
5. Aponte `.env.local` e as variáveis da Vercel para o projeto novo e confira o login, um aluno e um comprovante.

## Teste de restauração (a cada 3 meses)

Um backup só vale se voltar. A cada trimestre:
- baixe o backup mais recente;
- restaure num projeto de teste ou no Supabase local, **nunca no oficial**;
- confira a contagem de alunos, de lançamentos e de arquivos;
- anote a data e o resultado aqui.

| Data | Backup usado | Resultado |
|---|---|---|
| 2026-12-21 | Ensaio no Supabase local (dump, download, cifrar e abrir) | Ok: 3 partes do banco, 28 arquivos, abre com a senha e recusa a senha errada. A restauração completa num projeto novo ainda não foi feita. |
