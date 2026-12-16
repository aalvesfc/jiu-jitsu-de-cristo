import type { MetadataRoute } from "next";

// Instalação na tela inicial (Android e iOS): abre em tela cheia, sem a barra
// do navegador, com a logo oficial. Não há service worker de propósito: o
// sistema guarda dados pessoais e nada deve ficar em cache no aparelho.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CJJ | Jiu-Jitsu de Cristo",
    short_name: "CJJ",
    description: "Gestão interna do Jiu-Jitsu de Cristo.",
    lang: "pt-BR",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#050505",
    theme_color: "#050505",
    icons: [
      { src: "/icones/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icones/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icones/app-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
