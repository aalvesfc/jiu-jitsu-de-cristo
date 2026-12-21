import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { desativarContasDaAcademia, servico } from "./apoio/ambiente";
import { entrarComoAdmin } from "./apoio/login";
import { semRolagemLateral } from "./apoio/telas";

/**
 * Contas do CJJ (1.2.0), ponta a ponta com leitura simulada (CJJ-LEITURA):
 *  - caso real do Pix de R$ 100,00 (XP do titular para a C6 do CJJ) vira ENTRADA;
 *  - transferência entre duas contas do CJJ aparece no resumo e não muda o saldo;
 *  - documento ignorado é liberado e reenviado.
 * Nomes e contas são os do caso relatado pelo próprio titular.
 */

const TITULAR = "Jose Carlos da Silva";
const marca = (leitura: unknown) => `CJJ-LEITURA:${Buffer.from(JSON.stringify(leitura)).toString("base64")}`;
const e2e = () => `E${randomUUID().replace(/-/g, "").toUpperCase().slice(0, 31)}`;
const pdf = (texto: string) => Buffer.from(`%PDF-1.4\n% ${texto}\n%%EOF\n`);
const pix = (extra: Record<string, unknown>) => ({
  valor: "100.00",
  natureza: "desconhecida",
  data: "2026-12-10",
  hora: "15:58:00",
  pagador: TITULAR,
  recebedor: TITULAR,
  banco_origem: null,
  banco_destino: null,
  banco_codigo_origem: null,
  agencia_origem: null,
  conta_origem: null,
  banco_codigo_destino: null,
  agencia_destino: null,
  conta_destino: null,
  forma: "pix",
  situacao: "concluida",
  saldo: false,
  e2e_id: e2e(),
  ...extra,
});
const XP = { banco_origem: "XP Investimentos", banco_codigo_origem: "102", agencia_origem: "0001", conta_origem: "1234567" };
const C6 = { banco_destino: "Banco C6 S.A.", banco_codigo_destino: "336", agencia_destino: "0001", conta_destino: "87654321" };
const leitura = (m: Record<string, unknown>) => ({ tipo_documento: "comprovante", legivel: true, titular_extrato: null, conta_extrato: null, movimentacoes: [m] });
const arquivo = (nome: string, l: unknown) => ({ name: nome, mimeType: "application/pdf", buffer: pdf(`${marca(l)}\n% ${randomUUID()}`) });

const entrar = entrarComoAdmin;

function centavos(texto: string) {
  const limpo = texto.replace(/[^\d,−-]/g, "");
  const negativo = /[−-]/.test(limpo);
  const [i, d = "0"] = limpo.replace(/[−-]/g, "").split(",");
  return (negativo ? -1 : 1) * (Number(i) * 100 + Number(d.padEnd(2, "0")));
}

/** Abre o modal de importação; no servidor de desenvolvimento o clique pode chegar antes de a tela "ligar" (hidratar), então repete até o modal aparecer. */
async function abrirImportar(page: Page) {
  const modal = page.getByRole("dialog", { name: "Importar documentos" });
  await expect(async () => {
    if (!(await modal.isVisible())) await page.getByRole("button", { name: "Importar documentos" }).click();
    await expect(modal).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 45_000 });
  return modal;
}

async function adicionarConta(page: Page, c: { banco: string; codigo: string; agencia: string; conta: string; apelido: string }) {
  const modal = page.getByRole("dialog", { name: "Importar documentos" });
  // Com o titular já configurado, as contas ficam atrás do "Alterar".
  await modal.getByRole("button", { name: "Alterar" }).click();
  await modal.getByRole("button", { name: "Adicionar conta" }).click();
  const nova = page.getByRole("dialog", { name: "Adicionar conta do CJJ" });
  await nova.getByLabel(/^Banco/).fill(c.banco);
  await nova.getByLabel(/Código do banco/).fill(c.codigo);
  await nova.getByLabel(/^Agência/).fill(c.agencia);
  await nova.getByLabel(/^Conta com dígito/).fill(c.conta);
  await nova.getByLabel(/Apelido/).fill(c.apelido);
  await nova.getByRole("button", { name: "Adicionar conta" }).click();
  await expect(nova).toBeHidden();
  await modal.getByRole("button", { name: "Salvar titular" }).click();
  await expect(modal.getByText(`Titular do CJJ: ${TITULAR}.`)).toBeVisible();
}

async function enviar(page: Page, arq: ReturnType<typeof arquivo>, aberto = false) {
  const modal = aberto ? page.getByRole("dialog", { name: "Importar documentos" }) : await abrirImportar(page);
  await modal.getByLabel("Selecionar arquivos para importar").setInputFiles(arq);
  await modal.getByRole("button", { name: "Enviar arquivo" }).click();
  return modal;
}

test.describe.configure({ mode: "serial" });

test("caso real: Pix de R$ 100,00 da XP para a C6 do CJJ vira entrada; entre contas do CJJ não muda o saldo", async ({ page }, info) => {
  test.skip(info.project.name !== "notebook", "fluxo completo conferido no notebook");
  test.setTimeout(180_000);
  const s = servico();
  const { data: acad } = await s.from("academias").select("id").eq("slug", "cjj").single();
  const { data: antes } = await s.from("configuracoes_academia").select("financeiro_titulares, financeiro_conta_exclusiva").eq("academia_id", acad!.id).single();
  await s.from("configuracoes_academia").update({ financeiro_titulares: [TITULAR], financeiro_conta_exclusiva: true }).eq("academia_id", acad!.id);
  await desativarContasDaAcademia(acad!.id);

  try {
    await entrar(page);
    await page.goto("/admin/financeiro");
    await page.waitForLoadState("networkidle");
    const saldoInicial = centavos((await page.getByTestId("saldo-disponivel").textContent()) ?? "");

    await abrirImportar(page);
    await adicionarConta(page, { banco: "Banco C6", codigo: "336", agencia: "0001", conta: "87654321", apelido: "C6 do CJJ" });
    expect((await s.from("financeiro_contas").select("id").eq("academia_id", acad!.id).eq("ativa", true)).data).toHaveLength(1);

    // O comprovante do caso real.
    const modal = await enviar(page, arquivo("comprovante-c6.pdf", leitura(pix({ ...XP, ...C6 }))), true);
    await expect(modal.getByText("Comprovante cadastrado com sucesso!")).toBeVisible({ timeout: 60_000 });
    await modal.getByRole("button", { name: "Concluir" }).click();
    await expect.poll(async () => centavos((await page.getByTestId("saldo-disponivel").textContent()) ?? "")).toBe(saldoInicial + 10000);
    await page.reload();
    const linha = page.getByRole("row").filter({ hasText: TITULAR }).filter({ hasText: "+ R$ 100,00" }).first();
    await expect(linha).toBeVisible();

    // Segunda conta do CJJ (XP): o Pix entre as duas não é entrada nem saída.
    await abrirImportar(page);
    await adicionarConta(page, { banco: "XP Investimentos", codigo: "102", agencia: "0001", conta: "1234567", apelido: "XP do CJJ" });
    const nomeInterna = `transferencia-interna-${randomUUID().slice(0, 6)}.pdf`;
    const m2 = await enviar(page, arquivo(nomeInterna, leitura(pix({ ...XP, ...C6, hora: "16:10:00" }))), true);
    await expect(m2.getByText("Transferências entre contas do CJJ (o saldo não muda)").locator("..")).toContainText("1", { timeout: 60_000 });
    await expect(m2.getByText("Movimentações cadastradas").locator("..")).toContainText("0");
    await expect(m2.getByText("Pendências")).toHaveCount(0);
    await page.screenshot({ path: "test-results/telas/notebook-contas-resumo-interna.png" });
    await m2.getByRole("button", { name: "Concluir" }).click();
    await page.reload();
    await expect.poll(async () => centavos((await page.getByTestId("saldo-disponivel").textContent()) ?? "")).toBe(saldoInicial + 10000);

    // O histórico mostra a transferência interna.
    await page.goto("/admin/financeiro?importacoes=importacoes");
    const hist = page.getByRole("dialog", { name: "Importações" });
    await hist.getByRole("tab", { name: "Histórico" }).click();
    await expect(hist.getByRole("listitem").filter({ hasText: nomeInterna }).getByText(/1 transferência\(s\) entre contas do CJJ \(o saldo não muda\)/)).toBeVisible();
  } finally {
    await desativarContasDaAcademia(acad!.id);
    await s.from("configuracoes_academia").update({ financeiro_titulares: antes?.financeiro_titulares ?? [], financeiro_conta_exclusiva: antes?.financeiro_conta_exclusiva ?? true }).eq("academia_id", acad!.id);
  }
});

test("documento ignorado: libera para novo envio e reenvia sem cair em 'já importado'", async ({ page }, info) => {
  test.skip(info.project.name !== "notebook", "fluxo completo conferido no notebook");
  test.setTimeout(180_000);
  const s = servico();
  const { data: acad } = await s.from("academias").select("id").eq("slug", "cjj").single();
  const { data: antes } = await s.from("configuracoes_academia").select("financeiro_titulares, financeiro_conta_exclusiva").eq("academia_id", acad!.id).single();
  await s.from("configuracoes_academia").update({ financeiro_titulares: [TITULAR], financeiro_conta_exclusiva: true }).eq("academia_id", acad!.id);

  try {
    await entrar(page);
    await page.goto("/admin/financeiro");
    await page.waitForLoadState("networkidle");
    const nome = `agendado-${randomUUID().slice(0, 6)}.pdf`;
    const arq = { ...arquivo(nome, leitura(pix({ ...XP, ...C6, situacao: "agendada" }))) };

    // Pagamento agendado não gera lançamento: o documento fica "ignorado".
    let modal = await enviar(page, arq);
    await expect(modal.getByText("Nenhuma movimentação nova para cadastrar")).toBeVisible({ timeout: 60_000 });
    await modal.getByRole("button", { name: "Concluir" }).click();

    // Mandar de novo, sem liberar: o sistema reconhece o arquivo.
    modal = await enviar(page, arq);
    await expect(modal.getByText("Duplicidades ignoradas").locator("..")).toContainText("1", { timeout: 60_000 });
    await modal.getByRole("button", { name: "Concluir" }).click();

    // Liberar pelo histórico.
    await page.goto("/admin/financeiro?importacoes=importacoes");
    const hist = page.getByRole("dialog", { name: "Importações" });
    await hist.getByRole("tab", { name: "Histórico" }).click();
    const item = hist.getByRole("listitem").filter({ hasText: nome }).filter({ has: page.getByRole("button", { name: "Liberar para novo envio" }) });
    await item.getByRole("button", { name: "Liberar para novo envio" }).click();
    const conf = page.getByRole("dialog", { name: "Liberar para novo envio" });
    await expect(conf.getByText(`${nome} não gerou nenhum lançamento`)).toBeVisible();
    await conf.getByRole("button", { name: "Liberar" }).click();
    await expect(conf).toBeHidden();
    await expect(hist.getByRole("listitem").filter({ hasText: nome }).getByRole("button", { name: "Liberar para novo envio" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Reenvio: o arquivo é lido outra vez (não é "duplicado").
    modal = await enviar(page, arq);
    await expect(modal.getByText("Nenhuma movimentação nova para cadastrar")).toBeVisible({ timeout: 60_000 });
    await expect(modal.getByText("Duplicidades ignoradas").locator("..")).toContainText("0");
    await modal.getByRole("button", { name: "Concluir" }).click();
  } finally {
    await s.from("configuracoes_academia").update({ financeiro_titulares: antes?.financeiro_titulares ?? [], financeiro_conta_exclusiva: antes?.financeiro_conta_exclusiva ?? true }).eq("academia_id", acad!.id);
  }
});

test("contas, resumo e histórico: sem rolagem lateral, nos dois temas e nas três telas @responsivo", async ({ page }, info) => {
  test.setTimeout(240_000);
  const s = servico();
  const { data: acad } = await s.from("academias").select("id").eq("slug", "cjj").single();
  const { data: antes } = await s.from("configuracoes_academia").select("financeiro_titulares, financeiro_conta_exclusiva").eq("academia_id", acad!.id).single();
  await s.from("configuracoes_academia").update({ financeiro_titulares: [TITULAR], financeiro_conta_exclusiva: true }).eq("academia_id", acad!.id);
  await desativarContasDaAcademia(acad!.id);
  const tela = info.project.name;

  try {
    await entrar(page);
    await page.goto("/admin/financeiro");
    await page.waitForLoadState("networkidle");
    await abrirImportar(page);
    await adicionarConta(page, { banco: "Banco C6", codigo: "336", agencia: "0001", conta: "87654321", apelido: "C6 do CJJ" });
    await abrirImportar(page);
    await adicionarConta(page, { banco: "XP Investimentos", codigo: "102", agencia: "0001", conta: "1234567", apelido: "XP do CJJ" });
    const nome = `interna-${randomUUID().slice(0, 6)}.pdf`;
    const modal = await enviar(page, arquivo(nome, leitura(pix({ ...XP, ...C6, hora: "17:05:00" }))), true);
    await expect(modal.getByText("Transferências entre contas do CJJ (o saldo não muda)")).toBeVisible({ timeout: 60_000 });
    await semRolagemLateral(page);
    await page.screenshot({ path: `test-results/telas/${tela}-light-contas-resumo.png` });
    await modal.getByRole("button", { name: "Concluir" }).click();

    for (const tema of ["light", "dark"] as const) {
      await page.evaluate((t) => localStorage.setItem("theme", t), tema);
      await page.goto("/admin/financeiro");
      await page.waitForLoadState("networkidle");
      const m = await abrirImportar(page);
      await m.getByRole("button", { name: "Alterar" }).click();
      await expect(m.getByRole("heading", { name: "Contas do CJJ" })).toBeVisible();
      await expect(m.getByText("C6 do CJJ")).toBeVisible();
      await semRolagemLateral(page);
      await page.screenshot({ path: `test-results/telas/${tela}-${tema}-contas-lista.png` });
      await m.getByRole("button", { name: "Adicionar conta" }).click();
      const nova = page.getByRole("dialog", { name: "Adicionar conta do CJJ" });
      await expect(nova).toBeVisible();
      await semRolagemLateral(page);
      await page.screenshot({ path: `test-results/telas/${tela}-${tema}-contas-adicionar.png` });
      await page.keyboard.press("Escape");
      await expect(nova).toBeHidden();
      await page.keyboard.press("Escape");

      await page.goto("/admin/financeiro?importacoes=importacoes");
      const hist = page.getByRole("dialog", { name: "Importações" });
      await hist.getByRole("tab", { name: "Histórico" }).click();
      const item = hist.getByRole("listitem").filter({ hasText: nome });
      await expect(item.getByText(/1 transferência\(s\) entre contas do CJJ/)).toBeVisible();
      await expect(item.getByRole("button", { name: "Liberar para novo envio" })).toBeVisible();
      await semRolagemLateral(page);
      await page.screenshot({ path: `test-results/telas/${tela}-${tema}-contas-historico.png` });
    }
  } finally {
    await desativarContasDaAcademia(acad!.id);
    await s.from("configuracoes_academia").update({ financeiro_titulares: antes?.financeiro_titulares ?? [], financeiro_conta_exclusiva: antes?.financeiro_conta_exclusiva ?? true }).eq("academia_id", acad!.id);
  }
});
