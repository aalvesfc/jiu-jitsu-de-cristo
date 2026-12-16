"use client";

import * as React from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { Check, Loader2, Search } from "lucide-react";
import { Campo, ariaCampo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { GrupoOpcoes } from "@/components/ui/opcoes";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FaixaBarra } from "@/components/marca/faixa";
import { cn } from "@/lib/utils";
import { mascararCpf } from "@/lib/validacao/cpf";
import { mascararTelefone } from "@/lib/validacao/telefone";
import { calcularIdade, dataBrParaISO, mascararData } from "@/lib/validacao/idade";
import { buscarCep, mascararCep } from "@/lib/validacao/cep";
import { ESTADOS, ORIGENS, PARENTESCOS, SEXOS, TEMPOS_EXPERIENCIA } from "../constantes";
import type { CadastroEntrada, CadastroValores } from "../schema-cadastro";
import type { FaixaRef, ObjetivoRef } from "../tipos";

export type FormCadastro = UseFormReturn<CadastroEntrada, unknown, CadastroValores>;

type Erros = Record<string, { message?: string } | undefined>;

function erroDe(form: FormCadastro, caminho: string): string | undefined {
  const partes = caminho.split(".");
  let atual: unknown = form.formState.errors;
  for (const p of partes) {
    if (!atual || typeof atual !== "object") return undefined;
    atual = (atual as Record<string, unknown>)[p];
  }
  return (atual as Erros[string])?.message;
}

/** Idade calculada a partir do campo de nascimento (null se inválido). */
export function useIdade(form: FormCadastro): number | null {
  const data = useWatch({ control: form.control, name: "data_nascimento" });
  const iso = data ? dataBrParaISO(data) : null;
  return iso ? calcularIdade(iso) : null;
}

// ---------------------------------------------------------------------------
// Etapa 01 — Dados pessoais
// ---------------------------------------------------------------------------

export function SecaoDadosPessoais({
  form,
  camposOpcionais = { sexo: true, cpf: true, email: true },
  prefixoId = "cad",
}: {
  form: FormCadastro;
  camposOpcionais?: { sexo?: boolean; cpf?: boolean; email?: boolean };
  prefixoId?: string;
}) {
  const idade = useIdade(form);
  const menor = idade !== null && idade < 18;
  const id = (n: string) => `${prefixoId}-${n}`;
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      <Campo id={id("nome")} rotulo="Nome completo" obrigatorio erro={erroDe(form, "nome")} className="sm:col-span-2">
        <Input
          {...ariaCampo(id("nome"), erroDe(form, "nome"))}
          autoComplete="name"
          autoCapitalize="words"
          {...form.register("nome")}
        />
      </Campo>

      <Campo
        id={id("nascimento")}
        rotulo="Data de nascimento"
        obrigatorio
        erro={erroDe(form, "data_nascimento")}
        ajuda={idade !== null ? `${idade} ano${idade === 1 ? "" : "s"}${menor ? " · menor de idade" : ""}` : "DD/MM/AAAA"}
      >
        <Controller
          control={form.control}
          name="data_nascimento"
          render={({ field }) => (
            <Input
              {...ariaCampo(id("nascimento"), erroDe(form, "data_nascimento"), true)}
              inputMode="numeric"
              autoComplete="bday"
              placeholder="DD/MM/AAAA"
              value={field.value}
              onBlur={field.onBlur}
              onChange={(e) => field.onChange(mascararData(e.target.value))}
            />
          )}
        />
      </Campo>

      {camposOpcionais.sexo !== false && (
        <Campo id={id("sexo")} rotulo="Sexo" erro={erroDe(form, "sexo")}>
          <NativeSelect {...ariaCampo(id("sexo"), erroDe(form, "sexo"))} {...form.register("sexo")}>
            <option value="">Selecione</option>
            {SEXOS.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.rotulo}
              </option>
            ))}
          </NativeSelect>
        </Campo>
      )}

      {camposOpcionais.cpf !== false && (
        <Campo id={id("cpf")} rotulo="CPF" erro={erroDe(form, "cpf")}>
          <Controller
            control={form.control}
            name="cpf"
            render={({ field }) => (
              <Input
                {...ariaCampo(id("cpf"), erroDe(form, "cpf"))}
                inputMode="numeric"
                placeholder="000.000.000-00"
                value={field.value}
                onBlur={field.onBlur}
                onChange={(e) => field.onChange(mascararCpf(e.target.value))}
              />
            )}
          />
        </Campo>
      )}

      <Campo
        id={id("whatsapp")}
        rotulo="WhatsApp"
        obrigatorio={!menor}
        erro={erroDe(form, "whatsapp")}
        ajuda={menor ? "Se o aluno não tiver telefone, usaremos o do responsável." : undefined}
      >
        <Controller
          control={form.control}
          name="whatsapp"
          render={({ field }) => (
            <Input
              {...ariaCampo(id("whatsapp"), erroDe(form, "whatsapp"), menor)}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="(00) 00000-0000"
              value={field.value}
              onBlur={field.onBlur}
              onChange={(e) => field.onChange(mascararTelefone(e.target.value))}
            />
          )}
        />
      </Campo>

      {camposOpcionais.email !== false && (
        <Campo id={id("email")} rotulo="E-mail" erro={erroDe(form, "email")}>
          <Input
            {...ariaCampo(id("email"), erroDe(form, "email"))}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            {...form.register("email")}
          />
        </Campo>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Etapa 02 — Endereço (ViaCEP com preenchimento manual de reserva)
// ---------------------------------------------------------------------------

export function SecaoEndereco({ form, prefixoId = "cad" }: { form: FormCadastro; prefixoId?: string }) {
  const id = (n: string) => `${prefixoId}-end-${n}`;
  const [buscando, setBuscando] = React.useState(false);
  const [aviso, setAviso] = React.useState<string | null>(null);
  const controle = React.useRef<AbortController | null>(null);

  async function consultar(cep: string) {
    controle.current?.abort();
    const c = new AbortController();
    controle.current = c;
    setBuscando(true);
    setAviso(null);
    const r = await buscarCep(cep, c.signal);
    if (c.signal.aborted) return;
    setBuscando(false);
    if (!r) {
      setAviso("Não foi possível consultar o CEP agora. Preencha o endereço manualmente.");
      return;
    }
    const opts = { shouldDirty: true } as const;
    if (r.logradouro) form.setValue("endereco.logradouro", r.logradouro, opts);
    if (r.bairro) form.setValue("endereco.bairro", r.bairro, opts);
    if (r.cidade) form.setValue("endereco.cidade", r.cidade, opts);
    if (r.estado) form.setValue("endereco.estado", r.estado, opts);
    document.getElementById(id("numero"))?.focus();
  }

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-6">
      <Campo
        id={id("cep")}
        rotulo="CEP"
        erro={erroDe(form, "endereco.cep") ?? undefined}
        ajuda={aviso ?? "O endereço é preenchido automaticamente."}
        className="sm:col-span-2"
      >
        <div className="relative">
          <Controller
            control={form.control}
            name="endereco.cep"
            render={({ field }) => (
              <Input
                {...ariaCampo(id("cep"), erroDe(form, "endereco.cep"), true)}
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="00000-000"
                value={field.value}
                onBlur={field.onBlur}
                onChange={(e) => {
                  const v = mascararCep(e.target.value);
                  field.onChange(v);
                  if (v.length === 9) void consultar(v);
                }}
              />
            )}
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground">
            {buscando ? <Loader2 className="size-4 animate-spin" aria-label="Consultando CEP" /> : <Search className="size-4" aria-hidden />}
          </span>
        </div>
      </Campo>
      <Campo id={id("logradouro")} rotulo="Logradouro" erro={erroDe(form, "endereco.logradouro")} className="sm:col-span-4">
        <Input {...ariaCampo(id("logradouro"))} autoComplete="address-line1" {...form.register("endereco.logradouro")} />
      </Campo>
      <Campo id={id("numero")} rotulo="Número" erro={erroDe(form, "endereco.numero")} className="sm:col-span-2">
        <Input {...ariaCampo(id("numero"))} inputMode="text" {...form.register("endereco.numero")} />
      </Campo>
      <Campo id={id("complemento")} rotulo="Complemento" erro={erroDe(form, "endereco.complemento")} className="sm:col-span-4">
        <Input {...ariaCampo(id("complemento"))} autoComplete="address-line2" {...form.register("endereco.complemento")} />
      </Campo>
      <Campo id={id("bairro")} rotulo="Bairro" erro={erroDe(form, "endereco.bairro")} className="sm:col-span-2">
        <Input {...ariaCampo(id("bairro"))} {...form.register("endereco.bairro")} />
      </Campo>
      <Campo id={id("cidade")} rotulo="Cidade" erro={erroDe(form, "endereco.cidade")} className="sm:col-span-3">
        <Input {...ariaCampo(id("cidade"))} autoComplete="address-level2" {...form.register("endereco.cidade")} />
      </Campo>
      <Campo id={id("estado")} rotulo="Estado" erro={erroDe(form, "endereco.estado")} className="sm:col-span-1">
        <NativeSelect {...ariaCampo(id("estado"))} autoComplete="address-level1" {...form.register("endereco.estado")}>
          <option value="">UF</option>
          {ESTADOS.map((uf) => (
            <option key={uf} value={uf}>
              {uf}
            </option>
          ))}
        </NativeSelect>
      </Campo>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Etapa 03 — Perfil esportivo
// ---------------------------------------------------------------------------

export function SeletorFaixa({
  faixas,
  valor,
  aoMudar,
  idade,
  invalido,
  id,
}: {
  faixas: FaixaRef[];
  valor: string;
  aoMudar: (id: string) => void;
  idade: number | null;
  invalido?: boolean;
  id: string;
}) {
  // Faixas infantis primeiro para menores de 16; adultas primeiro para os demais.
  const infantilPrimeiro = idade !== null && idade < 16;
  const ordem = infantilPrimeiro ? (["infantil", "adulta"] as const) : (["adulta", "infantil"] as const);
  const grupos = ordem.map((cat) => ({ cat, lista: faixas.filter((f) => f.categoria === cat && f.ativa) }));
  return (
    <div id={id} className="flex flex-col gap-4" role="radiogroup" aria-label="Faixa atual" aria-invalid={invalido || undefined}>
      {grupos.map((g) => (
        <fieldset key={g.cat} className="flex flex-col gap-2">
          <legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {g.cat === "adulta" ? "Faixas adultas" : "Faixas infantis"}
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {g.lista.map((f) => {
              const ativo = f.id === valor;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={ativo}
                  onClick={() => aoMudar(f.id)}
                  className={cn(
                    "flex h-12 items-center gap-3 rounded-md border px-3 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
                    ativo ? "border-primary bg-accent ring-1 ring-primary" : "border-input bg-card hover:bg-accent",
                  )}
                >
                  <FaixaBarra faixa={f} />
                  <span className="flex-1 font-medium">{f.nome}</span>
                  {ativo && <Check className="size-4" aria-hidden />}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

export function SeletorGraus({
  max,
  valor,
  aoMudar,
  id,
}: {
  max: number;
  valor: number;
  aoMudar: (n: number) => void;
  id: string;
}) {
  if (max === 0) {
    return <p className="text-sm text-muted-foreground">Esta faixa não utiliza graus.</p>;
  }
  return (
    <div id={id} role="radiogroup" aria-label="Quantidade de graus" className="flex flex-wrap gap-2">
      {Array.from({ length: max + 1 }).map((_, n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={valor === n}
          onClick={() => aoMudar(n)}
          className={cn(
            "size-11 rounded-md border text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30 md:size-10",
            valor === n ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent",
          )}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

export function SecaoPerfilEsportivo({
  form,
  faixas,
  objetivos,
  mostrarPesoAltura = true,
  prefixoId = "cad",
}: {
  form: FormCadastro;
  faixas: FaixaRef[];
  objetivos: ObjetivoRef[];
  mostrarPesoAltura?: boolean;
  prefixoId?: string;
}) {
  const id = (n: string) => `${prefixoId}-esp-${n}`;
  const idade = useIdade(form);
  const jaPraticou = useWatch({ control: form.control, name: "esportivo.ja_praticou" });
  const faixaId = useWatch({ control: form.control, name: "esportivo.faixa_id" }) ?? "";
  const graus = Number(useWatch({ control: form.control, name: "esportivo.graus" }) ?? 0);
  const selecionados = useWatch({ control: form.control, name: "esportivo.objetivos" }) ?? [];
  const faixa = faixas.find((f) => f.id === faixaId);

  React.useEffect(() => {
    if (faixa && graus > faixa.max_graus) form.setValue("esportivo.graus", faixa.max_graus);
  }, [faixa, graus, form]);

  const outrosId = objetivos.find((o) => o.codigo === "outros")?.id;

  return (
    <div className="flex flex-col gap-6">
      <Campo id={id("praticou")} rotulo="Já praticou Jiu-Jitsu?" obrigatorio erro={erroDe(form, "esportivo.ja_praticou")}>
        <Controller
          control={form.control}
          name="esportivo.ja_praticou"
          render={({ field }) => (
            <GrupoOpcoes
              id={id("praticou")}
              rotuloAcessivel="Já praticou Jiu-Jitsu?"
              valor={field.value}
              invalido={Boolean(erroDe(form, "esportivo.ja_praticou"))}
              aoMudar={(v) => {
                field.onChange(v);
                if (v === "nao") {
                  form.setValue("esportivo.faixa_id", "");
                  form.setValue("esportivo.graus", 0);
                  form.setValue("esportivo.tempo_experiencia", "");
                  form.setValue("esportivo.academia_anterior", "");
                }
              }}
              opcoes={[
                { valor: "sim", rotulo: "Sim" },
                { valor: "nao", rotulo: "Não" },
              ]}
            />
          )}
        />
      </Campo>

      {jaPraticou === "nao" && (
        <div className="flex items-center gap-3 rounded-lg border bg-muted/50 px-4 py-3 text-sm">
          <FaixaBarra
            faixa={{ nome: "Branca", cor_principal: "#F4F4F2", padrao: "solida", cor_ponteira: "#111111" }}
          />
          <span>Você começará na faixa branca, sem graus.</span>
        </div>
      )}

      {jaPraticou === "sim" && (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Campo id={id("tempo")} rotulo="Tempo de experiência" erro={erroDe(form, "esportivo.tempo_experiencia")}>
              <NativeSelect {...ariaCampo(id("tempo"))} {...form.register("esportivo.tempo_experiencia")}>
                <option value="">Selecione</option>
                {TEMPOS_EXPERIENCIA.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.rotulo}
                  </option>
                ))}
              </NativeSelect>
            </Campo>
            <Campo id={id("academia")} rotulo="Academia anterior" erro={erroDe(form, "esportivo.academia_anterior")}>
              <Input {...ariaCampo(id("academia"))} {...form.register("esportivo.academia_anterior")} />
            </Campo>
          </div>

          <Campo
            id={id("faixa")}
            rotulo="Faixa atual"
            obrigatorio
            erro={erroDe(form, "esportivo.faixa_id")}
            ajuda="A graduação informada será validada pela equipe técnica."
          >
            <Controller
              control={form.control}
              name="esportivo.faixa_id"
              render={({ field }) => (
                <SeletorFaixa
                  id={id("faixa")}
                  faixas={faixas}
                  valor={field.value ?? ""}
                  aoMudar={field.onChange}
                  idade={idade}
                  invalido={Boolean(erroDe(form, "esportivo.faixa_id"))}
                />
              )}
            />
          </Campo>

          {faixa && (
            <Campo id={id("graus")} rotulo="Quantidade de graus" obrigatorio erro={erroDe(form, "esportivo.graus")}>
              <div className="flex flex-col gap-3">
                <Controller
                  control={form.control}
                  name="esportivo.graus"
                  render={({ field }) => (
                    <SeletorGraus id={id("graus")} max={faixa.max_graus} valor={Number(field.value ?? 0)} aoMudar={field.onChange} />
                  )}
                />
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                  <FaixaBarra faixa={faixa} graus={graus} altura={18} className="w-28" />
                  <span>
                    {faixa.nome} · {graus} grau{graus === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            </Campo>
          )}
        </>
      )}

      {mostrarPesoAltura && (
        <div className="grid grid-cols-2 gap-5">
          <Campo id={id("peso")} rotulo="Peso (kg)" erro={erroDe(form, "esportivo.peso_kg")}>
            <Input {...ariaCampo(id("peso"), erroDe(form, "esportivo.peso_kg"))} inputMode="decimal" placeholder="Ex.: 72,5" {...form.register("esportivo.peso_kg")} />
          </Campo>
          <Campo id={id("altura")} rotulo="Altura (cm)" erro={erroDe(form, "esportivo.altura_cm")}>
            <Input {...ariaCampo(id("altura"), erroDe(form, "esportivo.altura_cm"))} inputMode="numeric" placeholder="Ex.: 175" {...form.register("esportivo.altura_cm")} />
          </Campo>
        </div>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-medium">
          Objetivos com o Jiu-Jitsu <span className="text-xs font-normal text-muted-foreground">(escolha quantos quiser)</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {objetivos.map((o) => {
            const marcado = selecionados.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                role="checkbox"
                aria-checked={marcado}
                onClick={() =>
                  form.setValue(
                    "esportivo.objetivos",
                    marcado ? selecionados.filter((x) => x !== o.id) : [...selecionados, o.id],
                    { shouldDirty: true },
                  )
                }
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
                  marcado ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent",
                )}
              >
                {marcado && <Check className="size-3.5" aria-hidden />}
                {o.nome}
              </button>
            );
          })}
        </div>
        {outrosId && selecionados.includes(outrosId) && (
          <Campo id={id("outro")} rotulo="Qual outro objetivo?" erro={erroDe(form, "esportivo.objetivo_outro")}>
            <Input {...ariaCampo(id("outro"))} {...form.register("esportivo.objetivo_outro")} />
          </Campo>
        )}
      </fieldset>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Etapa 04 — Saúde e emergência
// ---------------------------------------------------------------------------

export function SecaoSaude({ form, prefixoId = "cad" }: { form: FormCadastro; prefixoId?: string }) {
  const id = (n: string) => `${prefixoId}-sau-${n}`;
  const lesao = useWatch({ control: form.control, name: "saude.possui_lesao" });
  const condicao = useWatch({ control: form.control, name: "saude.possui_condicao" });
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        Pedimos apenas o necessário para a sua segurança nos treinos. Essas informações ficam protegidas e só são vistas
        por pessoas autorizadas.
      </p>
      <Campo
        id={id("lesao")}
        rotulo="Possui alguma lesão ou restrição relevante para a prática esportiva?"
        obrigatorio
        erro={erroDe(form, "saude.possui_lesao")}
      >
        <Controller
          control={form.control}
          name="saude.possui_lesao"
          render={({ field }) => (
            <GrupoOpcoes
              id={id("lesao")}
              rotuloAcessivel="Possui lesão ou restrição?"
              valor={field.value}
              aoMudar={field.onChange}
              invalido={Boolean(erroDe(form, "saude.possui_lesao"))}
              opcoes={[
                { valor: "sim", rotulo: "Sim" },
                { valor: "nao", rotulo: "Não" },
              ]}
            />
          )}
        />
      </Campo>
      {lesao === "sim" && (
        <Campo id={id("lesao-desc")} rotulo="Qual lesão ou restrição?" obrigatorio erro={erroDe(form, "saude.lesao_descricao")}>
          <Textarea {...ariaCampo(id("lesao-desc"), erroDe(form, "saude.lesao_descricao"))} rows={3} {...form.register("saude.lesao_descricao")} />
        </Campo>
      )}
      <Campo
        id={id("condicao")}
        rotulo="Possui alguma condição de saúde que exija cuidados durante os treinos?"
        obrigatorio
        erro={erroDe(form, "saude.possui_condicao")}
      >
        <Controller
          control={form.control}
          name="saude.possui_condicao"
          render={({ field }) => (
            <GrupoOpcoes
              id={id("condicao")}
              rotuloAcessivel="Possui condição de saúde que exija cuidados?"
              valor={field.value}
              aoMudar={field.onChange}
              invalido={Boolean(erroDe(form, "saude.possui_condicao"))}
              opcoes={[
                { valor: "sim", rotulo: "Sim" },
                { valor: "nao", rotulo: "Não" },
              ]}
            />
          )}
        />
      </Campo>
      {condicao === "sim" && (
        <Campo
          id={id("condicao-desc")}
          rotulo="Quais cuidados são necessários?"
          obrigatorio
          erro={erroDe(form, "saude.condicao_descricao")}
        >
          <Textarea {...ariaCampo(id("condicao-desc"), erroDe(form, "saude.condicao_descricao"))} rows={3} {...form.register("saude.condicao_descricao")} />
        </Campo>
      )}
      {(lesao === "sim" || condicao === "sim") && (
        <Campo id={id("cuidados")} rotulo="Informações complementares sobre cuidados" erro={erroDe(form, "saude.cuidados_complementares")}>
          <Textarea {...ariaCampo(id("cuidados"))} rows={2} {...form.register("saude.cuidados_complementares")} />
        </Campo>
      )}

      <fieldset className="flex flex-col gap-4 border-t pt-6">
        <legend className="text-sm font-semibold">Contato de emergência</legend>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Campo id={id("eme-nome")} rotulo="Nome" erro={erroDe(form, "emergencia.nome")} className="sm:col-span-2">
            <Input {...ariaCampo(id("eme-nome"), erroDe(form, "emergencia.nome"))} {...form.register("emergencia.nome")} />
          </Campo>
          <Campo id={id("eme-tel")} rotulo="Telefone" erro={erroDe(form, "emergencia.telefone")}>
            <Controller
              control={form.control}
              name="emergencia.telefone"
              render={({ field }) => (
                <Input
                  {...ariaCampo(id("eme-tel"), erroDe(form, "emergencia.telefone"))}
                  type="tel"
                  inputMode="tel"
                  placeholder="(00) 00000-0000"
                  value={field.value}
                  onBlur={field.onBlur}
                  onChange={(e) => field.onChange(mascararTelefone(e.target.value))}
                />
              )}
            />
          </Campo>
          <Campo id={id("eme-rel")} rotulo="Parentesco ou relação" erro={erroDe(form, "emergencia.relacionamento")}>
            <Input {...ariaCampo(id("eme-rel"))} placeholder="Ex.: mãe, cônjuge, amigo" {...form.register("emergencia.relacionamento")} />
          </Campo>
        </div>
      </fieldset>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Etapa 05 — Responsável legal
// ---------------------------------------------------------------------------

export function SecaoResponsavel({
  form,
  prefixoId = "cad",
  textoAutorizacao = true,
}: {
  form: FormCadastro;
  prefixoId?: string;
  textoAutorizacao?: boolean;
}) {
  const id = (n: string) => `${prefixoId}-resp-${n}`;
  return (
    <div className="flex flex-col gap-6">
      {textoAutorizacao && (
        <Alert variant="info">
          <AlertTitle>Autorização do responsável</AlertTitle>
          <AlertDescription>
            Por se tratar de menor de idade, a participação depende da confirmação do responsável legal. Após o envio, a
            equipe do CJJ enviará um link de confirmação para o WhatsApp do responsável.
          </AlertDescription>
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Campo id={id("nome")} rotulo="Nome completo do responsável" obrigatorio erro={erroDe(form, "responsavel.nome")} className="sm:col-span-2">
          <Input {...ariaCampo(id("nome"), erroDe(form, "responsavel.nome"))} autoCapitalize="words" {...form.register("responsavel.nome")} />
        </Campo>
        <Campo id={id("parentesco")} rotulo="Grau de parentesco" obrigatorio erro={erroDe(form, "responsavel.parentesco")}>
          <NativeSelect {...ariaCampo(id("parentesco"), erroDe(form, "responsavel.parentesco"))} {...form.register("responsavel.parentesco")}>
            <option value="">Selecione</option>
            {PARENTESCOS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </NativeSelect>
        </Campo>
        <Campo id={id("whatsapp")} rotulo="WhatsApp do responsável" obrigatorio erro={erroDe(form, "responsavel.whatsapp")}>
          <Controller
            control={form.control}
            name="responsavel.whatsapp"
            render={({ field }) => (
              <Input
                {...ariaCampo(id("whatsapp"), erroDe(form, "responsavel.whatsapp"))}
                type="tel"
                inputMode="tel"
                placeholder="(00) 00000-0000"
                value={field.value}
                onBlur={field.onBlur}
                onChange={(e) => field.onChange(mascararTelefone(e.target.value))}
              />
            )}
          />
        </Campo>
        <Campo
          id={id("cpf")}
          rotulo="CPF do responsável"
          erro={erroDe(form, "responsavel.cpf")}
          ajuda="Será solicitado na confirmação da autorização, caso não informado agora."
        >
          <Controller
            control={form.control}
            name="responsavel.cpf"
            render={({ field }) => (
              <Input
                {...ariaCampo(id("cpf"), erroDe(form, "responsavel.cpf"), true)}
                inputMode="numeric"
                placeholder="000.000.000-00"
                value={field.value}
                onBlur={field.onBlur}
                onChange={(e) => field.onChange(mascararCpf(e.target.value))}
              />
            )}
          />
        </Campo>
        <Campo id={id("email")} rotulo="E-mail do responsável" erro={erroDe(form, "responsavel.email")}>
          <Input {...ariaCampo(id("email"), erroDe(form, "responsavel.email"))} type="email" inputMode="email" autoCapitalize="none" {...form.register("responsavel.email")} />
        </Campo>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Etapa 06 — Informações complementares
// ---------------------------------------------------------------------------

export function SecaoComplementar({ form, prefixoId = "cad" }: { form: FormCadastro; prefixoId?: string }) {
  const id = (n: string) => `${prefixoId}-comp-${n}`;
  const origem = useWatch({ control: form.control, name: "origem_conhecimento" });
  return (
    <div className="flex flex-col gap-6">
      <Campo id={id("origem")} rotulo="Como conheceu o CJJ?" erro={erroDe(form, "origem_conhecimento")}>
        <Controller
          control={form.control}
          name="origem_conhecimento"
          render={({ field }) => (
            <div id={id("origem")} role="radiogroup" aria-label="Como conheceu o CJJ?" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ORIGENS.map((o) => (
                <button
                  key={o.valor}
                  type="button"
                  role="radio"
                  aria-checked={field.value === o.valor}
                  onClick={() => field.onChange(field.value === o.valor ? "" : o.valor)}
                  className={cn(
                    "h-11 rounded-md border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30 md:h-10",
                    field.value === o.valor ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent",
                  )}
                >
                  {o.rotulo}
                </button>
              ))}
            </div>
          )}
        />
      </Campo>
      {origem === "outros" && (
        <Campo id={id("outro")} rotulo="Conte como conheceu" obrigatorio erro={erroDe(form, "origem_outro")}>
          <Input {...ariaCampo(id("outro"), erroDe(form, "origem_outro"))} {...form.register("origem_outro")} />
        </Campo>
      )}
      <Campo id={id("obs")} rotulo="Observações adicionais" erro={erroDe(form, "observacoes")}>
        <Textarea {...ariaCampo(id("obs"))} rows={4} {...form.register("observacoes")} />
      </Campo>
    </div>
  );
}

export { erroDe };
