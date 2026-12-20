import { expect, test } from "@playwright/test";
import { entrar, PAINEL, semRolagemLateral } from "./apoio/telas";

const PUBLICAS = ["/", "/cadastro", "/login"];

test("páginas públicas sem rolagem lateral @responsivo", async ({ page }, info) => {
  for (const rota of PUBLICAS) {
    await page.goto(rota);
    await page.waitForLoadState("networkidle");
    await semRolagemLateral(page);
    await page.screenshot({ path: `test-results/telas/${info.project.name}${rota.replace(/\W+/g, "-") || "-inicio"}.png`, fullPage: true });
  }
});

test("painel sem rolagem lateral, nos temas claro e escuro @responsivo", async ({ page }, info) => {
  await entrar(page);
  for (const tema of ["light", "dark"] as const) {
    await page.evaluate((t) => localStorage.setItem("theme", t), tema);
    for (const rota of PAINEL) {
      await page.goto(rota);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("html")).toHaveClass(tema === "dark" ? /dark/ : /^(?!.*dark)/);
      await semRolagemLateral(page);
      await page.screenshot({
        path: `test-results/telas/${info.project.name}-${tema}${rota.replace(/\W+/g, "-")}.png`,
        fullPage: true,
      });
    }
  }
});

test("tema escolhido no perfil é aplicado", async ({ page }) => {
  await entrar(page);
  await page.goto("/admin/perfil");
  await page.getByRole("radio", { name: "Escuro" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("radio", { name: "Claro" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("menu lateral recolhe e expande, nos temas claro e escuro", async ({ page }, info) => {
  test.skip(info.project.name !== "notebook", "menu lateral só existe no notebook");
  await entrar(page);
  const menu = page.getByRole("complementary", { name: "Menu principal" });
  await menu.getByRole("button", { name: "Recolher menu" }).click();
  await expect(menu.getByRole("button", { name: "Expandir menu" })).toBeVisible();
  for (const tema of ["light", "dark"] as const) {
    await page.evaluate((t) => localStorage.setItem("theme", t), tema);
    await page.reload();
    await page.waitForLoadState("networkidle");
    // O cookie mantém o menu recolhido depois de recarregar.
    await expect(menu.getByRole("button", { name: "Expandir menu" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute("aria-current", "page");
    await page.screenshot({ path: `test-results/telas/notebook-${tema}-menu-recolhido.png` });
  }
  await menu.getByRole("button", { name: "Expandir menu" }).click();
  await expect(menu.getByRole("button", { name: "Recolher menu" })).toBeVisible();

  // Clicar na logo também fecha e abre o menu.
  await menu.getByRole("button", { name: /fechar o menu lateral/ }).click();
  await expect(menu.getByRole("button", { name: "Expandir menu" })).toBeVisible();
  await menu.getByRole("button", { name: /abrir o menu lateral/ }).click();
  await expect(menu.getByRole("button", { name: "Recolher menu" })).toBeVisible();
});
