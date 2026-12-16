"use client";

import * as React from "react";
import { ThemeProvider, useTheme } from "next-themes";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MarcaProvider } from "@/components/marca/marca";
import { BarraNavegacao } from "@/components/carregamento/barra-navegacao";

function ToasterTema() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position="top-center"
      richColors
      closeButton
      toastOptions={{ classNames: { toast: "font-sans" } }}
    />
  );
}

export function Providers({ temLogo, children }: { temLogo: boolean; children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <MarcaProvider temLogo={temLogo}>
        <TooltipProvider delayDuration={300}>
          <BarraNavegacao />
          {children}
          <ToasterTema />
        </TooltipProvider>
      </MarcaProvider>
    </ThemeProvider>
  );
}
