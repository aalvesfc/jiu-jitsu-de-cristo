import { somenteDigitos } from "./cpf";

/**
 * Normaliza telefone brasileiro para 55 + DDD + número (12 ou 13 dígitos).
 * Retorna null quando não é possível interpretar.
 */
export function normalizarTelefone(valor: string | null | undefined): string | null {
  let v = somenteDigitos(valor);
  if (!v) return null;
  if (v.startsWith("0")) v = v.replace(/^0+/, "");
  if ((v.length === 12 || v.length === 13) && v.startsWith("55")) {
    // já tem DDI
  } else if (v.length === 10 || v.length === 11) {
    v = `55${v}`;
  } else {
    return null;
  }
  const ddd = Number(v.slice(2, 4));
  if (ddd < 11 || ddd > 99) return null;
  const numero = v.slice(4);
  // Celular tem 9 dígitos e começa com 9; fixo tem 8 dígitos e começa com 2 a 5.
  if (numero.length === 9 && numero[0] !== "9") return null;
  if (numero.length === 8 && !/^[2-5]/.test(numero)) return null;
  return v;
}

export function telefoneValido(valor: string | null | undefined): boolean {
  return normalizarTelefone(valor) !== null;
}

export function mascararTelefone(valor: string): string {
  let v = somenteDigitos(valor);
  if (v.startsWith("55") && v.length > 11) v = v.slice(2);
  v = v.slice(0, 11);
  if (v.length <= 10) {
    return v.replace(/^(\d{0,2})(\d{0,4})(\d{0,4}).*/, (_, a, b, c) =>
      [a && `(${a}`, a.length === 2 ? ") " : "", b, c && `-${c}`].join(""),
    );
  }
  return v.replace(/^(\d{2})(\d{5})(\d{4}).*/, "($1) $2-$3");
}

/** Formata telefone normalizado (55DDDNÚMERO) para exibição. */
export function formatarTelefone(valor: string | null | undefined): string {
  if (!valor) return "—";
  return mascararTelefone(valor);
}

export function linkWhatsApp(telefone: string, mensagem?: string): string {
  const numero = normalizarTelefone(telefone) ?? somenteDigitos(telefone);
  const texto = mensagem ? `?text=${encodeURIComponent(mensagem)}` : "";
  return `https://wa.me/${numero}${texto}`;
}
