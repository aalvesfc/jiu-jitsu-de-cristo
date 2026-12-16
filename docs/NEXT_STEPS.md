# Próximos passos para publicar

Situação em 15/12/2026: banco oficial no **Supabase Cloud** (`akrfgfmnkofidruhssok`, us-west-2) com as 15 migrations, primeiro administrador criado e nenhum dado fictício. **Publicado na Vercel em 15/12/2026:** https://jiu-jitsu-de-cristo.vercel.app (projeto `jiu-jitsu-de-cristo`, plano gratuito, funções em `pdx1`/Portland, perto do banco em Oregon). O cadastro público continua fechado e os textos jurídicos seguem em rascunho.

> **Migration 0015 (reenvio após descartar pendência) aplicada na nuvem em 16/12/2026, com aval.** Descartar a última pendência de um documento que não gerou lançamento libera o mesmo arquivo para reenvio; documento com lançamento continua bloqueado. Liberou os 2 comprovantes presos de 16/12. Leitura por IA: até 4 tentativas alternando gemini-3.5-flash e gemini-3-flash-preview (o reserva devolve o JSON em lista, aceito por `sanitizarLeitura`).

> **Migration 0014 (segurança) aplicada na nuvem em 15/12/2026, com aval.** Conferido antes e depois: dados intactos (43 tabelas, usuários e Storage com a mesma impressão digital), nenhuma escrita direta restante, catálogo idêntico ao local. As seis operações afetadas (dados da academia, formulário público, faixas, rascunho de documento, observação de aluno, próprio perfil), a auditoria, a proteção contra elevação de privilégio e a negação para anônimo e sem permissão foram validadas **dentro de uma transação desfeita ao final** (usuários e aluno temporários; nada ficou no banco). A suíte automatizada não rodou contra a nuvem.

## Vercel (15/12/2026)

- Deploy pela CLI (`vercel deploy --prod`), sem Git. `.vercelignore` impede o envio de `.env*`, testes e artefatos locais.
- Variáveis de produção cadastradas a partir do `.env.local`; `SUPABASE_SECRET_KEY`, `HASH_SALT` e `GEMINI_API_KEY` marcadas como sensíveis. `NEXT_PUBLIC_SITE_URL=https://jiu-jitsu-de-cristo.vercel.app`. Conferido: nenhuma chave secreta nos scripts do navegador.
- **Limite de 4,5 MB por requisição na Vercel:** fotos acima de 4 MB (3 MB nas fotos de perfil) são reduzidas no navegador antes do envio (`src/lib/arquivos/preparar-envio.ts`); PDFs acima de 4 MB são recusados com mensagem clara.
- Instalável como app (PWA): manifesto `src/app/manifest.ts`, ícones em `public/icones` (logo oficial; versão "maskable" com margem para Android), abre em tela cheia em `/login`. Sem service worker, de propósito: nada de dados pessoais em cache no aparelho.
- Ao trocar para domínio próprio: ajustar `NEXT_PUBLIC_SITE_URL` na Vercel, Site URL/Redirect URLs no Supabase e publicar de novo.

## Estado da nuvem (15/12/2026)

- Auth: cadastro de contas desligado (`enable_signup=false`); Site URL = `https://jiu-jitsu-de-cristo.vercel.app` (desde 16/12/2026); Redirect URLs = `https://jiu-jitsu-de-cristo.vercel.app/**`, `http://localhost:3600/**` e `http://127.0.0.1:3600/**`.
- Storage: 4 buckets das migrations; `alunos-documentos`, `professores-documentos` e `financeiro-comprovantes` privados; `academia-marca` público (só a logo).
- Cadastro público fechado por três travas: inscrições fechadas em Configurações (`inscricoes_abertas=false`), textos jurídicos em rascunho e `CJJ_PERMITIR_DOCUMENTOS_PROVISORIOS=false`.
- Primeiro administrador: Felipe Alves (senha temporária — trocar em Meu perfil → Alterar senha).
- Financeiro zerado: os R$ 800,00 **não** foram lançados; entram pela importação dos comprovantes reais.
- Validação feita na nuvem e depois apagada (conferido tabela a tabela): 71 testes de integração (RLS, permissões, funções), telas de professores e financeiro, segurança sem login e sem papel, cadastro de aluno pela equipe e importação com o Gemini real.
- Pendente na nuvem: senha mínima de 10 caracteres e modelos de e-mail (o plano gratuito sem SMTP próprio não permite alterar); trocar a senha do banco e a chave do Gemini (foram coladas no chat); confirmar faturamento ativo no projeto do Gemini antes de enviar comprovantes reais.

## O que precisa ser fornecido ou decidido

1. **Logo oficial** — colocar o arquivo `LOGO.webp` em `public/brand/LOGO.webp`. Sem ele, o sistema mostra um marcador "CJJ" em texto. Conferir o contraste sobre o menu preto.
2. **Textos jurídicos** — os 5 documentos (termo de participação, aviso de privacidade, declaração de veracidade, autorização para menores, uso de imagem) estão como **rascunho provisório**. Um responsável jurídico precisa revisar, colar o texto final em Configurações → Documentos legais e aprovar. Enquanto isso, o formulário público **não abre em produção**.
3. **Prazos de guarda (LGPD)** — validar os prazos sugeridos em docs/PERMISSIONS.md.
4. **Projeto Supabase na nuvem** — feito: `akrfgfmnkofidruhssok` (us-west-2).
5. **Envio de e-mails (SMTP)** — o servidor de e-mail padrão do Supabase tem limite muito baixo. Para convites e recuperação de senha em produção, configurar um SMTP próprio (Resend, SendGrid, Amazon SES...).
6. **Hospedagem** — feito: Vercel (endereço gratuito). Falta só o domínio próprio, se desejado.

7. **Importação automática (Fase 03.1)** — criar uma chave da Gemini API em projeto Google Cloud **com faturamento ativo** (no gratuito os documentos podem ser usados pela Google) e definir `GEMINI_API_KEY` só no servidor. Testar com comprovantes reais dos bancos usados pelo CJJ antes de liberar. Configurar o titular no primeiro uso.

## Publicação (com aval)

1. Supabase nuvem:
   - ~~link, db push e desligar o cadastro de contas~~ (feito em 15/12/2026);
   - Authentication → URL Configuration: Site URL = domínio final; Redirect URLs = `https://<domínio>/**`;
   - Authentication → Emails: colar os modelos de `supabase/templates/convite.html` e `recuperacao.html` (trocando `{{ .SiteURL }}` se preciso) e configurar o SMTP;
   - senha mínima de 10 caracteres.
2. Variáveis na hospedagem: as do `.env.example`, com `CJJ_PERMITIR_DOCUMENTOS_PROVISORIOS=false`, `HASH_SALT` novo e longo, chave secreta só no servidor.
3. Criar o primeiro administrador: `npm run admin:criar -- --email ... --nome "..." --env .env.producao.local`.
4. Aprovar os documentos legais revisados.
5. Conferir: login, cadastro de teste de adulto e de menor, link do responsável, aprovação, exportação e as três telas.

## Importação real interrompida (15/12/2026)

Às 22:28 uma importação real ficou com status `processando` (arquivo guardado, leitura não concluída), compatível com a queda do servidor de desenvolvimento naquele momento. Os reenvios às 22:39 foram tratados como "já importado antes" porque o registro em andamento trava o mesmo arquivo por 15 minutos. Passado esse prazo, **basta reenviar o arquivo**: o banco marca a tentativa antiga como interrompida e processa de novo, sem duplicar. Os registros reais não foram alterados. Melhoria sugerida (exige migration): mensagem própria para "arquivo ainda em processamento" e remoção do arquivo órfão quando a tentativa expira.

## Desempenho (medido em 15/12/2026)

- **Supabase em Oregon:** cada consulta do Brasil leva ~200 ms de ida e volta (mediana 204 ms; o tempo do banco é desprezível). O custo está no número de consultas em sequência por tela. Feito: sessão em 2 idas (era 3), dashboard em 1 (era 3), perfil do aluno em 4 (eram até 8). Possíveis próximos passos, sem migrar a região: juntar `minhas_academias` + `minhas_permissoes` + perfil numa função só (1 ida por página; precisa de migration) e, ao publicar, hospedar o app na mesma região do banco (ex.: Vercel `pdx1`/`sfo1`), o que tira as idas e voltas do servidor e deixa só a do navegador.
- **Gemini:** o tempo de leitura é dominado pela fila do Google, não pelo arquivo (as imagens de teste custaram ~1.740 tokens cada, independentemente do tamanho). O `gemini-4-hydrogen` devolveu 503 (alta demanda) depois de 17–40 s em todas as tentativas, o que, com a repetição automática, explica os ~84 s. Com `gemini-3.5-flash` e raciocínio reduzido (`thinkingLevel: low`) a mesma leitura levou de 1 a 4 s na maioria das vezes (picos de 16–62 s em horário de demanda), com os mesmos valores lidos. Agora: tempo limite de 60 s por tentativa, 2ª tentativa no modelo reserva, fotos acima de 2048 px/1,5 MB reduzidas só na cópia enviada à IA (o original fica no Storage). Repetir não duplica: nada é gravado antes de a leitura terminar e o banco barra arquivo repetido (SHA-256) e transação repetida (e2e, identificador, autenticação).

## Melhorias registradas (não bloqueiam)

- Na página Configurações no celular, a aba ativa pode ficar fora da área visível da barra de abas (rolagem lateral).
- Os testes E2E gravam alunos "Aluno E2E ..." na academia CJJ **local** (o formulário público atende essa academia). Para limpar: `npm run db:reset`.
- Professores (Fase 02): os testes E2E gravam "Professor E2E ..." na academia CJJ local (limpar com `npm run db:reset`).
- O convite de professor depende do envio de e-mails do Supabase (SMTP próprio em produção, item 5).
- Financeiro (Fase 03): os testes E2E registram movimentações com o administrador temporário e a limpeza do teste as apaga (com comprovantes e registros de auditoria delas). Os R$ 800,00 já no banco **não** foram lançados: devem ser registrados pelo administrador como entradas retroativas, uma por contribuição, com comprovante.
- Importação: os testes automatizados usam leitura simulada (`FINANCEIRO_IA_SIMULADA`, só para arquivos com a marca `CJJ-LEITURA:`). A leitura real pelo Gemini foi conferida em 15/12/2026 com documentos fictícios (print de Pix, TED em PDF, extrato com saldo/agendado/transferência própria, foto do mesmo Pix, imagem ilegível e aviso não financeiro): tudo classificado corretamente, sem dados inventados. Ainda falta conferir com comprovantes reais dos bancos do CJJ. A chave usada no teste foi colada no chat: gerar uma nova antes de publicar.
- O financeiro guarda valores em `numeric(14,2)`; funções e a view devolvem dinheiro como texto exato ("800.00") e a interface calcula em centavos inteiros.
- O campo de data usa o seletor nativo do navegador; em navegadores em inglês aparece no formato mm/dd/aaaa.
