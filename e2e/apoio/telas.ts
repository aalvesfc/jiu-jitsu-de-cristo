import { expect, type Page } from "@playwright/test";
import { lerEstado, zerarLimiteLogin } from "./ambiente";

export async function semRolagemLateral(page: Page) {
  const largura = await page.evaluate(() => ({
    conteudo: document.documentElement.scrollWidth,
    // clientWidth: no celular emulado o innerWidth estica junto com a página.
    janela: document.documentElement.clientWidth,
  }));
  expect(largura.conteudo, "a página rola para o lado").toBeLessThanOrEqual(largura.janela + 1);
}

export async function entrar(page: Page) {
  await zerarLimiteLogin();
  const { adminEmail, adminSenha } = lerEstado();
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("E-mail").fill(adminEmail);
  await page.getByLabel("Senha", { exact: false }).first().fill(adminSenha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

export const PAINEL = ["/admin", "/admin/alunos", "/admin/professores", "/admin/configuracoes", "/admin/configuracoes?aba=usuarios", "/admin/perfil"];
