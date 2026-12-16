import { expect, test } from "@playwright/test";
import { entrar, PAINEL, semRolagemLateral } from "./apoio/telas";

// Execução longa (dezenas de telas): o rastro do Playwright se perdia ao fechar.
test.use({ trace: "off" });

/**
 * Varredura completa: todas as telas do painel, cada aba (?aba=), os perfis de
 * aluno e professor e o primeiro modal de cada tela, nos dois temas. Falha se
 * algo rolar para o lado ou se um modal passar da largura da tela.
 */
test("varredura de todas as telas, abas e modais @responsivo", async ({ page }, info) => {
  test.setTimeout(1_500_000);
  await entrar(page);
  const visitadas = new Set<string>();
  const fila = [...PAINEL, "/admin/financeiro"];
  // Perfis: o primeiro aluno e o primeiro professor da lista.
  for (const lista of ["/admin/alunos", "/admin/professores"]) {
    await page.goto(lista);
    await page.waitForLoadState("networkidle");
    const href = await page.locator(`main a[href^="${lista}/"]`).first().getAttribute("href").catch(() => null);
    if (href) fila.push(href.split("?")[0]);
  }
  for (const tema of ["light", "dark"] as const) {
    await page.evaluate((t) => localStorage.setItem("theme", t), tema);
    visitadas.clear();
    const pendentes = [...fila];
    while (pendentes.length) {
      const rota = pendentes.shift()!;
      if (visitadas.has(rota)) continue;
      visitadas.add(rota);
      await page.goto(rota);
      await page.waitForLoadState("networkidle");
      await semRolagemLateral(page);
      // Abas da tela entram na fila (só na primeira visita da rota base).
      if (!rota.includes("?")) {
        for (const aba of await page.locator('main a[href*="?aba="]').evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""))) {
          if (aba && !visitadas.has(aba)) pendentes.push(aba);
        }
      }
      const nome = `${info.project.name}-${tema}${rota.replace(/\W+/g, "-")}`;
      await page.screenshot({ path: `test-results/varredura/${nome}.png`, fullPage: true });
      // Primeiro botão que abre modal (Novo..., Adicionar..., Lançar...).
      const abrir = page.locator("main").getByRole("button", { name: /^(Novo|Nova|Adicionar|Lançar|Cadastrar|Convidar)/ }).first();
      if (await abrir.isVisible().catch(() => false)) {
        // Botão coberto ou desabilitado não trava a varredura.
        const abriu = await abrir.click({ timeout: 5_000 }).then(() => true, () => false);
        const modal = page.getByRole("dialog");
        if (abriu && (await modal.waitFor({ state: "visible", timeout: 5_000 }).then(() => true, () => false))) {
          await page.waitForTimeout(500); // fim da animação de abertura
          const caixa = await modal.boundingBox();
          const janela = { width: await page.evaluate(() => document.documentElement.clientWidth) };
          expect(caixa, `modal de ${rota}`).not.toBeNull();
          expect(caixa!.x, `modal de ${rota} sai pela esquerda`).toBeGreaterThanOrEqual(-1);
          expect(caixa!.x + caixa!.width, `modal de ${rota} sai pela direita`).toBeLessThanOrEqual(janela.width + 1);
          await semRolagemLateral(page);
          await page.screenshot({ path: `test-results/varredura/${nome}-modal.png` });
          await page.keyboard.press("Escape");
        }
      }
    }
  }
  console.log(`[${info.project.name}] telas conferidas por tema: ${[...visitadas].join(", ")}`);
});
