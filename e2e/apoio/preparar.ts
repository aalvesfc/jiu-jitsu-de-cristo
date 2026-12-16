import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { ARQUIVO_ESTADO, servico, type Estado } from "./ambiente";
import { limparAdministrador } from "./limpar";

/** Cria um administrador temporário na academia CJJ local para os testes. */
/**
 * Compila as páginas principais antes do primeiro teste. Num servidor recém
 * criado (pasta .next-e2e vazia) a primeira página demora a hidratar e um
 * clique precoce se perdia (falha intermitente no 1º teste do notebook).
 */
async function aquecer(base: string) {
  for (const caminho of ["/login", "/cadastro", "/admin", "/admin/alunos", "/admin/financeiro", "/admin/professores", "/admin/configuracoes"]) {
    await fetch(base + caminho, { redirect: "manual", signal: AbortSignal.timeout(120_000) }).catch(() => undefined);
  }
}

export default async function preparar(config: { projects: { use: { baseURL?: string } }[] }) {
  await aquecer(config.projects[0]?.use.baseURL ?? "http://localhost:3610");
  const db = servico();
  // Execução interrompida não roda a limpeza final: remove administradores de
  // teste que sobraram (e o financeiro deles) antes de criar o desta rodada.
  const { data: usuarios } = await db.auth.admin.listUsers({ perPage: 1000 });
  for (const u of usuarios?.users ?? []) {
    if (/^e2e\.[0-9a-f]{8}@teste\.cjj\.local$/.test(u.email ?? "")) await limparAdministrador(u.id);
  }
  // Os testes entram várias vezes a partir do mesmo IP; zera só os contadores
  // de login e recuperação do banco LOCAL (o limite continua valendo no app).
  await db.from("limites_requisicoes").delete().or("chave.like.login:*,chave.like.recuperar:*,chave.like.exportar:*");
  const adminEmail = `e2e.${randomUUID().slice(0, 8)}@teste.cjj.local`;
  const adminSenha = `E2e${randomUUID().replace(/-/g, "").slice(0, 12)}9`;
  const { data, error } = await db.auth.admin.createUser({
    email: adminEmail,
    password: adminSenha,
    email_confirm: true,
    user_metadata: { nome: "Administrador E2E" },
  });
  if (error) throw error;
  const [{ data: academia }, { data: funcao }] = await Promise.all([
    db.from("academias").select("id").eq("slug", "cjj").single(),
    db.from("funcoes").select("id").eq("codigo", "administrador").single(),
  ]);
  const r = await db.from("usuarios_funcoes").insert({ usuario_id: data.user.id, academia_id: academia!.id, funcao_id: funcao!.id });
  if (r.error) throw r.error;
  const estado: Estado = { adminEmail, adminSenha, adminId: data.user.id };
  fs.writeFileSync(ARQUIVO_ESTADO, JSON.stringify(estado));
}
