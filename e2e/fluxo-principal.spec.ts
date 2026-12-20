import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { ARQUIVO_ESTADO, MAILPIT, lerEstado, zerarLimiteLogin } from "./apoio/ambiente";

const MENSAGEM_SUCESSO =
  "Cadastro realizado com sucesso! Sua inscrição foi recebida pela equipe do CJJ — Jiu-Jitsu de Cristo. Em breve, entraremos em contato com você.";

async function continuar(page: Page) {
  await page.getByRole("button", { name: /Continuar/ }).click();
}

async function escolher(page: Page, grupo: string | RegExp, opcao: string) {
  await page.getByRole("radiogroup", { name: grupo }).getByRole("radio", { name: opcao, exact: true }).click();
}

async function entrar(page: Page) {
  await zerarLimiteLogin();
  const { adminEmail, adminSenha } = lerEstado();
  await page.goto("/login");
  // Só preenche depois que o React assumir a página (clique antes envia o formulário vazio).
  await page.waitForLoadState("networkidle");
  await page.getByLabel("E-mail").fill(adminEmail);
  await page.getByLabel("Senha", { exact: false }).first().fill(adminSenha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test.describe.configure({ mode: "serial" });

const nomeAluno = `Aluno E2E ${randomUUID().slice(0, 6)}`;
// WhatsApp diferente a cada execução (o mesmo número + nascimento marcaria duplicidade).
const whatsappAluno = `7199${String(Date.now()).slice(-7)}`;

test("cadastro público completo de um adulto @celular", async ({ page }) => {
  await page.goto("/cadastro");
  await expect(page.getByRole("heading", { name: "Dados pessoais" })).toBeVisible();

  // Validação da etapa: não avança sem os obrigatórios.
  await continuar(page);
  await expect(page.getByText("Informe o nome completo.").first()).toBeVisible();

  await page.getByLabel("Nome completo").fill(nomeAluno);
  await page.getByLabel("Data de nascimento").fill("10/05/1995");
  await page.getByLabel("WhatsApp").fill(whatsappAluno);
  await continuar(page);

  await expect(page.getByRole("heading", { name: "Endereço" })).toBeVisible();
  await continuar(page);

  await expect(page.getByRole("heading", { name: "Perfil esportivo" })).toBeVisible();
  await escolher(page, "Já praticou Jiu-Jitsu?", "Não");
  await continuar(page);

  await expect(page.getByRole("heading", { name: "Saúde e emergência" })).toBeVisible();
  await escolher(page, "Possui lesão ou restrição?", "Não");
  await escolher(page, "Possui condição de saúde que exija cuidados?", "Não");
  await continuar(page);

  await expect(page.getByRole("heading", { name: "Informações complementares" })).toBeVisible();
  await continuar(page);

  await expect(page.getByRole("heading", { name: "Termos e autorizações" })).toBeVisible();
  for (const caixa of await page.getByRole("checkbox", { name: /Li e aceito/ }).all()) await caixa.click();
  await continuar(page);

  await expect(page.getByRole("heading", { name: "Revisão" })).toBeVisible();
  await expect(page.getByText(nomeAluno)).toBeVisible();
  // Respeita o tempo mínimo de preenchimento do anti-spam.
  await page.waitForTimeout(4000);
  await page.getByRole("button", { name: "Confirmar e enviar cadastro" }).click();

  await expect(page).toHaveURL(/\/cadastro\/sucesso/);
  // A mensagem oficial aparece inteira: a primeira frase como título e o resto logo abaixo.
  const [titulo, resto] = MENSAGEM_SUCESSO.split(/(?<=!)\s/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(titulo);
  await expect(page.getByText(resto, { exact: true })).toBeVisible();
});

test("login, aprovação e matrícula do aluno cadastrado", async ({ page }) => {
  await entrar(page);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await page.goto("/admin/alunos?situacao=pendente");
  await page.getByPlaceholder(/Buscar/).fill(nomeAluno);
  // Espera a busca (com atraso) gravar o termo na URL antes de abrir o aluno.
  await page.waitForURL(/[?&]q=/);
  const linha = page.getByRole("link", { name: nomeAluno }).first();
  await expect(linha).toBeVisible();
  await linha.click();
  // Primeira abertura compila a página no servidor de desenvolvimento.
  await page.waitForURL(/\/admin\/alunos\/[0-9a-f-]{36}/, { timeout: 60_000 });

  await expect(page.getByRole("heading", { name: nomeAluno })).toBeVisible();
  await expect(page.getByText("Pendente").first()).toBeVisible();
  await page.getByRole("button", { name: "Aprovar inscrição" }).click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo.getByText("Aprovar inscrição")).toBeVisible();
  await dialogo.getByRole("button", { name: /^Aprovar$/ }).click();
  await expect(page.getByText(/CJJ-\d{6}/).first()).toBeVisible();
  await expect(page.getByText("Ativo").first()).toBeVisible();
});

test("área administrativa exige login", async ({ page }) => {
  await page.goto("/admin/alunos");
  await expect(page).toHaveURL(/\/login\?proximo=%2Fadmin%2Falunos/);
});

test("recuperação de senha pelo e-mail", async ({ page, request }) => {
  const { adminEmail } = lerEstado();
  await page.goto("/login");
  await page.getByRole("button", { name: "Esqueci minha senha" }).click();
  await page.getByLabel("E-mail").fill(adminEmail);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByText(/Se o e-mail estiver cadastrado/)).toBeVisible();

  // Lê o e-mail no Mailpit do Supabase local.
  let link: string | null = null;
  for (let i = 0; i < 20 && !link; i++) {
    const busca = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${adminEmail}`)}`);
    const { messages } = (await busca.json()) as { messages: { ID: string }[] };
    if (messages?.length) {
      const msg = await request.get(`${MAILPIT}/api/v1/message/${messages[0].ID}`);
      const { HTML } = (await msg.json()) as { HTML: string };
      link = /href="([^"]*\/auth\/confirmar[^"]*)"/.exec(HTML)?.[1]?.replace(/&amp;/g, "&") ?? null;
    }
    if (!link) await page.waitForTimeout(500);
  }
  expect(link, "e-mail de recuperação não chegou").not.toBeNull();

  // O modelo do e-mail usa o site_url do Auth (porta 3600, a do dev server);
  // o E2E roda em porta própria, então o link é aberto no servidor dos testes.
  await page.goto(new URL(link!).pathname + new URL(link!).search);
  await expect(page).toHaveURL(/\/redefinir-senha/);
  const nova = `NovaSenha${Date.now()}`;
  await page.getByLabel("Nova senha").fill(nova);
  await page.getByLabel("Confirme a senha").fill(nova);
  await page.getByRole("button", { name: /Salvar|Alterar|Definir/ }).click();
  await expect(page.getByText(/Senha definida com sucesso/).first()).toBeVisible();
  // Os próximos testes entram com a senha nova.
  fs.writeFileSync(ARQUIVO_ESTADO, JSON.stringify({ ...lerEstado(), adminSenha: nova }));
});

test("sessão aberta com senha não troca a senha sem o link do e-mail", async ({ page }) => {
  await entrar(page);
  // Alguém num computador com a sessão aberta digita o endereço direto.
  await page.goto("/redefinir-senha");
  await expect(page).toHaveURL(/\/admin\/perfil/);
  await expect(page.getByLabel("Confirme a senha")).toHaveCount(0);
});

test("exportação respeita login e filtros", async ({ page, request }) => {
  // Sem sessão: recusado.
  const anonimo = await request.get("/api/alunos/exportar?formato=csv");
  expect(anonimo.status()).toBe(401);

  await entrar(page);
  const csv = await page.request.get(`/api/alunos/exportar?formato=csv&q=${encodeURIComponent(nomeAluno)}`);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const texto = await csv.text();
  expect(texto).toContain(nomeAluno);
  expect(texto.trim().split("\r\n")).toHaveLength(2); // cabeçalho + o aluno filtrado

  const pdf = await page.request.get("/api/alunos/exportar?formato=pdf&situacao=ativo");
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  const xlsx = await page.request.get("/api/alunos/exportar?formato=xlsx");
  expect(xlsx.status()).toBe(200);
  const invalido = await page.request.get("/api/alunos/exportar?formato=exe");
  expect(invalido.status()).toBe(400);
});
