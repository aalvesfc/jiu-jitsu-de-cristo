/**
 * Dinheiro sempre em centavos inteiros (nunca float). O banco recebe o valor
 * como texto "1234.56" e guarda em numeric(14,2).
 */

const MAXIMO_CENTAVOS = 99_999_999_999_99; // 12 dígitos inteiros + 2 decimais

/** Converte o texto digitado ("1.234,56", "R$ 10", "0,5") em centavos. */
export function paraCentavos(texto: string | number | null | undefined): number | null {
  if (texto === null || texto === undefined) return null;
  if (typeof texto === "number") {
    if (!Number.isFinite(texto)) return null;
    return Math.round(texto * 100);
  }
  const limpo = texto.replace(/R\$/i, "").replace(/\s/g, "");
  if (!limpo) return null;
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(limpo);
  if (!m) return null;
  const inteiro = m[1].replace(/\./g, "");
  const dec = (m[2] ?? "").padEnd(2, "0");
  const centavos = Number(inteiro) * 100 + Number(dec);
  if (!Number.isSafeInteger(centavos) || centavos > MAXIMO_CENTAVOS) return null;
  return centavos;
}

/** Valor que vem do banco (numeric chega como "800.00" ou número) em centavos. */
export function centavosDoBanco(valor: string | number | null | undefined): number {
  if (valor === null || valor === undefined) return 0;
  const s = String(valor).trim();
  const m = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return 0;
  const c = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  return m[1] ? -c : c;
}

/** Centavos → "1234.56" (formato que a função do banco aceita). */
export function centavosParaTexto(centavos: number): string {
  const abs = Math.abs(centavos);
  return `${centavos < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Centavos → "R$ 1.234,56". */
export function formatarReais(centavos: number, sinal?: "+" | "-"): string {
  const abs = Math.abs(centavos);
  const inteiro = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const texto = `R$ ${inteiro},${String(abs % 100).padStart(2, "0")}`;
  if (sinal) return `${sinal} ${texto}`;
  return centavos < 0 ? `− ${texto}` : texto;
}

/** Máscara do campo de valor: os dígitos entram da direita ("123" → "1,23"). */
export function mascararReais(digitado: string): string {
  const digitos = digitado.replace(/\D/g, "").replace(/^0+/, "").slice(0, 14);
  if (!digitos) return "";
  const c = Number(digitos);
  return formatarReais(c).replace("R$ ", "");
}
