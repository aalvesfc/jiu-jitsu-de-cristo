import { describe, expect, it } from "vitest";
import { filtrosAtivos, lerFiltros, normalizarBusca } from "@/modules/alunos/consultas";
import { celulaSegura, gerarCsv, gerarPdf, gerarXlsx, type LinhaExportacao } from "@/modules/alunos/exportacao";

describe("filtros da listagem (URL)", () => {
  it("usa valores padrão seguros", () => {
    const f = lerFiltros({});
    expect(f).toMatchObject({ busca: "", situacao: "", ordem: "cadastro", direcao: "desc", pagina: 1, porPagina: 20 });
  });
  it("ignora valores inválidos vindos da URL", () => {
    const f = lerFiltros({
      situacao: "hackeado",
      faixa: "1; drop table alunos",
      idade_min: "-3",
      de: "2026-13-40",
      ordem: "senha",
      por: "999",
      pagina: "0",
      origem: "Instagram'--",
    });
    expect(f.situacao).toBe("");
    expect(f.faixa).toBe("");
    expect(f.idadeMin).toBeNull();
    expect(f.de).toBe("");
    expect(f.ordem).toBe("cadastro");
    expect(f.porPagina).toBe(20);
    expect(f.pagina).toBe(1);
    expect(f.origem).toBe("");
  });
  it("lê filtros válidos e conta os ativos", () => {
    const f = lerFiltros({ situacao: "ativo", idade_min: "10", menor: "sim", ordem: "nome", por: "50", q: "João" });
    expect(f.situacao).toBe("ativo");
    expect(f.idadeMin).toBe(10);
    expect(f.direcao).toBe("asc");
    expect(f.porPagina).toBe(50);
    expect(filtrosAtivos(f)).toBe(2);
  });
  it("normaliza a busca e remove caracteres do filtro do PostgREST", () => {
    expect(normalizarBusca("JOÃO, (da) Silva*")).toBe("joao da silva");
  });
});

const LINHAS: LinhaExportacao[] = [
  {
    matricula: "CJJ-000001",
    nome: "=HYPERLINK(\"x\")",
    idade: 30,
    faixa_nome: "Azul",
    graus: 2,
    whatsapp_contato: "5571999525552",
    situacao: "ativo",
    criado_em: "2026-12-01T12:00:00Z",
    cpf: "52998224725",
  },
  {
    matricula: null,
    nome: "Ana; \"Souza\"",
    idade: 12,
    faixa_nome: null,
    graus: 0,
    whatsapp_contato: null,
    situacao: "pendente",
    criado_em: "2026-12-10T12:00:00Z",
  },
];

describe("exportação", () => {
  it("neutraliza fórmulas em células", () => {
    expect(celulaSegura("=1+1")).toBe("'=1+1");
    expect(celulaSegura("+55")).toBe("'+55");
    expect(celulaSegura("Maria")).toBe("Maria");
  });
  it("gera CSV com BOM, ponto e vírgula, só campos padrão e sem CPF", () => {
    const csv = gerarCsv(LINHAS, false);
    expect(csv.startsWith("﻿")).toBe(true);
    const linhas = csv.replace(/\r\n$/, "").split("\r\n");
    expect(linhas[0]).toBe("﻿Matrícula;Nome;Idade;Faixa;Graus;WhatsApp;Situação;Data de cadastro");
    expect(linhas[1]).toContain("'=HYPERLINK");
    expect(linhas[2]).toContain('"Ana; ""Souza"""');
    expect(csv).not.toContain("529.982.247-25");
  });
  it("inclui campos adicionais só na exportação completa", () => {
    expect(gerarCsv(LINHAS, true)).toContain("529.982.247-25");
  });
  it("gera XLSX e PDF válidos", async () => {
    const xlsx = Buffer.from(await gerarXlsx(LINHAS, false, "Alunos"));
    expect(xlsx.subarray(0, 2).toString()).toBe("PK");
    const pdf = Buffer.from(gerarPdf(LINHAS, false, { academia: "CJJ | Jiu-Jitsu de Cristo", filtros: "todos", geradoPor: "Teste" }));
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
