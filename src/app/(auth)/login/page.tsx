import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioLogin } from "@/modules/auth/formulario-login";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaLogin() {
  return (
    <Suspense>
      <FormularioLogin />
    </Suspense>
  );
}
