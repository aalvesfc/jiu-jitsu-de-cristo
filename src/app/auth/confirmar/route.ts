import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { criarClienteServidor } from "@/lib/supabase/server";

const DESTINOS = new Set(["/redefinir-senha", "/admin"]);

/**
 * Recebe os links enviados por e-mail (recuperação de senha e convites):
 * troca o código/token por uma sessão e redireciona para um destino interno.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const proximoBruto = url.searchParams.get("proximo") ?? "/admin";
  const proximo = DESTINOS.has(proximoBruto) ? proximoBruto : "/admin";
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;
  const supabase = await criarClienteServidor();

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && tipo) {
    ok = !(await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash })).error;
  }

  const destino = url.clone();
  destino.search = "";
  if (ok) {
    destino.pathname = tipo === "invite" ? "/redefinir-senha" : proximo;
    if (tipo === "invite") destino.searchParams.set("convite", "1");
  } else {
    destino.pathname = "/login";
    destino.searchParams.set("erro", "link");
  }
  return NextResponse.redirect(destino);
}
