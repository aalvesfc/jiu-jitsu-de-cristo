export type TipoMovimentacao = "entrada" | "saida";
export type FormaPagamento = "pix" | "dinheiro" | "transferencia" | "cartao" | "outros";
export type StatusMovimentacao = "confirmado" | "cancelado";

export const FORMAS_ENTRADA: { valor: FormaPagamento; rotulo: string }[] = [
  { valor: "pix", rotulo: "Pix" },
  { valor: "dinheiro", rotulo: "Dinheiro" },
  { valor: "transferencia", rotulo: "Transferência bancária" },
  { valor: "outros", rotulo: "Outros" },
];

export const FORMAS_SAIDA: { valor: FormaPagamento; rotulo: string }[] = [
  { valor: "pix", rotulo: "Pix" },
  { valor: "dinheiro", rotulo: "Dinheiro" },
  { valor: "transferencia", rotulo: "Transferência bancária" },
  { valor: "cartao", rotulo: "Cartão" },
  { valor: "outros", rotulo: "Outros" },
];

export const ROTULO_FORMA: Record<FormaPagamento, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  transferencia: "Transferência",
  cartao: "Cartão",
  outros: "Outros",
};

export const ROTULO_TIPO: Record<TipoMovimentacao, string> = { entrada: "Entrada", saida: "Saída" };

export const DESCRICAO_PADRAO_ENTRADA = "Contribuição para compra do tatame";

export const BUCKET_COMPROVANTES = "financeiro-comprovantes";

/** Formatos aceitos para comprovantes (o servidor confere também o conteúdo). */
export const ACEITAR_COMPROVANTES = "application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp";
export const MAX_COMPROVANTES_POR_ENVIO = 10;
