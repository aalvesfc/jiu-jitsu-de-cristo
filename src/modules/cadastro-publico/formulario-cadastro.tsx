"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { iniciarCarregamento } from "@/components/carregamento/barra-navegacao";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Check, FileText, Pencil, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Campo, ariaCampo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FaixaBarra } from "@/components/marca/faixa";
import { cn } from "@/lib/utils";
import { formatarTelefone } from "@/lib/validacao/telefone";
import {
  SecaoComplementar,
  SecaoDadosPessoais,
  SecaoEndereco,
  SecaoPerfilEsportivo,
  SecaoResponsavel,
  SecaoSaude,
  erroDe,
  useIdade,
  type FormCadastro,
} from "@/modules/alunos/componentes/campos-cadastro";
import {
  VALORES_INICIAIS,
  criarSchemaCadastro,
  documentosParaQuemPreenche,
  type CadastroEntrada,
  type CadastroValores,
} from "@/modules/alunos/schema-cadastro";
import { ORIGENS, PARENTESCOS, SEXOS, TEMPOS_EXPERIENCIA, rotulo } from "@/modules/alunos/constantes";
import type { DocumentoVigente, ReferenciasCadastro } from "@/modules/alunos/tipos";
import { enviarCadastroPublico } from "./acoes";
import type { ConfigPublica } from "./dados";

type EtapaId = "pessoais" | "endereco" | "esportivo" | "saude" | "responsavel" | "complementar" | "termos" | "revisao";

type Etapa = { id: EtapaId; titulo: string; descricao: string; campos: string[] };

const TODAS: Etapa[] = [
  { id: "pessoais", titulo: "Dados pessoais", descricao: "Quem é o aluno.", campos: ["nome", "data_nascimento", "sexo", "cpf", "whatsapp", "email"] },
  { id: "endereco", titulo: "Endereço", descricao: "Todos os campos são opcionais.", campos: ["endereco"] },
  { id: "esportivo", titulo: "Perfil esportivo", descricao: "Sua experiência no Jiu-Jitsu.", campos: ["esportivo"] },
  { id: "saude", titulo: "Saúde e emergência", descricao: "Para a sua segurança nos treinos.", campos: ["saude", "emergencia"] },
  { id: "responsavel", titulo: "Responsável legal", descricao: "Obrigatório para menores de 18 anos.", campos: ["responsavel"] },
  { id: "complementar", titulo: "Informações complementares", descricao: "Ajude-nos a conhecer você.", campos: ["origem_conhecimento", "origem_outro", "observacoes"] },
  { id: "termos", titulo: "Termos e autorizações", descricao: "Leia e confirme para concluir.", campos: ["aceites", "uso_imagem", "aceito_por_nome"] },
  { id: "revisao", titulo: "Revisão", descricao: "Confira os dados antes de enviar.", campos: [] },
];

export function FormularioCadastro({
  config,
  referencias,
}: {
  config: ConfigPublica;
  referencias: ReferenciasCadastro;
}) {
  const router = useRouter();
  const schema = React.useMemo(
    () => criarSchemaCadastro({ faixas: referencias.faixas, documentos: referencias.documentos, modo: "publico" }),
    [referencias],
  );
  const form = useForm<CadastroEntrada, unknown, CadastroValores>({
    resolver: zodResolver(schema),
    defaultValues: VALORES_INICIAIS,
    mode: "onTouched",
    shouldFocusError: true,
  });

  const idade = useIdade(form);
  const menor = idade !== null && idade < 18;
  const etapas = React.useMemo(
    () => TODAS.filter((e) => (e.id === "responsavel" ? menor : e.id === "endereco" ? config.camposOpcionais.endereco : true)),
    [menor, config.camposOpcionais.endereco],
  );
  const [indice, setIndice] = React.useState(0);
  const etapa = etapas[Math.min(indice, etapas.length - 1)];
  const tituloRef = React.useRef<HTMLHeadingElement>(null);
  const iniciadoEm = React.useRef<number>(0);
  const enviando = React.useRef(false);
  const [honeypot, setHoneypot] = React.useState("");
  const [estadoEnvio, setEstadoEnvio] = React.useState<"parado" | "enviando">("parado");

  React.useEffect(() => {
    iniciadoEm.current = Date.now();
  }, []);

  function irPara(i: number) {
    setIndice(i);
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
      tituloRef.current?.focus({ preventScroll: true });
    });
  }

  async function avancar() {
    const ok = await form.trigger(etapa.campos as Parameters<FormCadastro["trigger"]>[0], { shouldFocus: true });
    if (!ok) {
      toast.error("Confira os campos destacados.");
      return;
    }
    irPara(indice + 1);
  }

  async function enviar(valores: CadastroValores) {
    if (enviando.current) return;
    enviando.current = true;
    setEstadoEnvio("enviando");
    try {
      const r = await enviarCadastroPublico(valores, { iniciadoEm: iniciadoEm.current, site: honeypot });
      if (r.ok) {
        iniciarCarregamento();
        router.replace(`/cadastro/sucesso${r.menor ? "?menor=1" : ""}`);
        return;
      }
      if (r.campos) {
        for (const [campo, mensagem] of Object.entries(r.campos)) {
          form.setError(campo as Parameters<FormCadastro["setError"]>[0], { message: mensagem });
        }
        const primeiro = Object.keys(r.campos)[0]?.split(".")[0];
        const alvo = etapas.findIndex((e) => e.campos.some((c) => c === primeiro));
        if (alvo >= 0) irPara(alvo);
      }
      toast.error(r.erro);
    } catch {
      toast.error("Sem conexão com o servidor. Verifique sua internet e tente novamente.");
    } finally {
      enviando.current = false;
      setEstadoEnvio("parado");
    }
  }

  const ultima = indice === etapas.length - 1;
  const progresso = Math.round(((indice + 1) / etapas.length) * 100);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!ultima) void avancar();
        else void form.handleSubmit(enviar, () => toast.error("Há campos pendentes. Revise as etapas."))();
      }}
      className="flex flex-col gap-6"
    >
      {/* Progresso */}
      <div className="flex flex-col gap-3" aria-live="polite">
        <div className="flex items-baseline justify-between text-xs font-medium text-muted-foreground">
          <span>
            Etapa {indice + 1} de {etapas.length}
          </span>
          <span className="numeros-tabulares">{progresso}%</span>
        </div>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progresso}
          aria-label="Progresso do cadastro"
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${progresso}%` }} />
        </div>
        <ol className="hidden gap-1 sm:flex" aria-label="Etapas">
          {etapas.map((e, i) => (
            <li key={e.id} className="flex-1">
              <span
                className={cn(
                  "block truncate text-[11px] font-medium",
                  i === indice ? "text-foreground" : i < indice ? "text-muted-foreground" : "text-muted-foreground/60",
                )}
                aria-current={i === indice ? "step" : undefined}
              >
                {i < indice && <Check className="mr-0.5 inline size-3" aria-hidden />}
                {e.titulo}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <section className="rounded-2xl border bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-8" aria-labelledby="titulo-etapa">
        <header className="mb-6 flex flex-col gap-1">
          <span className="titulo-display text-sm text-muted-foreground">{String(indice + 1).padStart(2, "0")}</span>
          <h2 id="titulo-etapa" ref={tituloRef} tabIndex={-1} className="text-xl font-semibold outline-none sm:text-2xl">
            {etapa.titulo}
          </h2>
          <p className="text-sm text-muted-foreground">{etapa.descricao}</p>
        </header>

        {etapa.id === "pessoais" && <SecaoDadosPessoais form={form} camposOpcionais={config.camposOpcionais} />}
        {etapa.id === "endereco" && <SecaoEndereco form={form} />}
        {etapa.id === "esportivo" && (
          <SecaoPerfilEsportivo
            form={form}
            faixas={referencias.faixas}
            objetivos={referencias.objetivos}
            mostrarPesoAltura={config.camposOpcionais.peso_altura}
          />
        )}
        {etapa.id === "saude" && <SecaoSaude form={form} />}
        {etapa.id === "responsavel" && <SecaoResponsavel form={form} />}
        {etapa.id === "complementar" && <SecaoComplementar form={form} />}
        {etapa.id === "termos" && <EtapaTermos form={form} documentos={referencias.documentos} menor={menor} />}
        {etapa.id === "revisao" && (
          <EtapaRevisao
            form={form}
            referencias={referencias}
            menor={menor}
            idade={idade}
            aoEditar={(id) => irPara(etapas.findIndex((e) => e.id === id))}
            etapas={etapas}
          />
        )}

        {/* Armadilha para robôs: invisível para pessoas e leitores de tela. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Site
            <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
          </label>
        </div>
      </section>

      <div className="sticky bottom-0 -mx-4 flex gap-3 border-t bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        {indice > 0 && (
          <Button type="button" variant="outline" size="lg" onClick={() => irPara(indice - 1)} disabled={estadoEnvio === "enviando"}>
            <ArrowLeft /> Voltar
          </Button>
        )}
        <Button type="submit" size="lg" className="flex-1 sm:ml-auto sm:flex-none" carregando={estadoEnvio === "enviando"}>
          {ultima ? (
            estadoEnvio === "enviando" ? "Enviando..." : "Confirmar e enviar cadastro"
          ) : (
            <>
              Continuar <ArrowRight />
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

function DocumentoLegal({ doc }: { doc: DocumentoVigente }) {
  return (
    <details className="group rounded-lg border bg-background/60">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/30 [&::-webkit-details-marker]:hidden">
        <FileText className="size-4 text-muted-foreground" aria-hidden />
        <span className="flex-1">
          {doc.nome}
          <span className="ml-2 text-xs font-normal text-muted-foreground">versão {doc.versao}</span>
        </span>
        <span className="text-xs text-muted-foreground group-open:hidden">Ler</span>
        <span className="hidden text-xs text-muted-foreground group-open:inline">Fechar</span>
      </summary>
      <div className="max-h-64 overflow-y-auto border-t px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
        {doc.conteudo}
      </div>
    </details>
  );
}

function EtapaTermos({
  form,
  documentos,
  menor,
}: {
  form: FormCadastro;
  documentos: DocumentoVigente[];
  menor: boolean;
}) {
  const aceites = useWatch({ control: form.control, name: "aceites" }) ?? [];
  const usoImagem = Boolean(useWatch({ control: form.control, name: "uso_imagem" }));
  const proprios = documentosParaQuemPreenche(documentos, menor);
  const doResponsavel = menor ? documentos.filter((d) => d.aceite_menor_por === "responsavel") : [];
  const obrigatorios = proprios.filter((d) => d.obrigatorio);
  const imagem = proprios.find((d) => !d.obrigatorio);
  const provisorio = documentos.some((d) => d.provisorio);

  function alternar(codigo: string, marcado: boolean) {
    form.setValue("aceites", marcado ? [...aceites, codigo] : aceites.filter((c) => c !== codigo), {
      shouldValidate: form.formState.isSubmitted || Boolean(form.formState.errors.aceites),
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {provisorio && (
        <Alert variant="alerta">
          <ShieldCheck />
          <div>
            <AlertTitle>Ambiente de testes</AlertTitle>
            <AlertDescription>Os textos abaixo são provisórios e ainda não foram aprovados.</AlertDescription>
          </div>
        </Alert>
      )}

      <div className="flex flex-col gap-3">
        {obrigatorios.map((d) => (
          <div key={d.codigo} className="flex flex-col gap-2">
            <DocumentoLegal doc={d} />
            <label className="flex items-start gap-3 px-1 py-1 text-sm">
              <Checkbox
                checked={aceites.includes(d.codigo)}
                onCheckedChange={(v) => alternar(d.codigo, v === true)}
                aria-label={`Li e aceito: ${d.nome}`}
                className="mt-0.5"
              />
              <span>
                Li e aceito o documento <strong className="font-medium">{d.nome}</strong>.
              </span>
            </label>
          </div>
        ))}
        {erroDe(form, "aceites") && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {erroDe(form, "aceites")}
          </p>
        )}
      </div>

      {imagem && (
        <div className="flex flex-col gap-2 border-t pt-6">
          <DocumentoLegal doc={imagem} />
          <label className="flex items-start gap-3 px-1 py-1 text-sm">
            <Checkbox
              checked={usoImagem}
              onCheckedChange={(v) => form.setValue("uso_imagem", v === true)}
              aria-label="Autorizo o uso de imagem"
              className="mt-0.5"
            />
            <span>
              Autorizo o uso de imagem. <span className="text-muted-foreground">Opcional: a recusa não impede a inscrição.</span>
            </span>
          </label>
        </div>
      )}

      {menor && (
        <>
          <Alert variant="info">
            <ShieldCheck />
            <div>
              <AlertTitle>Confirmação do responsável legal</AlertTitle>
              <AlertDescription>
                <p>
                  {doResponsavel.map((d) => d.nome).join(", ")} serão confirmados pelo responsável legal, por um link
                  enviado pela equipe do CJJ ao WhatsApp dele. A inscrição só é aprovada após essa confirmação.
                </p>
              </AlertDescription>
            </div>
          </Alert>
          <Campo id="cad-quem" rotulo="Nome de quem está preenchendo" obrigatorio erro={erroDe(form, "aceito_por_nome")}>
            <Input {...ariaCampo("cad-quem", erroDe(form, "aceito_por_nome"))} autoCapitalize="words" {...form.register("aceito_por_nome")} />
          </Campo>
        </>
      )}
    </div>
  );
}

function Linha({ rotulo: r, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-muted-foreground">{r}</dt>
      <dd className="text-right font-medium break-words">{valor || "—"}</dd>
    </div>
  );
}

function BlocoRevisao({
  titulo,
  aoEditar,
  children,
}: {
  titulo: string;
  aoEditar: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{titulo}</h3>
        <Button type="button" variant="ghost" size="sm" onClick={aoEditar} aria-label={`Editar ${titulo}`}>
          <Pencil /> Editar
        </Button>
      </div>
      <dl className="divide-y">{children}</dl>
    </div>
  );
}

function EtapaRevisao({
  form,
  referencias,
  menor,
  idade,
  aoEditar,
  etapas,
}: {
  form: FormCadastro;
  referencias: ReferenciasCadastro;
  menor: boolean;
  idade: number | null;
  aoEditar: (id: EtapaId) => void;
  etapas: Etapa[];
}) {
  const v = form.getValues();
  const faixa = referencias.faixas.find((f) => f.id === v.esportivo.faixa_id);
  const objetivos = referencias.objetivos.filter((o) => v.esportivo.objetivos?.includes(o.id)).map((o) => o.nome);
  const tem = (id: EtapaId) => etapas.some((e) => e.id === id);
  const endereco = [v.endereco?.logradouro, v.endereco?.numero, v.endereco?.bairro, v.endereco?.cidade, v.endereco?.estado]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="flex flex-col gap-4">
      <BlocoRevisao titulo="Dados pessoais" aoEditar={() => aoEditar("pessoais")}>
        <Linha rotulo="Nome" valor={v.nome} />
        <Linha rotulo="Nascimento" valor={`${v.data_nascimento}${idade !== null ? ` (${idade} anos)` : ""}`} />
        <Linha rotulo="Sexo" valor={rotulo(SEXOS, v.sexo)} />
        <Linha rotulo="CPF" valor={v.cpf} />
        <Linha rotulo="WhatsApp" valor={v.whatsapp ? formatarTelefone(v.whatsapp) : ""} />
        <Linha rotulo="E-mail" valor={v.email} />
      </BlocoRevisao>
      {tem("endereco") && (
        <BlocoRevisao titulo="Endereço" aoEditar={() => aoEditar("endereco")}>
          <Linha rotulo="CEP" valor={v.endereco?.cep} />
          <Linha rotulo="Endereço" valor={endereco} />
        </BlocoRevisao>
      )}
      <BlocoRevisao titulo="Perfil esportivo" aoEditar={() => aoEditar("esportivo")}>
        <Linha rotulo="Já praticou" valor={v.esportivo.ja_praticou === "sim" ? "Sim" : "Não"} />
        {v.esportivo.ja_praticou === "sim" && (
          <>
            <Linha rotulo="Experiência" valor={rotulo(TEMPOS_EXPERIENCIA, v.esportivo.tempo_experiencia)} />
            <Linha rotulo="Academia anterior" valor={v.esportivo.academia_anterior} />
          </>
        )}
        <Linha
          rotulo="Faixa"
          valor={
            v.esportivo.ja_praticou === "sim" && faixa ? (
              <span className="inline-flex items-center gap-2">
                <FaixaBarra faixa={faixa} graus={Number(v.esportivo.graus ?? 0)} />
                {faixa.nome} · {Number(v.esportivo.graus ?? 0)} grau(s)
              </span>
            ) : (
              "Branca (iniciante)"
            )
          }
        />
        <Linha rotulo="Peso / altura" valor={[v.esportivo.peso_kg && `${v.esportivo.peso_kg} kg`, v.esportivo.altura_cm && `${v.esportivo.altura_cm} cm`].filter(Boolean).join(" · ")} />
        <Linha rotulo="Objetivos" valor={objetivos.join(", ")} />
      </BlocoRevisao>
      <BlocoRevisao titulo="Saúde e emergência" aoEditar={() => aoEditar("saude")}>
        <Linha rotulo="Lesão ou restrição" valor={v.saude.possui_lesao === "sim" ? "Sim" : "Não"} />
        <Linha rotulo="Condição de saúde" valor={v.saude.possui_condicao === "sim" ? "Sim" : "Não"} />
        <Linha rotulo="Contato de emergência" valor={v.emergencia.nome ? `${v.emergencia.nome} · ${formatarTelefone(v.emergencia.telefone ?? "")}` : ""} />
      </BlocoRevisao>
      {menor && (
        <BlocoRevisao titulo="Responsável legal" aoEditar={() => aoEditar("responsavel")}>
          <Linha rotulo="Nome" valor={v.responsavel.nome} />
          <Linha rotulo="Parentesco" valor={PARENTESCOS.find((p) => p === v.responsavel.parentesco) ?? v.responsavel.parentesco} />
          <Linha rotulo="WhatsApp" valor={v.responsavel.whatsapp ? formatarTelefone(v.responsavel.whatsapp) : ""} />
        </BlocoRevisao>
      )}
      <BlocoRevisao titulo="Complementares" aoEditar={() => aoEditar("complementar")}>
        <Linha rotulo="Como conheceu" valor={v.origem_conhecimento === "outros" ? v.origem_outro : rotulo(ORIGENS, v.origem_conhecimento)} />
        <Linha rotulo="Observações" valor={v.observacoes} />
      </BlocoRevisao>
      <BlocoRevisao titulo="Termos" aoEditar={() => aoEditar("termos")}>
        <Linha rotulo="Documentos aceitos" valor={`${v.aceites?.length ?? 0}`} />
        {!menor && <Linha rotulo="Uso de imagem" valor={v.uso_imagem ? "Autorizado" : "Não autorizado"} />}
        {menor && <Linha rotulo="Autorização" valor="Será confirmada pelo responsável" />}
      </BlocoRevisao>
    </div>
  );
}
