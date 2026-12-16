/** Datas no formato ISO (AAAA-MM-DD), sem fuso, para evitar erro de um dia. */
export function parseDataISO(valor: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return d;
}

export function hojeISO(agora: Date = new Date()): string {
  // Data de hoje no fuso de Brasília.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

export function calcularIdade(dataNascimento: string, hoje: string = hojeISO()): number | null {
  const n = parseDataISO(dataNascimento);
  const h = parseDataISO(hoje);
  if (!n || !h) return null;
  let idade = h.getUTCFullYear() - n.getUTCFullYear();
  const mes = h.getUTCMonth() - n.getUTCMonth();
  if (mes < 0 || (mes === 0 && h.getUTCDate() < n.getUTCDate())) idade--;
  return idade;
}

export function ehMenorDeIdade(dataNascimento: string, hoje: string = hojeISO()): boolean {
  const idade = calcularIdade(dataNascimento, hoje);
  return idade !== null && idade < 18;
}

export function dataFutura(dataNascimento: string, hoje: string = hojeISO()): boolean {
  return dataNascimento > hoje;
}

/** Data ISO de N anos atrás (para filtros de idade). */
export function dataAnosAtras(anos: number, hoje: string = hojeISO()): string {
  const h = parseDataISO(hoje)!;
  const d = new Date(Date.UTC(h.getUTCFullYear() - anos, h.getUTCMonth(), h.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

/** Converte DD/MM/AAAA em AAAA-MM-DD. */
export function dataBrParaISO(valor: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return parseDataISO(iso) ? iso : null;
}

export function mascararData(valor: string): string {
  const v = valor.replace(/\D/g, "").slice(0, 8);
  return v.replace(/^(\d{2})(\d)/, "$1/$2").replace(/^(\d{2})\/(\d{2})(\d)/, "$1/$2/$3");
}

export function formatarDataBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.slice(0, 10).split("-");
  return d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : "—";
}

export function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}
