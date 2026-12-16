import * as React from "react";
import { cn } from "@/lib/utils";
import { Label } from "./label";

/** Campo de formulário: rótulo, controle, ajuda e erro acessíveis. */
export function Campo({
  id,
  rotulo,
  obrigatorio,
  ajuda,
  erro,
  className,
  children,
}: {
  id: string;
  rotulo: React.ReactNode;
  obrigatorio?: boolean;
  ajuda?: React.ReactNode;
  erro?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>
        {rotulo}
        {obrigatorio ? (
          <span className="text-destructive" aria-hidden>
            *
          </span>
        ) : (
          <span className="text-xs font-normal text-muted-foreground">(opcional)</span>
        )}
      </Label>
      {children}
      {ajuda && !erro && (
        <p id={`${id}-ajuda`} className="text-xs text-muted-foreground">
          {ajuda}
        </p>
      )}
      {erro && (
        <p id={`${id}-erro`} role="alert" className="text-xs font-medium text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}

/** Props de acessibilidade para ligar o controle à ajuda e ao erro. */
export function ariaCampo(id: string, erro?: string, ajuda?: boolean) {
  return {
    id,
    "aria-invalid": erro ? true : undefined,
    "aria-describedby": erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined,
  } as const;
}
