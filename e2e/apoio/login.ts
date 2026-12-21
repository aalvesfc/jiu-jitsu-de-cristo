import { expect, type Page } from "@playwright/test";
import { lerEstado, zerarLimiteLogin } from "./ambiente";

/**
 * Login do administrador de teste que espera a tela "ligar" (hidratar).
 * No servidor de desenvolvimento, clicar em "Entrar" antes disso envia o
 * formulário do jeito antigo do navegador e a página volta para "/login?".
 * Então repete o preenchimento até chegar em /admin (sem espera fixa).
 */
export async function entrarComoAdmin(page: Page) {
  await zerarLimiteLogin();
  const { adminEmail, adminSenha } = lerEstado();
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await expect(async () => {
    if (!/\/admin/.test(page.url())) {
      await zerarLimiteLogin();
      await page.getByLabel("E-mail").fill(adminEmail);
      await page.getByLabel("Senha", { exact: false }).first().fill(adminSenha);
      await page.getByRole("button", { name: "Entrar" }).click();
    }
    await expect(page).toHaveURL(/\/admin$/, { timeout: 6000 });
  }).toPass({ timeout: 60_000 });
}
