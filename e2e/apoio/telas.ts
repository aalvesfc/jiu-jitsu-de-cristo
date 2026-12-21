import { expect, type Page } from "@playwright/test";
import { entrarComoAdmin } from "./login";

export async function semRolagemLateral(page: Page) {
  const largura = await page.evaluate(() => ({
    conteudo: document.documentElement.scrollWidth,
    // clientWidth: no celular emulado o innerWidth estica junto com a página.
    janela: document.documentElement.clientWidth,
  }));
  expect(largura.conteudo, "a página rola para o lado").toBeLessThanOrEqual(largura.janela + 1);
}

export async function entrar(page: Page) {
  await entrarComoAdmin(page);
}

export const PAINEL = ["/admin", "/admin/alunos", "/admin/professores", "/admin/configuracoes", "/admin/configuracoes?aba=usuarios", "/admin/perfil"];
