import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { lerEstado, servico, zerarLimiteLogin } from "./apoio/ambiente";

/**
 * Importação automática com leitura simulada (FINANCEIRO_IA_SIMULADA=true no
 * ambiente local): cada arquivo de teste traz a leitura embutida numa linha
 * "CJJ-LEITURA:<base64>". Todo arquivo de teste traz a marca, então a chamada real ao Gemini não é feita.
 */

const TITULAR = "Tesouraria CJJ E2E";
// Nomes únicos por execução: sobras de execuções interrompidas não confundem a busca.
const RODADA = randomUUID().slice(0, 6).toUpperCase();
const ANA = `Ana E2E ${RODADA}`;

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

function centavos(texto: string) {
  const limpo = texto.replace(/[^\d,−-]/g, "");
  const negativo = /[−-]/.test(limpo);
  const [i, d = "0"] = limpo.replace(/[−-]/g, "").split(",");
  return (negativo ? -1 : 1) * (Number(i) * 100 + Number(d.padEnd(2, "0")));
}

const marca = (leitura: unknown) => `CJJ-LEITURA:${Buffer.from(JSON.stringify(leitura)).toString("base64")}`;
const e2e = () => `E${randomUUID().replace(/-/g, "").toUpperCase().slice(0, 31)}`;
const comprovante = (pagador: string, valor: string) => ({
  tipo_documento: "comprovante",
  legivel: true,
  movimentacoes: [{ valor, data: "2026-12-05", hora: "14:30:00", pagador, recebedor: TITULAR, forma: "pix", situacao: "concluida", e2e_id: e2e() }],
});

// Cada execução gera arquivos com conteúdo único (o hash decide a duplicidade).
const pdf = (texto: string) => Buffer.from(`%PDF-1.4\n% ${texto}\n%%EOF\n`);
const png = (texto: string) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`\n${texto}\n`)]);

test.describe.configure({ mode: "serial" });

test("importa extratos e comprovantes sem confirmação, sem duplicar na reimportação", async ({ page }, info) => {
  test.skip(info.project.name !== "notebook", "fluxo completo conferido no notebook");
  test.setTimeout(180_000);
  const s = servico();
  const { data: acad } = await s.from("academias").select("id").eq("slug", "cjj").single();
  const { data: antes } = await s.from("configuracoes_academia").select("financeiro_titulares, financeiro_conta_exclusiva").eq("academia_id", acad!.id).single();
  await s.from("configuracoes_academia").update({ financeiro_titulares: [], financeiro_conta_exclusiva: true }).eq("academia_id", acad!.id);

  try {
    await entrar(page);
    await page.goto("/admin/financeiro");
    await page.waitForLoadState("networkidle");
    const saldoInicial = centavos((await page.getByTestId("saldo-disponivel").textContent()) ?? "");

    // Primeira vez: pede o titular que recebe os recursos.
    await page.getByRole("button", { name: "Importar documentos" }).click();
    const modal = page.getByRole("dialog", { name: "Importar documentos" });
    await modal.getByLabel(/Nome do titular/).fill(TITULAR);
    await modal.getByRole("button", { name: "Salvar titular" }).click();
    await expect(modal.getByText(`Titular do CJJ: ${TITULAR}.`)).toBeVisible();

    const arquivos = [
      { name: "pix-ana.pdf", mimeType: "application/pdf", buffer: pdf(marca(comprovante(ANA, "300.00"))) },
      { name: "print-bruno.png", mimeType: "image/png", buffer: png(marca(comprovante(`Bruno E2E ${RODADA}`, "500.00"))) },
      { name: "foto-borrada.pdf", mimeType: "application/pdf", buffer: pdf(`${marca({ tipo_documento: "comprovante", legivel: false, movimentacoes: [] })}\n% ${e2e()}`) },
    ];
    await modal.getByLabel("Selecionar arquivos para importar").setInputFiles(arquivos);
    await modal.getByRole("button", { name: "Enviar 3 arquivos" }).click();

    // Sem etapa de aprovação: vai direto ao resumo.
    await expect(modal.getByText("Importação parcialmente concluída")).toBeVisible({ timeout: 60_000 });
    const resumo = modal.locator("dl");
    await expect(resumo.getByText("Movimentações cadastradas").locator("..")).toContainText("2");
    await expect(resumo.getByText("Total de entradas").locator("..")).toContainText("R$ 800,00");
    await expect(resumo.getByText("Pendências").locator("..")).toContainText("1");
    await modal.getByRole("button", { name: "Concluir" }).click();
    await expect.poll(async () => centavos((await page.getByTestId("saldo-disponivel").textContent()) ?? "")).toBe(saldoInicial + 80000);

    // Reimportar os mesmos arquivos não duplica o saldo.
    await page.getByRole("button", { name: "Importar documentos" }).click();
    await modal.getByLabel("Selecionar arquivos para importar").setInputFiles(arquivos);
    await modal.getByRole("button", { name: "Enviar 3 arquivos" }).click();
    // Tudo repetido: o sistema não diz que cadastrou.
    await expect(modal.getByText("Nenhuma movimentação nova para cadastrar")).toBeVisible({ timeout: 60_000 });
    await expect(resumo.getByText("Duplicidades ignoradas").locator("..")).toContainText("3");
    await expect(resumo.getByText("Movimentações cadastradas").locator("..")).toContainText("0");
    await modal.getByRole("button", { name: "Concluir" }).click();
    await page.reload();
    await expect.poll(async () => centavos((await page.getByTestId("saldo-disponivel").textContent()) ?? "")).toBe(saldoInicial + 80000);

    // Comprovante individual: mensagem própria.
    await page.getByRole("button", { name: "Importar documentos" }).click();
    await modal.getByLabel("Selecionar arquivos para importar").setInputFiles({
      name: "pix-carla.pdf",
      mimeType: "application/pdf",
      buffer: pdf(marca(comprovante(`Carla E2E ${RODADA}`, "10.00"))),
    });
    await modal.getByRole("button", { name: "Enviar arquivo" }).click();
    await expect(modal.getByText("Comprovante cadastrado com sucesso!")).toBeVisible({ timeout: 60_000 });
    await modal.getByRole("button", { name: "Concluir" }).click();

    // Lançamento importado na lista, com comprovante vinculado.
    const linha = page.getByRole("row").filter({ hasText: ANA });
    await expect(linha.getByText("+ R$ 300,00")).toBeVisible();
    await expect(linha.getByText("Contribuição para compra do tatame")).toBeVisible();

    // Pendência: aviso na página, histórico e descarte.
    await page.getByRole("link", { name: /pendência.* de importação/ }).click();
    const historico = page.getByRole("dialog", { name: "Importações" });
    await expect(historico.getByText("Documento ilegível ou incompleto.")).toBeVisible();
    await historico.getByRole("button", { name: "Descartar" }).first().click();
    await page.getByRole("dialog", { name: "Descartar pendência" }).getByRole("button", { name: "Descartar" }).click();
    await expect(historico.getByText("Nenhuma pendência.", { exact: false })).toBeVisible();
    await historico.getByRole("tab", { name: "Histórico" }).click();
    await expect(historico.getByText("pix-ana.pdf").first()).toBeVisible();
    await expect(historico.getByText("Arquivo já importado antes (ignorado)").first()).toBeVisible();
  } finally {
    await s
      .from("configuracoes_academia")
      .update({ financeiro_titulares: antes?.financeiro_titulares ?? [], financeiro_conta_exclusiva: antes?.financeiro_conta_exclusiva ?? true })
      .eq("academia_id", acad!.id);
  }
});

test("importação nas três telas e nos dois temas @responsivo", async ({ page }, info) => {
  await entrar(page);
  for (const tema of ["light", "dark"] as const) {
    await page.evaluate((t) => localStorage.setItem("theme", t), tema);
    await page.goto("/admin/financeiro");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Importar documentos" }).click();
    await expect(page.getByRole("dialog", { name: "Importar documentos" })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/telas/${info.project.name}-${tema}-financeiro-importar.png` });
    await page.keyboard.press("Escape");
    await page.goto("/admin/financeiro?importacoes=importacoes");
    await expect(page.getByRole("dialog", { name: "Importações" })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/telas/${info.project.name}-${tema}-financeiro-importacoes.png` });
  }
});
