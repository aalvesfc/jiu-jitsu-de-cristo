import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormularioNovaSenha } from "@/modules/auth/formulario-nova-senha";

export const metadata: Metadata = { title: "Nova senha" };

export default async function PaginaRedefinirSenha({ searchParams }: PageProps<"/redefinir-senha">) {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?erro=link");
  const { convite } = await searchParams;
  return <FormularioNovaSenha convite={convite === "1"} />;
}
