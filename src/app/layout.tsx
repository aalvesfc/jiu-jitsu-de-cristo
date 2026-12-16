import type { Metadata, Viewport } from "next";
import { Geist_Mono, Outfit } from "next/font/google";
import { Providers } from "@/components/providers";
import { logoOficialDisponivel } from "@/components/marca/logo-servidor";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3600"),
  title: { default: "CJJ | Jiu-Jitsu de Cristo", template: "%s · CJJ | Jiu-Jitsu de Cristo" },
  description: "Sistema de gestão do CJJ — Jiu-Jitsu de Cristo.",
  applicationName: "CJJ | Jiu-Jitsu de Cristo",
  robots: { index: false, follow: false },
  // Tela inicial do iPhone: abre como app, com o nome curto embaixo do ícone.
  appleWebApp: { capable: true, title: "CJJ", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // iPhones antigos (antes do iOS 17) só abrem em tela cheia com esta marca.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Ocupa a tela toda; as margens seguras (notch e barra de gestos) ficam no CSS.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2ede5" },
    { media: "(prefers-color-scheme: dark)", color: "#050505" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${outfit.variable} ${geistMono.variable} h-full`}
    >
      <body className="min-h-full">
        <Providers temLogo={logoOficialDisponivel()}>{children}</Providers>
      </body>
    </html>
  );
}
