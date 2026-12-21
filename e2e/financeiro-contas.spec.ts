import { expect, test } from "@playwright/test";
import { desativarContasDaAcademia, servico } from "./apoio/ambiente";
import { entrarComoAdmin } from "./apoio/login";

/** Contas do CJJ (1.2.0): cadastro, validação, desativação e prints da tela. */

const PRINTS = "docs/prints/contas-cjj";

const entrar = entrarComoAdmin;

test("contas do CJJ: cadastra, valida e desativa @celular", async ({ page }, info) => {
  test.setTimeout(120_000);
  const tela = info.project.name === "celular" ? "390" : "1280";
  const s = servico();
  const { data: acad } = await s.from("academias").select("id").eq("slug", "cjj").single();
  const { data: antes } = await s.from("configuracoes_academia").select("financeiro_titulares, financeiro_conta_exclusiva").eq("academia_id", acad!.id).single();
  await s.from("configuracoes_academia").update({ financeiro_titulares: [], financeiro_conta_exclusiva: true }).eq("academia_id", acad!.id);
  await desativarContasDaAcademia(acad!.id);

  try {
    await entrar(page);
    await page.goto("/admin/financeiro");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Importar documentos" }).click();
    const modal = page.getByRole("dialog", { name: "Importar documentos" });
    await expect(modal.getByRole("heading", { name: "Contas do CJJ" })).toBeVisible();
    await expect(modal.getByText("Nenhuma conta cadastrada.")).toBeVisible();
    await page.screenshot({ path: `${PRINTS}/${tela}-vazio.png` });

    await modal.getByRole("button", { name: "Adicionar conta" }).click();
    const nova = page.getByRole("dialog", { name: "Adicionar conta do CJJ" });
    await nova.getByRole("button", { name: "Adicionar conta" }).click();
    await expect(nova.getByText("Informe o nome do banco")).toBeVisible();
    await expect(nova.getByLabel(/^Banco/)).toBeFocused();
    await page.screenshot({ path: `${PRINTS}/${tela}-erros.png` });

    await nova.getByLabel(/^Banco/).fill("C6 Bank");
    await nova.getByLabel(/Código do banco/).fill("336");
    await nova.getByLabel(/^Agência/).fill("0001");
    await nova.getByLabel(/^Conta com dígito/).fill("1234567-8");
    await nova.getByLabel(/Apelido/).fill("Conta principal");
    await nova.getByRole("button", { name: "Adicionar conta" }).click();
    await expect(modal.getByText("Agência ••01 · Conta ••5678")).toBeVisible();
    await expect(modal.getByText("1234567")).toHaveCount(0);
    await page.screenshot({ path: `${PRINTS}/${tela}-lista.png` });

    await modal.getByRole("button", { name: /Desativar conta/ }).click();
    const conf = page.getByRole("dialog", { name: "Desativar conta" });
    await page.screenshot({ path: `${PRINTS}/${tela}-desativar.png` });
    await conf.getByRole("button", { name: "Desativar" }).click();
    await expect(modal.getByText("Nenhuma conta cadastrada.")).toBeVisible();
  } finally {
    await desativarContasDaAcademia(acad!.id);
    await s.from("configuracoes_academia").update({ financeiro_titulares: antes?.financeiro_titulares ?? [], financeiro_conta_exclusiva: antes?.financeiro_conta_exclusiva ?? true }).eq("academia_id", acad!.id);
  }
});
