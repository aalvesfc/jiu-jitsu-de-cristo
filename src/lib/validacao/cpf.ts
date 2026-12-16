export function somenteDigitos(valor: string | null | undefined): string {
  return (valor ?? "").replace(/\D/g, "");
}

/** Valida CPF pelos dígitos verificadores. Aceita com ou sem máscara. */
export function cpfValido(valor: string | null | undefined): boolean {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const d = cpf.split("").map(Number);
  const calc = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += d[i] * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === d[9] && calc(10) === d[10];
}

export function mascararCpf(valor: string): string {
  const v = somenteDigitos(valor).slice(0, 11);
  return v
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

/** Exibe só parte do CPF (ex.: ***.456.789-**). */
export function ocultarCpf(valor: string | null | undefined): string {
  const v = somenteDigitos(valor);
  if (v.length !== 11) return "—";
  return `***.${v.slice(3, 6)}.${v.slice(6, 9)}-**`;
}
