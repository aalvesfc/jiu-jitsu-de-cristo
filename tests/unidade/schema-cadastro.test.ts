import { describe, expect, it } from "vitest";
import {
  criarSchemaCadastro,
  documentosParaQuemPreenche,
  montarPayload,
  VALORES_INICIAIS,
  type CadastroEntrada,
} from "@/modules/alunos/schema-cadastro";

const HOJE = "2026-12-15";
const FAIXAS = [
  { id: "00000000-0000-0000-0000-000000000001", nome: "Branca", max_graus: 4 },
  { id: "00000000-0000-0000-0000-000000000002", nome: "Coral", max_graus: 0 },
];
const DOCUMENTOS = [
  { codigo: "termo_participacao", nome: "Termo", obrigatorio: true, aplica_a: "todos" as const, aceite_menor_por: "responsavel" as const },
  { codigo: "aviso_privacidade", nome: "Privacidade", obrigatorio: true, aplica_a: "todos" as const, aceite_menor_por: "responsavel" as const },
  { codigo: "declaracao_veracidade", nome: "Veracidade", obrigatorio: true, aplica_a: "todos" as const, aceite_menor_por: "aluno" as const },
  { codigo: "autorizacao_menor", nome: "Autorização", obrigatorio: true, aplica_a: "menores" as const, aceite_menor_por: "responsavel" as const },
  { codigo: "uso_imagem", nome: "Imagem", obrigatorio: false, aplica_a: "todos" as const, aceite_menor_por: "responsavel" as const },
];

const schema = criarSchemaCadastro({ faixas: FAIXAS, documentos: DOCUMENTOS, modo: "publico", hoje: HOJE });

function adulto(extra: Partial<CadastroEntrada> = {}): CadastroEntrada {
  return {
    ...VALORES_INICIAIS,
    nome: "Maria da Silva",
    data_nascimento: "10/05/1995",
    whatsapp: "(71) 99999-1234",
    esportivo: { ...VALORES_INICIAIS.esportivo, ja_praticou: "nao" },
    saude: { ...VALORES_INICIAIS.saude, possui_lesao: "nao", possui_condicao: "nao" },
    aceites: ["termo_participacao", "aviso_privacidade", "declaracao_veracidade"],
    ...extra,
  };
}

function caminhos(r: ReturnType<typeof schema.safeParse>): string[] {
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
}

describe("schema do cadastro público", () => {
  it("aceita um adulto completo", () => {
    expect(schema.safeParse(adulto()).success).toBe(true);
  });

  it("exige nome e sobrenome, data válida e WhatsApp do adulto", () => {
    const r = schema.safeParse(adulto({ nome: "Maria", data_nascimento: "31/02/1990", whatsapp: "" }));
    expect(caminhos(r)).toEqual(expect.arrayContaining(["nome", "data_nascimento"]));
    const r2 = schema.safeParse(adulto({ whatsapp: "" }));
    expect(caminhos(r2)).toContain("whatsapp");
  });

  it("recusa data de nascimento futura", () => {
    expect(caminhos(schema.safeParse(adulto({ data_nascimento: "16/12/2026" })))).toContain("data_nascimento");
  });

  it("recusa CPF inválido", () => {
    expect(caminhos(schema.safeParse(adulto({ cpf: "123.456.789-00" })))).toContain("cpf");
  });

  it("exige a faixa de quem já treinou e respeita o limite de graus", () => {
    const semFaixa = adulto({ esportivo: { ...adulto().esportivo, ja_praticou: "sim" } });
    expect(caminhos(schema.safeParse(semFaixa))).toContain("esportivo.faixa_id");
    const coralComGrau = adulto({ esportivo: { ...adulto().esportivo, ja_praticou: "sim", faixa_id: FAIXAS[1].id, graus: 1 } });
    expect(caminhos(schema.safeParse(coralComGrau))).toContain("esportivo.graus");
    const brancaQuatro = adulto({ esportivo: { ...adulto().esportivo, ja_praticou: "sim", faixa_id: FAIXAS[0].id, graus: 4 } });
    expect(schema.safeParse(brancaQuatro).success).toBe(true);
  });

  it("exige descrição quando há lesão", () => {
    const r = schema.safeParse(adulto({ saude: { ...adulto().saude, possui_lesao: "sim" } }));
    expect(caminhos(r)).toContain("saude.lesao_descricao");
  });

  it("exige os termos obrigatórios", () => {
    expect(caminhos(schema.safeParse(adulto({ aceites: ["termo_participacao"] })))).toContain("aceites");
  });

  it("para menor: exige responsável e quem preenche, e não exige WhatsApp do menor", () => {
    const menor = adulto({ data_nascimento: "01/01/2014", whatsapp: "", aceites: ["declaracao_veracidade"] });
    const r = schema.safeParse(menor);
    expect(caminhos(r)).toEqual(
      expect.arrayContaining(["responsavel.nome", "responsavel.whatsapp", "responsavel.parentesco", "aceito_por_nome"]),
    );
    expect(caminhos(r)).not.toContain("whatsapp");
    const completo = schema.safeParse({
      ...menor,
      aceito_por_nome: "Ana Souza",
      responsavel: { nome: "Ana Souza", cpf: "", whatsapp: "(71) 98888-7777", email: "", parentesco: "Mãe" },
    });
    expect(completo.success).toBe(true);
  });

  it("no modo admin não exige aceites", () => {
    const admin = criarSchemaCadastro({ faixas: FAIXAS, documentos: DOCUMENTOS, modo: "admin", hoje: HOJE });
    expect(admin.safeParse(adulto({ aceites: [] })).success).toBe(true);
  });
});

describe("documentos por quem preenche", () => {
  it("adulto aceita tudo menos o que é só de menores", () => {
    expect(documentosParaQuemPreenche(DOCUMENTOS, false).map((d) => d.codigo)).toEqual([
      "termo_participacao",
      "aviso_privacidade",
      "declaracao_veracidade",
      "uso_imagem",
    ]);
  });
  it("menor aceita só o que lhe cabe; o resto vai pelo link do responsável", () => {
    expect(documentosParaQuemPreenche(DOCUMENTOS, true).map((d) => d.codigo)).toEqual(["declaracao_veracidade"]);
  });
});

describe("montarPayload", () => {
  it("normaliza os dados e limpa o que não se aplica", () => {
    const r = schema.parse(
      adulto({
        nome: "  Maria   da  Silva ",
        cpf: "529.982.247-25",
        email: "MARIA@EXEMPLO.COM",
        esportivo: { ...adulto().esportivo, ja_praticou: "nao", faixa_id: FAIXAS[0].id, graus: 2, peso_kg: "72,5" },
      }),
    );
    const p = montarPayload(r);
    expect(p.nome).toBe("Maria da Silva");
    expect(p.data_nascimento).toBe("1995-05-10");
    expect(p.cpf).toBe("52998224725");
    expect(p.whatsapp).toBe("5571999991234");
    expect(p.email).toBe("maria@exemplo.com");
    expect(p.esportivo.faixa_id).toBeNull();
    expect(p.esportivo.graus).toBe(0);
    expect(p.esportivo.peso_kg).toBe(72.5);
    expect(p.saude.lesao_descricao).toBeNull();
  });
});
