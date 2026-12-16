// Leitura centralizada das variáveis de ambiente.
function obrigatoria(nome: string, valor: string | undefined): string {
  if (!valor) {
    throw new Error(`Variável de ambiente ausente: ${nome}. Veja o .env.example.`);
  }
  return valor;
}

export const env = {
  supabaseUrl: obrigatoria("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabasePublishableKey: obrigatoria(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  ),
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3600").replace(/\/$/, ""),
  academiaSlug: process.env.NEXT_PUBLIC_ACADEMIA_SLUG ?? "cjj",
};
