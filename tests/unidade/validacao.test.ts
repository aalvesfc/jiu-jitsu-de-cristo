import { describe, expect, it } from "vitest";
import { cpfValido, mascararCpf, ocultarCpf, somenteDigitos } from "@/lib/validacao/cpf";
import { linkWhatsApp, mascararTelefone, normalizarTelefone, telefoneValido } from "@/lib/validacao/telefone";
import {
  calcularIdade,
  dataAnosAtras,
  dataBrParaISO,
  dataFutura,
  ehMenorDeIdade,
  formatarDataBr,
  hojeISO,
  mascararData,
  parseDataISO,
} from "@/lib/validacao/idade";
import { mascararCep } from "@/lib/validacao/cep";

describe("CPF", () => {
  it("aceita CPFs válidos com e sem máscara", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("11144477735")).toBe(true);
  });
  it("recusa dígito verificador errado, sequências repetidas e tamanho errado", () => {
    expect(cpfValido("529.982.247-26")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("1234567890")).toBe(false);
    expect(cpfValido("")).toBe(false);
    expect(cpfValido(null)).toBe(false);
  });
  it("mascara e oculta sem expor o número inteiro", () => {
    expect(mascararCpf("52998224725")).toBe("529.982.247-25");
    expect(ocultarCpf("52998224725")).toBe("***.982.247-**");
    expect(ocultarCpf("123")).toBe("—");
    expect(somenteDigitos("a1.2-3")).toBe("123");
  });
});

describe("Telefone", () => {
  it("normaliza para 55 + DDD + número", () => {
    expect(normalizarTelefone("(71) 99952-5552")).toBe("5571999525552");
    expect(normalizarTelefone("+55 11 3333-4444")).toBe("551133334444");
    expect(normalizarTelefone("071 99952-5552")).toBe("5571999525552");
  });
  it("recusa números sem DDD, DDD inválido ou celular sem o 9", () => {
    expect(normalizarTelefone("99952-5552")).toBeNull();
    expect(normalizarTelefone("(01) 99952-5552")).toBeNull();
    expect(normalizarTelefone("(71) 89952-5552")).toBeNull();
    expect(telefoneValido("")).toBe(false);
  });
  it("mascara para exibição e monta o link do WhatsApp", () => {
    expect(mascararTelefone("5571999525552")).toBe("(71) 99952-5552");
    expect(mascararTelefone("7133334444")).toBe("(71) 3333-4444");
    expect(linkWhatsApp("(71) 99952-5552", "Olá CJJ")).toBe("https://wa.me/5571999525552?text=Ol%C3%A1%20CJJ");
  });
});

describe("Datas e idade", () => {
  it("valida datas reais (sem 31/02)", () => {
    expect(parseDataISO("2024-02-29")).not.toBeNull();
    expect(parseDataISO("2023-02-29")).toBeNull();
    expect(dataBrParaISO("31/02/2020")).toBeNull();
    expect(dataBrParaISO("15/08/2010")).toBe("2010-08-15");
  });
  it("calcula a idade considerando o dia do aniversário", () => {
    expect(calcularIdade("2008-12-16", "2026-12-15")).toBe(17);
    expect(calcularIdade("2008-12-15", "2026-12-15")).toBe(18);
    expect(ehMenorDeIdade("2008-12-16", "2026-12-15")).toBe(true);
    expect(ehMenorDeIdade("2008-12-15", "2026-12-15")).toBe(false);
  });
  it("detecta data futura e calcula datas para os filtros", () => {
    expect(dataFutura("2026-12-16", "2026-12-15")).toBe(true);
    expect(dataFutura("2026-12-15", "2026-12-15")).toBe(false);
    expect(dataAnosAtras(18, "2026-12-15")).toBe("2008-12-15");
  });
  it("usa o fuso de Brasília para 'hoje'", () => {
    // 02:00 UTC de 16/12 ainda é 15/12 em Brasília (UTC-3).
    expect(hojeISO(new Date("2026-12-16T02:00:00Z"))).toBe("2026-12-15");
  });
  it("aplica máscaras e formatação", () => {
    expect(mascararData("15082010")).toBe("15/08/2010");
    expect(formatarDataBr("2010-08-15")).toBe("15/08/2010");
    expect(formatarDataBr(null)).toBe("—");
    expect(mascararCep("40000000")).toBe("40000-000");
  });
});
