"use client";

import * as React from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** Botão de envio que mostra o carregamento enquanto a ação do formulário roda. */
export function BotaoEnviar(props: Omit<React.ComponentProps<typeof Button>, "type" | "carregando" | "asChild">) {
  const { pending } = useFormStatus();
  return <Button type="submit" carregando={pending} {...props} />;
}
