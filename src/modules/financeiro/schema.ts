import { z } from "zod";
import { dataBrParaISO, hojeISO } from "@/lib/validacao/idade";
import { centavosParaTexto, paraCentavos } from "./dinheiro";
import type { TipoMovimentacao } from "./constantes";

const texto = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`);

export function criarSchemaMovimentacao(tipo: TipoMovimentacao, hoje: string = hojeISO()) {
  return z
    .object({
      nome_pessoa: texto(150),
      valor: z.string(),
      data: z.string(),
      descricao: texto(200).min(2, "Informe a descrição."),
      forma_pagamento: z.string().min(1, "Escolha a forma de pagamento."),
      observacoes: texto(1000),
    })
    .superRefine((v, ctx) => {
      if (tipo === "entrada" && v.nome_pessoa.length < 2) {
        ctx.addIssue({ code: "custom", path: ["nome_pessoa"], message: "Informe o nome do contribuinte." });
      } else if (v.nome_pessoa.length === 1) {
        ctx.addIssue({ code: "custom", path: ["nome_pessoa"], message: "Nome muito curto." });
      }
      const c = paraCentavos(v.valor);
      if (c === null) ctx.addIssue({ code: "custom", path: ["valor"], message: "Informe o valor." });
      else if (c <= 0) ctx.addIssue({ code: "custom", path: ["valor"], message: "O valor deve ser maior que zero." });
      const iso = dataBrParaISO(v.data);
      if (!iso) ctx.addIssue({ code: "custom", path: ["data"], message: "Data inválida. Use DD/MM/AAAA." });
      else if (iso > hoje) ctx.addIssue({ code: "custom", path: ["data"], message: "A data não pode ser futura." });
      else if (iso < "2000-01-01") ctx.addIssue({ code: "custom", path: ["data"], message: "Data muito antiga." });
      const formas = tipo === "entrada" ? ["pix", "dinheiro", "transferencia", "outros"] : ["pix", "dinheiro", "transferencia", "cartao", "outros"];
      if (v.forma_pagamento && !formas.includes(v.forma_pagamento)) {
        ctx.addIssue({ code: "custom", path: ["forma_pagamento"], message: "Forma de pagamento inválida." });
      }
    });
}

export type MovimentacaoEntrada = z.infer<ReturnType<typeof criarSchemaMovimentacao>>;

/** Dados do formulário → payload da função financeiro_salvar. */
export function montarPayloadMovimentacao(tipo: TipoMovimentacao, v: MovimentacaoEntrada, chaveEnvio: string) {
  return {
    tipo,
    descricao: v.descricao.trim(),
    nome_pessoa: v.nome_pessoa.trim() || null,
    valor: centavosParaTexto(paraCentavos(v.valor) ?? 0),
    data_movimentacao: dataBrParaISO(v.data),
    forma_pagamento: v.forma_pagamento,
    observacoes: v.observacoes.trim() || null,
    chave_envio: chaveEnvio,
  };
}
