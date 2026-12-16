import { Badge } from "@/components/ui/badge";
import { ROTULO_SITUACAO, VARIANTE_SITUACAO, type Situacao } from "../constantes";

export function SituacaoBadge({ situacao }: { situacao: Situacao }) {
  return (
    <Badge variant={VARIANTE_SITUACAO[situacao]}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {ROTULO_SITUACAO[situacao]}
    </Badge>
  );
}
