import { somenteDigitos } from "./cpf";

export function mascararCep(valor: string): string {
  return somenteDigitos(valor).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
}

export type EnderecoViaCep = {
  logradouro: string;
  bairro: string;
  cidade: string;
  estado: string;
};

/** Consulta o ViaCEP. Retorna null quando indisponível ou CEP inexistente. */
export async function buscarCep(cep: string, sinal?: AbortSignal): Promise<EnderecoViaCep | null> {
  const v = somenteDigitos(cep);
  if (v.length !== 8) return null;
  try {
    const r = await fetch(`https://viacep.com.br/ws/${v}/json/`, { signal: sinal });
    if (!r.ok) return null;
    const d = (await r.json()) as {
      erro?: boolean;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    };
    if (d.erro) return null;
    return {
      logradouro: d.logradouro ?? "",
      bairro: d.bairro ?? "",
      cidade: d.localidade ?? "",
      estado: d.uf ?? "",
    };
  } catch {
    return null;
  }
}
