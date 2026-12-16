"use client";

import * as React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

const MarcaContexto = React.createContext<{ temLogo: boolean }>({ temLogo: false });

export function MarcaProvider({ temLogo, children }: { temLogo: boolean; children: React.ReactNode }) {
  return <MarcaContexto.Provider value={{ temLogo }}>{children}</MarcaContexto.Provider>;
}

export function useMarca() {
  return React.useContext(MarcaContexto);
}

/**
 * Logo oficial do CJJ (public/brand/LOGO.webp), exibida sem alterações.
 * Enquanto o arquivo não for colocado no projeto, mostra apenas a sigla em
 * texto como marcador provisório — não é um redesenho da logo.
 */
export function Logo({ tamanho = 48, className }: { tamanho?: number; className?: string }) {
  const { temLogo } = useMarca();
  if (temLogo) {
    return (
      <Image
        src="/brand/LOGO.webp"
        alt="CJJ | Jiu-Jitsu de Cristo"
        width={tamanho}
        height={tamanho}
        priority
        // O arquivo é um selo redondo sobre fundo preto: a exibição recorta só
        // o fundo, para o selo não aparecer dentro de um quadrado no tema claro.
        className={cn("h-auto rounded-full object-contain", className)}
        style={{ width: tamanho, height: "auto" }}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label="CJJ | Jiu-Jitsu de Cristo"
      title="Logo oficial pendente: adicione public/brand/LOGO.webp"
      className={cn(
        "titulo-display inline-flex shrink-0 items-center justify-center rounded-lg border border-current/25 leading-none",
        className,
      )}
      style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.34 }}
    >
      CJJ
    </span>
  );
}

export function NomeSistema({ className, compacto }: { className?: string; compacto?: boolean }) {
  return (
    <span className={cn("flex flex-col leading-none", className)}>
      <span className="titulo-display text-[0.95em] tracking-wide">CJJ</span>
      {!compacto && <span className="mt-1 text-[0.72em] font-medium tracking-wide opacity-70">Jiu-Jitsu de Cristo</span>}
    </span>
  );
}
