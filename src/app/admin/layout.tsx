import { cookies } from "next/headers";
import { exigirPainel, tem } from "@/lib/auth/sessao";
import { EstruturaPainel } from "@/components/painel/estrutura-painel";

export const dynamic = "force-dynamic";

export default async function LayoutAdmin({ children }: LayoutProps<"/admin">) {
  const sessao = await exigirPainel();
  const recolhido = (await cookies()).get("cjj_menu")?.value === "recolhido";
  const configuracoes =
    tem(sessao, "configuracoes.gerenciar") ||
    tem(sessao, "usuarios.gerenciar") ||
    tem(sessao, "documentos_legais.gerenciar");
  return (
    <EstruturaPainel
      usuario={{ nome: sessao.usuario.nome, email: sessao.usuario.email }}
      mostrarConfiguracoes={configuracoes}
      mostrarProfessores={tem(sessao, "professores.ver")}
      mostrarFinanceiro={tem(sessao, "financeiro.ver")}
      recolhidoInicial={recolhido}
    >
      {children}
    </EstruturaPainel>
  );
}
