import fs from "node:fs";
import { ARQUIVO_ESTADO, lerEstado, servico } from "./ambiente";

/**
 * Remove o administrador temporário e o que ele registrou no financeiro durante
 * os testes (movimentações, comprovantes, importações, pendências e arquivos).
 * Os alunos de teste ficam marcados com "E2E".
 */
export default async function limpar() {
  if (!fs.existsSync(ARQUIVO_ESTADO)) return;
  await limparAdministrador(lerEstado().adminId);
  fs.rmSync(ARQUIVO_ESTADO, { force: true });
}

/** Apaga o administrador de teste e o que ele registrou no financeiro. */
export async function limparAdministrador(adminId: string) {
  const s = servico();
  const bucket = s.storage.from("financeiro-comprovantes");

  const { data: movs } = await s.from("financeiro_movimentacoes").select("id").eq("criado_por", adminId);
  const ids = (movs ?? []).map((m) => m.id as string);
  if (ids.length) {
    const { data: comps } = await s.from("financeiro_comprovantes").select("caminho_arquivo").in("movimentacao_id", ids);
    const caminhos = (comps ?? []).map((c) => c.caminho_arquivo as string);
    if (caminhos.length) await bucket.remove(caminhos);
    await s.from("financeiro_comprovantes").delete().in("movimentacao_id", ids);
    await s.from("financeiro_pendencias").delete().in("movimentacao_relacionada", ids);
    await s.from("logs_auditoria").delete().in("entidade_id", ids);
    await s.from("financeiro_movimentacoes").delete().in("id", ids);
  }

  const { data: lotes } = await s.from("financeiro_importacoes").select("id").eq("criado_por", adminId);
  const loteIds = (lotes ?? []).map((l) => l.id as string);
  if (loteIds.length) {
    const { data: docs } = await s.from("financeiro_importacao_documentos").select("id, caminho_arquivo").in("importacao_id", loteIds);
    const docIds = (docs ?? []).map((d) => d.id as string);
    const arquivos = (docs ?? []).map((d) => d.caminho_arquivo as string | null).filter((c): c is string => Boolean(c));
    if (arquivos.length) await bucket.remove(arquivos);
    if (docIds.length) {
      await s.from("financeiro_pendencias").delete().in("documento_id", docIds);
      await s.from("logs_auditoria").delete().in("entidade_id", docIds);
      await s.from("financeiro_importacao_documentos").delete().in("id", docIds);
    }
    await s.from("financeiro_importacoes").delete().in("id", loteIds);
  }

  await s.auth.admin.deleteUser(adminId);
}
