import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { lerEstado, zerarLimiteLogin } from "./apoio/ambiente";

async function entrar(page: Page) {
  await zerarLimiteLogin();
  const { adminEmail, adminSenha } = lerEstado();
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("E-mail").fill(adminEmail);
  await page.getByLabel("Senha", { exact: false }).first().fill(adminSenha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function semRolagemLateral(page: Page) {
  const l = await page.evaluate(() => ({ conteudo: document.documentElement.scrollWidth, janela: window.innerWidth }));
  expect(l.conteudo, "a página rola para o lado").toBeLessThanOrEqual(l.janela + 1);
}

test.describe.configure({ mode: "serial" });

const nome = `Professor E2E ${randomUUID().slice(0, 6)}`;
const whatsapp = `7198${String(Date.now()).slice(-7)}`;

test("cadastro, perfil, busca e exportação de professor", async ({ page, request }, info) => {
  test.skip(info.project.name !== "notebook", "fluxo completo conferido no notebook");
  await entrar(page);
  await page.getByRole("complementary", { name: "Menu principal" }).getByRole("link", { name: "Professores" }).click();
  await expect(page).toHaveURL(/\/admin\/professores$/);
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: "Novo professor" }).click();
  const modal = page.getByRole("dialog", { name: /Novo professor/ });
  await modal.getByLabel("Nome completo").fill(nome);
  await modal.getByLabel("Apelido").fill("Mestre E2E");
  await modal.getByLabel("Data de nascimento").fill("1988-04-10");
  await modal.getByLabel("WhatsApp").fill(whatsapp);

  // Sem função técnica o cadastro não segue (validação no navegador).
  await modal.getByRole("button", { name: "Cadastrar professor" }).click();
  await expect(modal.getByRole("tab", { name: /Vínculo/ })).toHaveAttribute("aria-selected", "true");
  await modal.getByRole("radiogroup", { name: "Função técnica" }).getByRole("radio", { name: "Professor", exact: true }).click();
  await modal.getByRole("radiogroup", { name: "Tipo de vínculo" }).getByRole("radio", { name: "Voluntário" }).click();
  await modal.getByRole("checkbox", { name: "Jiu-Jitsu com kimono" }).click();

  await modal.getByRole("tab", { name: "Disponibilidade" }).click();
  await modal.getByRole("listitem").filter({ hasText: "Segunda-feira" }).getByRole("button", { name: "Horário" }).click();
  await modal.getByRole("tab", { name: "Perfil técnico" }).click();
  await modal.getByRole("radio", { name: "Preta" }).first().click();

  await modal.getByRole("button", { name: "Cadastrar professor" }).click();
  // A primeira compilação da página no modo dev pode passar de 15 s.
  await expect(page).toHaveURL(/\/admin\/professores\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(nome) })).toBeVisible();
  await expect(page.getByText(/^PROF-\d{4}$/).first()).toBeVisible();
  await expect(page.getByText("Sem acesso").first()).toBeVisible();

  // Abas do perfil.
  for (const aba of ["Dados pessoais", "Perfil técnico", "Vínculo profissional", "Disponibilidade", "Documentos", "Acessos e permissões", "Histórico"]) {
    await page.getByRole("navigation", { name: "Seções" }).getByRole("link", { name: aba }).click();
    await expect(page.getByRole("link", { name: aba })).toHaveAttribute("aria-current", "page");
  }
  await expect(page.getByText(/Professor cadastrado com o código PROF-/)).toBeVisible();

  // Busca com espera do debounce.
  await page.goto("/admin/professores");
  await page.waitForLoadState("networkidle");
  await page.getByRole("searchbox", { name: "Buscar professores" }).fill(nome);
  await page.waitForURL(/[?&]q=/);
  await expect(page.getByRole("link", { name: nome })).toBeVisible();

  // Exportação: exige login e respeita filtros.
  expect((await request.get("/api/professores/exportar?formato=csv")).status()).toBe(401);
  const csv = await page.request.get(`/api/professores/exportar?formato=csv&q=${encodeURIComponent(nome)}`);
  expect(csv.status()).toBe(200);
  const texto = await csv.text();
  expect(texto).toContain(nome);
  expect(texto).not.toMatch(/CPF/);
  expect(texto.trim().split("\r\n")).toHaveLength(2);
  expect((await page.request.get("/api/professores/exportar?formato=pdf")).headers()["content-type"]).toBe("application/pdf");
  expect((await page.request.get("/api/professores/exportar?formato=xlsx")).status()).toBe(200);
});

test("professores sem rolagem lateral, nos temas claro e escuro @responsivo", async ({ page }, info) => {
  await entrar(page);
  for (const tema of ["light", "dark"] as const) {
    await page.evaluate((t) => localStorage.setItem("theme", t), tema);
    await page.goto("/admin/professores");
    await page.waitForLoadState("networkidle");
    await semRolagemLateral(page);
    await page.screenshot({ path: `test-results/telas/${info.project.name}-${tema}-professores.png`, fullPage: true });

    await page.getByRole("button", { name: "Novo professor" }).click();
    await expect(page.getByRole("dialog", { name: /Novo professor/ })).toBeVisible();
    await page.getByRole("dialog").getByRole("tab", { name: /Vínculo/ }).click();
    await page.screenshot({ path: `test-results/telas/${info.project.name}-${tema}-professores-modal.png` });
    await page.keyboard.press("Escape");

    const primeiro = page.locator('a[href^="/admin/professores/"]').first();
    if (await primeiro.count()) {
      await page.goto((await primeiro.getAttribute("href"))!);
      await page.waitForLoadState("networkidle");
      await semRolagemLateral(page);
      await page.screenshot({ path: `test-results/telas/${info.project.name}-${tema}-professor-perfil.png`, fullPage: true });
    }
  }
});
