#!/usr/bin/env node
/**
 * Cria (ou promove) o PRIMEIRO administrador do CJJ de forma segura.
 *
 * Não existe cadastro público de administradores: este script roda só na
 * máquina de quem tem a chave secreta do Supabase (SUPABASE_SECRET_KEY).
 *
 * Uso:
 *   node scripts/criar-admin.mjs --email pessoa@exemplo.com --nome "Nome Completo"
 *        [--convite]        envia convite por e-mail (a pessoa define a senha)
 *        [--env .env.local] arquivo de variáveis (padrão: .env.local)
 *
 * Sem --convite, gera uma senha temporária forte, exibida UMA vez no terminal.
 * A pessoa deve trocá-la no primeiro acesso (Meu perfil → Alterar senha).
 */
import { randomBytes } from "node:crypto";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const arg = (nome) => {
  const i = args.indexOf(`--${nome}`);
  return i >= 0 ? args[i + 1] : undefined;
};
config({ path: arg("env") ?? ".env.local", quiet: true });

const email = (arg("email") ?? "").trim().toLowerCase();
const nome = (arg("nome") ?? "").trim();
const convite = args.includes("--convite");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chave = process.env.SUPABASE_SECRET_KEY;
const slug = process.env.NEXT_PUBLIC_ACADEMIA_SLUG ?? "cjj";
const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3600").replace(/\/$/, "");

if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || nome.length < 3) {
  console.error('Uso: node scripts/criar-admin.mjs --email pessoa@exemplo.com --nome "Nome Completo" [--convite]');
  process.exit(1);
}
if (!url || !chave) {
  console.error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY no arquivo de ambiente.");
  process.exit(1);
}

const db = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: academia, error: eAcad } = await db.from("academias").select("id, nome").eq("slug", slug).single();
if (eAcad || !academia) {
  console.error(`Academia "${slug}" não encontrada. As migrations foram aplicadas?`);
  process.exit(1);
}
const { data: funcao } = await db.from("funcoes").select("id").eq("codigo", "administrador").single();

// Procura usuário existente (paginando a lista do Auth).
let usuario = null;
for (let pagina = 1; pagina < 50 && !usuario; pagina++) {
  const { data, error } = await db.auth.admin.listUsers({ page: pagina, perPage: 200 });
  if (error) throw error;
  usuario = data.users.find((u) => u.email?.toLowerCase() === email) ?? null;
  if (data.users.length < 200) break;
}

let senhaTemporaria = null;
if (!usuario) {
  if (convite) {
    const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
      data: { nome },
      redirectTo: `${site}/auth/confirmar`,
    });
    if (error) throw error;
    usuario = data.user;
  } else {
    senhaTemporaria = randomBytes(12).toString("base64url") + "9a";
    const { data, error } = await db.auth.admin.createUser({
      email,
      password: senhaTemporaria,
      email_confirm: true,
      user_metadata: { nome },
    });
    if (error) throw error;
    usuario = data.user;
  }
}

await db.from("perfis").upsert({ id: usuario.id, nome, email, ativo: true });
const { error: eFunc } = await db
  .from("usuarios_funcoes")
  .upsert({ usuario_id: usuario.id, academia_id: academia.id, funcao_id: funcao.id, ativo: true }, { onConflict: "usuario_id,academia_id,funcao_id" });
if (eFunc) throw eFunc;
await db.from("logs_auditoria").insert({
  academia_id: academia.id,
  acao: "usuario.administrador_criado_por_script",
  entidade: "perfis",
  entidade_id: usuario.id,
  detalhes: { convite },
});

console.log(`\nAdministrador pronto em "${academia.nome}": ${email}`);
if (senhaTemporaria) {
  console.log(`Senha temporária (exibida só agora): ${senhaTemporaria}`);
  console.log("Troque no primeiro acesso em Meu perfil → Alterar senha.\n");
} else if (convite) {
  console.log("Convite enviado por e-mail.\n");
} else {
  console.log("Usuário já existia: função de administrador garantida.\n");
}
