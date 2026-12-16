import { Badge } from "@/components/ui/badge";
import {
  ACESSOS,
  ROTULO_SITUACAO_PROFESSOR,
  VARIANTE_ACESSO,
  VARIANTE_SITUACAO_PROFESSOR,
  type AcessoStatus,
  type SituacaoProfessor,
} from "../constantes";

export function SituacaoProfessorBadge({ situacao }: { situacao: SituacaoProfessor }) {
  return (
    <Badge variant={VARIANTE_SITUACAO_PROFESSOR[situacao]}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {ROTULO_SITUACAO_PROFESSOR[situacao]}
    </Badge>
  );
}

export function AcessoBadge({ acesso }: { acesso: AcessoStatus }) {
  return <Badge variant={VARIANTE_ACESSO[acesso]}>{ACESSOS.find((a) => a.valor === acesso)?.rotulo ?? acesso}</Badge>;
}
