import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { lerEstado, servico, zerarLimiteLogin } from "./apoio/ambiente";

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

/** "R$ 1.234,56" → centavos. */
function centavos(texto: string) {
  const limpo = texto.replace(/[^\d,−-]/g, "");
  const negativo = /[−-]/.test(limpo);
  const [i, d = "0"] = limpo.replace(/[−-]/g, "").split(",");
  return (negativo ? -1 : 1) * (Number(i) * 100 + Number(d.padEnd(2, "0")));
}

test.describe.configure({ mode: "serial" });

const contribuinte = `Contribuinte E2E ${randomUUID().slice(0, 6)}`;

test("entrada, saída, detalhes, cancelamento e prestação de contas", async ({ page, request }, info) => {
  test.skip(info.project.name !== "notebook", "fluxo completo conferido no notebook");
  test.setTimeout(180_000);
  await entrar(page);
  await page.getByRole("complementary", { name: "Menu principal" }).getByRole("link", { name: "Financeiro" }).click();
  await expect(page).toHaveURL(/\/admin\/financeiro$/, { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  const saldoInicial = centavos((await page.getByTestId("saldo-disponivel").textContent()) ?? "");

  // Nova entrada: descrição sugerida, data de hoje, valor com máscara.
  await page.getByRole("button", { name: "Nova entrada" }).click();
  const modal = page.getByRole("dialog", { name: "Nova entrada" });
  await expect(modal.getByLabel("Descrição")).toHaveValue("Contribuição para compra do tatame");
  await expect(modal.getByLabel("Data")).toHaveValue(/^\d{2}\/\d{2}\/\d{4}$/);
  await modal.getByRole("button", { name: "Registrar entrada" }).click();
  await expect(modal.getByText("Informe o nome do contribuinte.")).toBeVisible();
  await modal.getByLabel("Nome do contribuinte").fill(contribuinte);
  await modal.getByLabel("Valor (R$)").pressSequentially("25050");
  await expect(modal.getByLabel("Valor (R$)")).toHaveValue("250,50");
  await modal.getByLabel("Data").fill("01122026");
  await expect(modal.getByLabel("Data")).toHaveValue("01/12/2026");
  await modal.getByRole("radiogroup", { name: "Forma de pagamento" }).getByRole("radio", { name: "Pix" }).click();
  await modal.locator('input[type="file"]').setInputFiles({
    name: "recibo.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%E2E\n"),
  });
  await modal.getByRole("button", { name: "Registrar entrada" }).click();
  await expect(modal).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText("Entrada registrada.")).toBeVisible();
  await expect(page.getByTestId("saldo-disponivel")).toHaveText(/R\$/);
  await expect.poll(async () => centavos((await page.getByTestId("saldo-disponivel").textContent()) ?? "")).toBe(saldoInicial + 25050);

  // Busca e detalhes (comprovante anexado e histórico).
  await page.getByRole("searchbox", { name: "Buscar movimentações" }).fill(contribuinte);
  await page.waitForURL(/[?&]q=/);
  const linha = page.getByRole("row").filter({ hasText: contribuinte });
  await expect(linha).toHaveCount(1);
  await expect(linha.getByText("+ R$ 250,50")).toBeVisible();
  await linha.getByRole("button", { name: /^Ações:/ }).click();
  await page.getByRole("menuitem", { name: "Ver detalhes" }).click();
  const detalhes = page.getByRole("dialog", { name: /Entrada/ });
  await expect(detalhes.getByText("recibo.pdf").first()).toBeVisible();
  await expect(detalhes.getByText("Entrada registrada")).toBeVisible();

  // Edição a partir dos detalhes: o histórico guarda antes e depois.
  await detalhes.getByRole("button", { name: "Editar" }).click();
  const edicao = page.getByRole("dialog", { name: "Editar entrada" });
  await expect(edicao.getByLabel("Valor (R$)")).toHaveValue("250,50");
  await edicao.getByLabel("Valor (R$)").fill("");
  await edicao.getByLabel("Valor (R$)").pressSequentially("30000");
  await edicao.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(edicao).toBeHidden({ timeout: 30_000 });
  await expect(linha.getByText("+ R$ 300,00")).toBeVisible();

  // Prestação de contas em PDF (sem nomes por padrão).
  expect((await request.get("/api/financeiro/prestacao?todo=1")).status()).toBe(401);
  await page.getByRole("button", { name: "Prestação de contas" }).click();
  const prestacao = page.getByRole("dialog", { name: "Prestação de contas" });
  await expect(prestacao.getByRole("checkbox", { name: /Mostrar o nome/ })).not.toBeChecked();
  await prestacao.getByRole("checkbox", { name: "Todo o período" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), prestacao.getByRole("button", { name: "Gerar relatório PDF" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^prestacao-de-contas-.*\.pdf$/);
  const pdf = await page.request.get("/api/financeiro/prestacao?todo=1");
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  // Cancelamento com motivo: sai do saldo e continua consultável.
  await linha.getByRole("button", { name: /^Ações:/ }).click();
  await page.getByRole("menuitem", { name: "Cancelar" }).click();
  const cancelar = page.getByRole("dialog", { name: "Cancelar movimentação" });
  await cancelar.getByLabel(/Motivo/).fill("Teste automatizado");
  await cancelar.getByRole("button", { name: "Cancelar movimentação" }).click();
  await expect(cancelar).toBeHidden();
  await expect.poll(async () => centavos((await page.getByTestId("saldo-disponivel").textContent()) ?? "")).toBe(saldoInicial);
  await expect(page.getByRole("row").filter({ hasText: contribuinte })).toHaveCount(0);
  await page.getByRole("button", { name: /Filtros/ }).click();
  await page.getByRole("checkbox", { name: "Mostrar canceladas" }).click();
  await page.waitForURL(/canceladas=1/);
  await expect(page.getByRole("row").filter({ hasText: contribuinte }).getByText("Cancelada")).toBeVisible();

  // Saída maior que o saldo pede confirmação.
  await page.getByRole("button", { name: "Nova saída" }).click();
  const saida = page.getByRole("dialog", { name: "Nova saída" });
  await saida.getByLabel("Descrição").fill("Despesa E2E acima do saldo");
  await saida.getByLabel("Valor (R$)").pressSequentially("99999999999");
  await saida.getByRole("radiogroup", { name: "Forma de pagamento" }).getByRole("radio", { name: "Cartão" }).click();
  await saida.getByRole("button", { name: "Registrar saída" }).click();
  await expect(saida.getByText("Saída maior que o saldo disponível")).toBeVisible();
  await saida.getByRole("button", { name: "Revisar" }).click();
  await saida.getByRole("button", { name: "Cancelar" }).click();
  await expect(saida).toBeHidden();

  // Painel: indicador de saldo com link.
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: /Saldo disponível/ })).toHaveAttribute("href", "/admin/financeiro");
});

test("financeiro sem rolagem lateral, nos temas claro e escuro @responsivo", async ({ page }, info) => {
  // Movimentações de exemplo (removidas pela limpeza, que apaga o que o administrador de teste registrou).
  const { adminId } = lerEstado();
  const s = servico();
  const { data: acad } = await s.from("academias").select("id").eq("slug", "cjj").single();
  const base = { academia_id: acad!.id, criado_por: adminId, atualizado_por: adminId };
  await s.from("financeiro_movimentacoes").insert([
    { ...base, tipo: "entrada", nome_pessoa: "Contribuinte E2E Exemplo", valor: 500, data_movimentacao: "2026-12-01", descricao: "Contribuição para compra do tatame", forma_pagamento: "pix" },
    { ...base, tipo: "saida", nome_pessoa: "Loja E2E de Tatames", valor: 120.5, data_movimentacao: "2026-12-02", descricao: "Sinal do tatame (E2E)", forma_pagamento: "cartao" },
  ]);
  await entrar(page);
  for (const tema of ["light", "dark"] as const) {
    await page.evaluate((t) => localStorage.setItem("theme", t), tema);
    await page.goto("/admin/financeiro");
    await page.waitForLoadState("networkidle");
    await semRolagemLateral(page);
    await page.screenshot({ path: `test-results/telas/${info.project.name}-${tema}-financeiro.png`, fullPage: true });

    await page.getByRole("button", { name: "Nova entrada" }).click();
    await expect(page.getByRole("dialog", { name: "Nova entrada" })).toBeVisible();
    await page.screenshot({ path: `test-results/telas/${info.project.name}-${tema}-financeiro-entrada.png` });
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: /Prestação de contas|Relatório/ }).click();
    await expect(page.getByRole("dialog", { name: "Prestação de contas" })).toBeVisible();
    await page.screenshot({ path: `test-results/telas/${info.project.name}-${tema}-financeiro-prestacao.png` });
    await page.keyboard.press("Escape");
  }
});
