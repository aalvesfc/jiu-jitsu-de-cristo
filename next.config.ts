import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseOrigin = supabaseUrl ? new URL(supabaseUrl).origin : "";

// Painel e cadastro dependem de sessão (cookies): todas as páginas são
// dinâmicas, então o Cache Components fica desligado nesta fase.
const nextConfig: NextConfig = {
  // O E2E sobe o próprio servidor (porta 3610) com pasta de build separada,
  // para conviver com o dev server da porta 3600 sem disputar o cache.
  distDir: process.env.CJJ_DIST_DIR || ".next",
  devIndicators: false,
  // Arquivos de até 10 MB (documentos e comprovantes), enviados um por vez.
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  poweredByHeader: false,
  // Na Vercel a pasta public/ não acompanha as funções do servidor: sem isto,
  // a conferência da logo (logo-servidor.ts) e o PDF da prestação de contas
  // não acham o arquivo e caem no marcador provisório "CJJ".
  outputFileTracingIncludes: { "/**": ["./public/brand/LOGO.webp"] },
  async headers() {
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      `img-src 'self' data: blob: ${supabaseOrigin}`.trim(),
      `connect-src 'self' https://viacep.com.br ${supabaseOrigin} ${supabaseOrigin.replace("http", "ws")}`.trim(),
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(isProd
            ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
            : []),
          { key: "Content-Security-Policy", value: csp },
        ],
      },
    ];
  },
};

export default nextConfig;
