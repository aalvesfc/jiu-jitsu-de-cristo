import { config } from "dotenv";

// Integração roda contra o Supabase LOCAL. Recusa qualquer outra URL para não
// gravar dados de teste num projeto na nuvem por engano.
config({ path: ".env.teste.local", quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+/.test(url)) {
  throw new Error(`Testes de integração só rodam no Supabase local (URL atual: ${url || "vazia"}).`);
}
