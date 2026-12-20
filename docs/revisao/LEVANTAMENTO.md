# Levantamento geral do CJJ (v1.1.0)

> 2026-12-21 · Revisão feita por 7 agentes da ATOS, só leitura (nenhum código foi alterado) · Consolidado pela orquestração

Este é o resumo para decidir **o que atacar primeiro**. O detalhe de cada achado (arquivo, linha, correção) está no relatório de cada agente, nesta mesma pasta.

## Placar

| Agente | Área | Nota | Achados | Relatório |
|---|---|---|---|---|
| Daniel Tech Lead | Arquitetura e padrões | 7 | 22 (3 altos) | [daniel-tech-lead.md](daniel-tech-lead.md) |
| Sofia UX | Experiência e acessibilidade | 7 | 27 (7 altos) | [sofia-ux.md](sofia-ux.md) |
| Thiago Front | Front-end | 7,5 | 13 | [thiago-front.md](thiago-front.md) |
| João Back | Servidor | 7,5 | 21 | [joao-back.md](joao-back.md) |
| Pedro DBA | Banco de dados | 7 | 16 (**1 crítico**) | [pedro-dba.md](pedro-dba.md) |
| Marcos Security | Segurança e LGPD | 7 | 18 (2 altos) | [marcos-security.md](marcos-security.md) |
| Almeida QA | Testes | 7 | 16 (4 altos, 1 bug real) | [almeida-qa.md](almeida-qa.md) |

**Média: 7,1 de 10.** São 133 achados no total, e muitos se repetem entre agentes (ver a próxima seção).

**Em uma frase:** o núcleo é forte. As permissões são conferidas em 3 camadas (servidor, função do banco e RLS), as academias ficam isoladas, o dinheiro é calculado em centavos e nenhum segredo foi achado no Git. Os problemas estão em volta desse núcleo: falta backup, falta CI, a conta pode ser tomada com uma sessão aberta, a acessibilidade das cores é fraca e a LGPD de menores precisa ser redesenhada antes de abrir o cadastro.

**Suítes rodadas pelo Almeida:** lint ok, tipos ok, 69/69 unidade, 89/89 integração, 29/29 ponta a ponta.

**Conferido pela orquestração no código:** a troca de senha sem a senha atual (`src/modules/auth/acoes.ts:52`), o `.gitignore` que esconde o `.env.example` (linha 59), a política que permite apagar arquivos no Storage (`supabase/migrations/20261215000005_storage.sql:43`) e a falta da pasta `.github/` (sem CI).

## Achados que mais de um agente encontrou

Quando 2 ou 3 especialistas chegam sozinhos ao mesmo ponto, o sinal é forte.

| Assunto | Quem achou | Gravidade |
|---|---|---|
| Troca de senha sem pedir a senha atual | João (BACK-01), Marcos (SEC-03) | Alta |
| Arquivos podem ser apagados direto no Storage, o que fura a regra "nada é excluído" | Pedro (DB-05), João (BACK-02), Marcos (SEC-06) | Alta |
| Sem CI no GitHub Actions | Daniel (DAN-01), Almeida (QA-02) | Alta |
| Sem página de erro nem de "não encontrado" (aparece a tela do Next, em inglês) | Thiago (FRONT-01), Sofia (UX-06), Almeida (QA-05) | Média |
| Código das Server Actions copiado em 4 ou 5 lugares e auditoria que falha calada | Daniel (DAN-04..07), João (BACK-04, 14, 15) | Média |
| Anonimização LGPD pode deixar arquivos sem rastro | Pedro (DB-07), João (BACK-03), Almeida (QA-04, 09) | Alta |
| `sharp` usado sem estar no `package.json` | Daniel, João (BACK-07) | Baixa |
| Busca com `_` funcionando como curinga | João (BACK-10), Almeida (QA-10) | Baixa |
| Arquivos gigantes e telas de aluno e professor duplicadas | Daniel, Thiago (FRONT-04, 05) | Média |

## Ordem de ataque proposta

### Onda 0: proteger o que já está no ar (urgente)

| # | O que | Por quê | Esforço | Quem |
|---|---|---|---|---|
| 0.1 | **Backup do banco** (DB-01, **crítico**) | O plano gratuito do Supabase não faz backup. Hoje, se o banco se perder, perde tudo: CPF, saúde, menores e financeiro. | M | Pedro DBA + você decide onde guardar |
| 0.2 | Trocar a senha do banco e a chave do Gemini | Foram coladas no chat (já pendente) | P | **Você** |
| 0.3 | Travas da conta no painel do Supabase (SEC-03, 04, 14) | Ligar "Secure password change", CAPTCHA e senha mínima de 10 caracteres. Quase sem código. | P | Você, guiado pelo Marcos |
| 0.4 | Corrigir `redefinirSenha` (BACK-01) | Com uma sessão aberta, qualquer pessoa troca a senha e toma a conta | P | João Back |

### Onda 1: base para trabalhar sem medo (próxima versão)

| # | O que | Esforço | Quem |
|---|---|---|---|
| 1.1 | Arrumar `.gitignore` e versionar o `.env.example`, mais a versão do Node (DAN-02, 20) | P | Daniel |
| 1.2 | CI no GitHub Actions: lint, tipos, testes e build a cada push (DAN-01, QA-02) | M | Daniel + Almeida |
| 1.3 | Páginas de erro e de "não encontrado" em português (FRONT-01, UX-06) | P | Thiago |
| 1.4 | **Bug da busca:** "D'Ávila" e "J. Silva" não são encontrados (QA-01), mais o `_` curinga (QA-10) | P | João + Almeida |
| 1.5 | Fuso horário: depois das 21h o banco já acha que é o dia seguinte, o que afeta a idade de menor e as datas (DB-04) | P | Pedro |
| 1.6 | Remover o "apagar direto" do Storage e limitar quem grava auditoria (DB-05, SEC-06, SEC-15) | P | Pedro + Marcos (migration na nuvem com o seu OK) |
| 1.7 | Amarrar o deploy à tag (DAN-03) | P | Daniel (precisa de decisão sua) |

### Onda 2: acessibilidade e experiência

| # | O que | Esforço | Quem |
|---|---|---|---|
| 2.1 | Contraste: o vermelho de erro é ilegível no tema escuro, a borda dos campos quase some e o foco do teclado está fraco (UX-02, 03, 04) | P | Thiago (ajusta 2 ou 3 tons da paleta) |
| 2.2 | Cadastro público: o "voltar" do celular apaga tudo e o erro final some sozinho (UX-01, 10, 11) | M | Thiago |
| 2.3 | Erros engolidos: o usuário clica e nada acontece, ou vê sucesso sem ter dado certo (FRONT-07) | P | Thiago |
| 2.4 | Confirmação padrão com "Cancelar" e "descartar alterações?" (UX-12, 13, 14) | P | Thiago |
| 2.5 | `prefers-reduced-motion` e gráficos carregados só quando necessário (FRONT-02, 03) | P | Thiago |

### Onda 3: qualidade interna (junto com a Fase 04)

- Um "embrulho" único para as Server Actions, com erro e auditoria padronizados, e o `sharp` declarado no `package.json` (DAN-04..07, BACK-04, 07, 14, 15).
- Zod em toda entrada e testes das Server Actions (BACK-05, 06).
- Testes por papel (Administrativo e Professor) e de LGPD (QA-03, 04, 09, 12).
- axe (acessibilidade automática) e ponta a ponta contra o build (QA-06, 07).
- Desempenho do RLS: medido, uma consulta caiu de 3,7 s para 9 ms (DB-02, 03).
- Dividir os arquivos gigantes e tirar as duplicações, uma tela por vez (DAN-08..14, FRONT-04, 05).
- Documentação atualizada, com os ADRs (DAN-11, 12).

### Onda 4: antes de abrir o cadastro ao público (bloqueadores)

- **Fluxo de menores (SEC-01, 02):** hoje o próprio menor digita o WhatsApp do responsável, e quem abre o link pode confirmar com qualquer CPF válido. Os dados de saúde ficam gravados antes do consentimento.
- **Pacote LGPD:**
  - aviso de privacidade visível desde a etapa 1, citando Google, Supabase e Vercel;
  - exportar os dados do titular;
  - prazos de guarda com anonimização automática;
  - anonimização de professor;
  - plano de incidente;
  - (SEC-08, 09, 10, UX-07, 08, 09, 18, DB-06, 07, 09, 10, BACK-03).
- Selo "formulário no ar" e checklist de abertura (UX-05, 17, 20).
- Conferência humana antes de gravar o que a IA leu (SEC-07) e MFA para Administrador (SEC-05).
- Checklist completo de segurança para abrir o cadastro: em [marcos-security.md](marcos-security.md).

## O que só você decide

1. **Backup:** quanto dado se aceita perder (recomendado: no máximo 1 dia) e onde guardar (artefato privado no GitHub Actions ou plano Pro do Supabase).
2. **Deploy:** ligar a Vercel ao GitHub (produção sai só da `main`) ou manter a CLI com um script que exige tag.
3. **Paleta:** liberar o ajuste de 2 ou 3 tons (vermelho no escuro, borda dos campos) para passar na acessibilidade. O preto e dourado continua.
4. **Menores:** como verificar o responsável (recomendado: conferência presencial com documento na primeira aula) e se saúde, emergência e endereço passam a ser preenchidos pelo responsável.
5. **Prazos de guarda (LGPD):** aprovar a sugestão do `PERMISSIONS.md` (rejeitados anonimizados em 6 meses, inativos em 5 anos) ou definir com o advogado.
6. **Usuário nunca é apagado, só desativado** (recomendado).
7. **Quem vê o CPF:** só quem tem `alunos.exportar_sensivel` (recomendado) ou continua como está.
8. **IA no financeiro:** mostrar um resumo para confirmar antes de gravar (recomendado) ou marcar como "a conferir" acima de um valor.
9. **MFA:** obrigatório para todo Administrador (recomendado).
10. **Limite de arquivo:** manter 4 MB e alinhar os textos, ou envio direto ao Storage para arquivos maiores.
11. Autorizar instalar `sharp`, `@vitest/coverage-v8` e axe.

## Perguntas dos agentes para você

- O contato de emergência deve ser obrigatório para todos ou só para menores? (Sofia)
- Para que o CJJ usa o CPF do aluno? (Sofia)
- O projeto do Supabase já ficou pausado alguma vez por falta de uso? (Pedro)
- O projeto do Gemini já está com faturamento ativo? A conta bancária importada é exclusiva do CJJ? (Marcos)
- Quem será o contato de privacidade (encarregado) do CJJ? O CJJ tem advogado para revisar os textos? (Marcos)
- O sócio vai programar no CJJ em breve? Se sim, o CI e o `.env.example` viram urgentes. (Daniel)
- O limite de 30 cadastros por hora por IP pode barrar um evento da igreja feito no mesmo Wi-Fi? (Almeida)

## Sugestão da orquestração

Comece pela **Onda 0**: backup, troca das chaves, travas do Supabase e correção da troca de senha. Ela protege os dados reais de alunos que já estão no banco oficial e custa pouco. Em seguida, a **Onda 1** vira a **v1.2.0**, com o CI ligado, para que tudo o que vier depois seja conferido sozinho.
