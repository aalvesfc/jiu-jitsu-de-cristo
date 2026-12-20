import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormularioNovaSenha } from "@/modules/auth/formulario-nova-senha";
import { sessaoVeioDoLink } from "@/modules/auth/sessao-do-link";

export const metadata: Metadata = { title: "Nova senha" };

export default async function PaginaRedefinirSenha({ searchParams }: PageProps<"/redefinir-senha">) {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?erro=link");
  // Só abre para quem chegou pelo link do e-mail (recuperação ou convite).
  // Quem entrou com senha troca a senha no Perfil, informando a atual.
  if (!(await sessaoVeioDoLink(supabase))) redirect("/admin/perfil");
  const { convite } = await searchParams;
  return <FormularioNovaSenha convite={convite === "1"} />;
}
