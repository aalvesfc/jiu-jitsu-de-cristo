import { describe, expect, it } from "vitest";
import {
  VALORES_INICIAIS_PROFESSOR,
  criarSchemaProfessor,
  montarPayloadProfessor,
  problemaDisponibilidade,
  type ProfessorEntrada,
} from "@/modules/professores/schema";
import { filtrosAtivosProfessores, lerFiltrosProfessores } from "@/modules/professores/consultas";
import { COLUNAS_PROFESSORES, gerarCsvProfessores, type LinhaExportacaoProfessor } from "@/modules/professores/exportacao";
import { formatarHora } from "@/modules/professores/constantes";

const FAIXA = "00000000-0000-4000-8000-000000000001";
const schema = criarSchemaProfessor({ faixas: [{ id: FAIXA, max_graus: 4 }], hoje: "2026-12-15" });

function base(extra: Partial<ProfessorEntrada> = {}): ProfessorEntrada {
  return {
    ...VALORES_INICIAIS_PROFESSOR,
    nome: "João da Silva",
    data_nascimento: "1990-01-01",
    whatsapp: "(71) 99999-1234",
    vinculo: { ...VALORES_INICIAIS_PROFESSOR.vinculo, funcao_tecnica: "professor", tipo_vinculo: "voluntario", publico: "ambos" },
    ...extra,
  };
}

const erros = (v: ProfessorEntrada) => {
  const r = schema.safeParse(v);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("schema do professor", () => {
  it("aceita o mínimo obrigatório", () => {
    expect(erros(base())).toEqual([]);
  });

  it("exige nome completo, nascimento, WhatsApp, função, vínculo e público", () => {
    const e = erros({ ...VALORES_INICIAIS_PROFESSOR, vinculo: { ...VALORES_INICIAIS_PROFESSOR.vinculo, publico: "" } });
    for (const c of ["nome", "data_nascimento", "whatsapp", "vinculo.funcao_tecnica", "vinculo.tipo_vinculo", "vinculo.publico"]) {
      expect(e).toContain(c);
    }
  });

  it("valida CPF, e-mail, WhatsApp e data futura", () => {
    expect(erros(base({ cpf: "111.111.111-11" }))).toContain("cpf");
    expect(erros(base({ email: "sem-arroba" }))).toContain("email");
    expect(erros(base({ whatsapp: "123" }))).toContain("whatsapp");
    expect(erros(base({ data_nascimento: "2030-01-01" }))).toContain("data_nascimento");
  });

  it("limita os graus ao máximo da faixa e confere os anos", () => {
    expect(erros(base({ tecnico: { ...VALORES_INICIAIS_PROFESSOR.tecnico, faixa_id: FAIXA, graus: 5 } }))).toContain("tecnico.graus");
    expect(erros(base({ tecnico: { ...VALORES_INICIAIS_PROFESSOR.tecnico, faixa_id: FAIXA, graus: 4 } }))).toEqual([]);
    expect(
      erros(base({ tecnico: { ...VALORES_INICIAIS_PROFESSOR.tecnico, ano_inicio_jiu_jitsu: "2010", ano_inicio_professor: "2005" } })),
    ).toContain("tecnico.ano_inicio_professor");
    expect(erros(base({ tecnico: { ...VALORES_INICIAIS_PROFESSOR.tecnico, ano_inicio_jiu_jitsu: "2099" } }))).toContain("tecnico.ano_inicio_jiu_jitsu");
  });

  it("exige o par nome/telefone no contato de emergência", () => {
    expect(erros(base({ emergencia: { nome: "Maria", telefone: "", relacao: "" } }))).toContain("emergencia.telefone");
    expect(erros(base({ emergencia: { nome: "", telefone: "(71) 98888-7777", relacao: "" } }))).toContain("emergencia.nome");
  });
});

describe("disponibilidade", () => {
  it("aceita intervalos em dias diferentes ou sem sobreposição", () => {
    expect(
      problemaDisponibilidade([
        { dia: 1, inicio: "07:00", fim: "09:00" },
        { dia: 1, inicio: "09:00", fim: "10:00" },
        { dia: 2, inicio: "07:30", fim: "08:30" },
      ]),
    ).toBeNull();
  });

  it("aponta sobreposição e fim antes do início", () => {
    expect(problemaDisponibilidade([{ dia: 3, inicio: "18:00", fim: "20:00" }, { dia: 3, inicio: "19:00", fim: "21:00" }])?.indice).toBe(1);
    expect(problemaDisponibilidade([{ dia: 3, inicio: "20:00", fim: "18:00" }])?.mensagem).toMatch(/depois/);
  });

  it("formata horas de forma curta", () => {
    expect(formatarHora("07:00:00")).toBe("07h");
    expect(formatarHora("18:30")).toBe("18h30");
  });
});

describe("payload enviado ao banco", () => {
  it("normaliza CPF, telefones, e-mail e ordena a disponibilidade", () => {
    const v = schema.parse(
      base({
        cpf: "529.982.247-25",
        email: "  Prof@Exemplo.COM ",
        emergencia: { nome: "Maria", telefone: "(71) 98888-7777", relacao: "Esposa" },
        disponibilidade: [
          { dia: 5, inicio: "18:00", fim: "19:00" },
          { dia: 1, inicio: "07:00", fim: "08:00" },
        ],
        vinculo: { ...base().vinculo, modalidades: ["jiu_jitsu_kimono", "jiu_jitsu_kimono"] },
      }),
    );
    const p = montarPayloadProfessor(v);
    expect(p.cpf).toBe("52998224725");
    expect(p.whatsapp).toBe("5571999991234");
    expect(p.email).toBe("prof@exemplo.com");
    expect(p.emergencia.telefone).toBe("5571988887777");
    expect(p.disponibilidade[0].dia).toBe(1);
    expect(p.vinculo.modalidades).toEqual(["jiu_jitsu_kimono"]);
    expect(p.tecnico.graus).toBe(0);
    expect(p).not.toHaveProperty("idade");
  });
});

describe("filtros da listagem", () => {
  it("descarta valores inválidos vindos da URL", () => {
    const f = lerFiltrosProfessores({ situacao: "x", funcao: "DROP TABLE", faixa: "1", graus: "99", acesso: "root", ordem: "senha", por: "7" });
    expect(f).toMatchObject({ situacao: "", funcao: "", faixa: "", graus: null, acesso: "", ordem: "nome", porPagina: 20 });
    expect(filtrosAtivosProfessores(f)).toBe(0);
  });

  it("lê filtros válidos", () => {
    const f = lerFiltrosProfessores({ situacao: "inativo", funcao: "professor_chefe", graus: "2", vinculo: "contratado", acesso: "convite_enviado", q: " Ana " });
    expect(f).toMatchObject({ situacao: "inativo", funcao: "professor_chefe", graus: 2, vinculo: "contratado", acesso: "convite_enviado", busca: "Ana" });
    expect(filtrosAtivosProfessores(f)).toBe(4);
  });
});

describe("exportação de professores", () => {
  const linha: LinhaExportacaoProfessor = {
    codigo: "PROF-0001",
    nome: "=HYPERLINK(\"x\")",
    funcao_nome: "Professor",
    faixa_nome: "Preta",
    graus: 2,
    whatsapp: "5571999991234",
    tipo_vinculo: "voluntario",
    situacao: "ativo",
    data_entrada: "2024-02-01",
  };

  it("usa os campos padrão, sem CPF", () => {
    const titulos = COLUNAS_PROFESSORES.map((c) => c.titulo);
    expect(titulos).toEqual(["Código", "Nome", "Função técnica", "Faixa", "Graus", "WhatsApp", "Tipo de vínculo", "Situação", "Data de entrada"]);
    expect(titulos.join(" ")).not.toMatch(/CPF/);
  });

  it("neutraliza fórmulas e formata valores no CSV", () => {
    const csv = gerarCsvProfessores([linha]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("(71) 99999-1234");
    expect(csv).toContain("Voluntário");
    expect(csv).toContain("01/02/2024");
  });
});
