"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, Link2, Loader2, Plus, Search, Trash2, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Campo, ariaCampo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { GrupoOpcoes } from "@/components/ui/opcoes";
import { cn } from "@/lib/utils";
import { mascararCpf } from "@/lib/validacao/cpf";
import { mascararTelefone } from "@/lib/validacao/telefone";
import { buscarCep, mascararCep } from "@/lib/validacao/cep";
import { calcularIdade, formatarDataBr, hojeISO } from "@/lib/validacao/idade";
import { useDebounce } from "@/lib/hooks/use-url-params";
import { ESTADOS, SEXOS } from "@/modules/alunos/constantes";
import { SeletorFaixa, SeletorGraus } from "@/modules/alunos/componentes/campos-cadastro";
import { DIAS_SEMANA, PUBLICOS, TIPOS_VINCULO } from "../constantes";
import { VALORES_INICIAIS_PROFESSOR, criarSchemaProfessor, type ProfessorEntrada, type ProfessorValores } from "../schema";
import { prepararArquivoEnvio } from "@/lib/arquivos/preparar-envio";
import {
  buscarAlunosParaVincular,
  carregarModalProfessor,
  dadosAlunoParaProfessor,
  definirFotoProfessor,
  salvarProfessor,
  type AlunoParaVincular,
  type EdicaoProfessor,
  type ReferenciasProfessor,
} from "../acoes";

type Form = UseFormReturn<ProfessorEntrada, unknown, ProfessorValores>;

type Estado =
  | { fase: "carregando" }
  | { fase: "erro"; erro: string }
  | { fase: "pronto"; referencias: ReferenciasProfessor; edicao: EdicaoProfessor | null };

function erroDe(form: Form, caminho: string): string | undefined {
  let atual: unknown = form.formState.errors;
  for (const p of caminho.split(".")) {
    if (!atual || typeof atual !== "object") return undefined;
    atual = (atual as Record<string, unknown>)[p];
  }
  return (atual as { message?: string } | undefined)?.message;
}

/** Cadastro e edição de professor (sempre em modal). */
export function ModalProfessor({
  aberto,
  aoFechar,
  professorId,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  professorId: string | null;
  aoSalvar?: (id: string) => void;
}) {
  const [estado, setEstado] = React.useState<Estado>({ fase: "carregando" });
  const chave = aberto ? (professorId ?? "novo") : null;
  const [chaveAnterior, setChaveAnterior] = React.useState(chave);
  if (chave !== chaveAnterior) {
    setChaveAnterior(chave);
    if (chave) setEstado({ fase: "carregando" });
  }

  React.useEffect(() => {
    if (!aberto) return;
    let cancelado = false;
    carregarModalProfessor(professorId).then((r) => {
      if (cancelado) return;
      setEstado(r.ok ? { fase: "pronto", referencias: r.referencias, edicao: r.edicao } : { fase: "erro", erro: r.erro });
    });
    return () => {
      cancelado = true;
    };
  }, [aberto, professorId]);

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent tamanho="lg" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>
            {professorId ? "Editar professor" : "Novo professor"}
            {estado.fase === "pronto" && estado.edicao && (
              <span className="ml-2 font-mono text-sm font-normal text-muted-foreground">{estado.edicao.codigo}</span>
            )}
          </DialogTitle>
          <DialogDescription>
            {professorId ? "Atualize os dados do professor." : "Cadastre um integrante da equipe técnica. O código é gerado automaticamente."}
          </DialogDescription>
        </DialogHeader>
        {estado.fase === "carregando" && (
          <DialogBody className="flex flex-col gap-4" aria-busy="true">
            <Skeleton className="h-9 w-full" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          </DialogBody>
        )}
        {estado.fase === "erro" && (
          <DialogBody>
            <Alert variant="perigo">
              <AlertDescription className="mt-0 text-foreground">{estado.erro}</AlertDescription>
            </Alert>
          </DialogBody>
        )}
        {estado.fase === "pronto" && (
          <FormularioProfessor
            professorId={professorId}
            referencias={estado.referencias}
            edicao={estado.edicao}
            aoSalvar={(id) => {
              aoFechar();
              aoSalvar?.(id);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

const ABAS = [
  { id: "pessoais", rotulo: "Pessoais", campos: ["nome", "apelido", "data_nascimento", "sexo", "cpf", "whatsapp", "email", "aluno_id"] },
  { id: "endereco", rotulo: "Endereço", campos: ["endereco", "emergencia"] },
  { id: "tecnico", rotulo: "Perfil técnico", campos: ["tecnico"] },
  { id: "vinculo", rotulo: "Vínculo", campos: ["vinculo"] },
  { id: "disponibilidade", rotulo: "Disponibilidade", campos: ["disponibilidade"] },
] as const;

function FormularioProfessor({
  professorId,
  referencias,
  edicao,
  aoSalvar,
}: {
  professorId: string | null;
  referencias: ReferenciasProfessor;
  edicao: EdicaoProfessor | null;
  aoSalvar: (id: string) => void;
}) {
  const router = useRouter();
  const schema = React.useMemo(() => criarSchemaProfessor({ faixas: referencias.faixas, hoje: hojeISO() }), [referencias]);
  const form = useForm<ProfessorEntrada, unknown, ProfessorValores>({
    resolver: zodResolver(schema),
    defaultValues: edicao?.valores ?? VALORES_INICIAIS_PROFESSOR,
    mode: "onTouched",
  });
  const [aba, setAba] = React.useState<string>("pessoais");
  const [pendente, iniciar] = React.useTransition();
  const [erroGeral, setErroGeral] = React.useState<string | null>(null);
  const [foto, setFoto] = React.useState<File | null>(null);
  const [aluno, setAluno] = React.useState(edicao?.aluno ?? null);

  async function enviar(valores: ProfessorValores) {
    setErroGeral(null);
    iniciar(async () => {
      const r = await salvarProfessor(professorId, valores);
      if (!r.ok) {
        setErroGeral(r.erro);
        toast.error(r.erro);
        return;
      }
      if (foto) {
        const preparado = await prepararArquivoEnvio(foto, 3 * 1024 * 1024);
        const fd = new FormData();
        if (preparado.ok) fd.set("arquivo", preparado.arquivo);
        const f = preparado.ok ? await definirFotoProfessor(r.dados.id, fd) : preparado;
        if (!f.ok) toast.error(`Cadastro salvo, mas a foto não foi enviada: ${f.erro}`);
      }
      toast.success(professorId ? "Cadastro atualizado." : "Professor cadastrado.");
      router.refresh();
      aoSalvar(r.dados.id);
    });
  }

  function aoInvalido(erros: Record<string, unknown>) {
    const primeiro = Object.keys(erros)[0];
    const alvo = ABAS.find((a) => (a.campos as readonly string[]).includes(primeiro));
    if (alvo) setAba(alvo.id);
    toast.error("Confira os campos destacados.");
  }

  return (
    <form onSubmit={form.handleSubmit(enviar, aoInvalido)} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="pt-2">
        <Tabs value={aba} onValueChange={setAba}>
          <TabsList className="sticky top-0 z-10 bg-card">
            {ABAS.map((a) => {
              const comErro = (a.campos as readonly string[]).some((c) => c in form.formState.errors);
              return (
                <TabsTrigger key={a.id} value={a.id}>
                  {a.rotulo}
                  {comErro && <span className="size-1.5 rounded-full bg-destructive" aria-label="com erro" />}
                </TabsTrigger>
              );
            })}
          </TabsList>
          <TabsContent value="pessoais" forceMount className="data-[state=inactive]:hidden">
            <div className="flex flex-col gap-6">
              {referencias.podeVincularAluno && (
                <VinculoAluno form={form} aluno={aluno} aoMudar={setAluno} temConta={Boolean(edicao?.temConta)} />
              )}
              <SecaoPessoais form={form} foto={foto} aoFoto={setFoto} />
            </div>
          </TabsContent>
          <TabsContent value="endereco" forceMount className="data-[state=inactive]:hidden">
            <SecaoEnderecoEmergencia form={form} />
          </TabsContent>
          <TabsContent value="tecnico" forceMount className="data-[state=inactive]:hidden">
            <SecaoTecnica form={form} referencias={referencias} />
          </TabsContent>
          <TabsContent value="vinculo" forceMount className="data-[state=inactive]:hidden">
            <SecaoVinculo form={form} referencias={referencias} novo={!professorId} />
          </TabsContent>
          <TabsContent value="disponibilidade" forceMount className="data-[state=inactive]:hidden">
            <SecaoDisponibilidade form={form} />
          </TabsContent>
        </Tabs>

        {erroGeral && (
          <Alert variant="perigo" className="mt-6">
            <div>
              <AlertTitle>Não foi possível salvar</AlertTitle>
              <AlertDescription>{erroGeral}</AlertDescription>
            </div>
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="submit" carregando={pendente}>
          {professorId ? "Salvar alterações" : "Cadastrar professor"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Professor que também é aluno: vínculo explícito e preenchimento confirmado
// ---------------------------------------------------------------------------

function VinculoAluno({
  form,
  aluno,
  aoMudar,
  temConta,
}: {
  form: Form;
  aluno: { id: string; nome: string; matricula: string | null } | null;
  aoMudar: (a: { id: string; nome: string; matricula: string | null } | null) => void;
  temConta: boolean;
}) {
  const [busca, setBusca] = React.useState("");
  const termo = useDebounce(busca, 350);
  const [resultados, setResultados] = React.useState<AlunoParaVincular[]>([]);
  const [buscando, setBuscando] = React.useState(false);
  const [escolhido, setEscolhido] = React.useState<AlunoParaVincular | null>(null);
  const [aplicando, iniciar] = React.useTransition();
  const [aberto, setAberto] = React.useState(false);

  React.useEffect(() => {
    if (termo.trim().length < 3) return;
    let cancelado = false;
    buscarAlunosParaVincular(termo).then((r) => {
      if (cancelado) return;
      setBuscando(false);
      setResultados(r.ok ? r.dados : []);
    });
    return () => {
      cancelado = true;
    };
  }, [termo]);

  function confirmar(preencher: boolean) {
    if (!escolhido) return;
    iniciar(async () => {
      if (preencher) {
        const r = await dadosAlunoParaProfessor(escolhido.id);
        if (!r.ok) {
          toast.error(r.erro);
          return;
        }
        const atual = form.getValues();
        form.reset(
          {
            ...atual,
            ...r.dados,
            endereco: { ...atual.endereco, ...r.dados.endereco },
            tecnico: r.dados.tecnico ? { ...atual.tecnico, faixa_id: r.dados.tecnico.faixa_id, graus: r.dados.tecnico.graus } : atual.tecnico,
          },
          { keepDefaultValues: true },
        );
        toast.success("Dados do aluno copiados. Revise antes de salvar.");
      } else {
        form.setValue("aluno_id", escolhido.id, { shouldDirty: true });
      }
      aoMudar({ id: escolhido.id, nome: escolhido.nome, matricula: escolhido.matricula });
      setEscolhido(null);
      setBusca("");
      setResultados([]);
      setAberto(false);
    });
  }

  if (aluno) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-primary/40 bg-accent/40 p-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/40 text-primary" aria-hidden>
          <Link2 className="size-4" />
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">Também é aluno</p>
          <p className="truncate text-muted-foreground">
            {aluno.nome}
            {aluno.matricula ? ` · ${aluno.matricula}` : ""}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            form.setValue("aluno_id", "", { shouldDirty: true });
            aoMudar(null);
          }}
        >
          <X /> Desvincular
        </Button>
      </div>
    );
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="flex items-center gap-3 rounded-2xl border border-dashed p-3 text-left text-sm transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/40 text-primary" aria-hidden>
          <UserRound className="size-4" />
        </span>
        <span>
          <span className="block font-medium">Esta pessoa já é aluno do CJJ?</span>
          <span className="block text-muted-foreground">
            Vincule ao cadastro de aluno para aproveitar os dados{temConta ? "" : " e usar a mesma conta de acesso"}.
          </span>
        </span>
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Vincular a um aluno</p>
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => setAberto(false)} aria-label="Fechar busca de aluno">
          <X />
        </Button>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setBuscando(e.target.value.trim().length >= 3);
            if (e.target.value.trim().length < 3) setResultados([]);
          }}
          placeholder="Nome ou matrícula do aluno"
          aria-label="Buscar aluno para vincular"
          className="pl-9"
        />
        {buscando && <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Buscando" />}
      </div>
      {resultados.length > 0 && !escolhido && (
        <ul className="flex flex-col gap-1" aria-label="Alunos encontrados">
          {resultados.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setEscolhido(r)}
                className="flex w-full items-center justify-between gap-3 rounded-full px-4 py-2 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
              >
                <span className="truncate">{r.nome}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {r.matricula ?? "sem matrícula"} · nasc. {formatarDataBr(r.data_nascimento)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {termo.trim().length >= 3 && !buscando && resultados.length === 0 && (
        <p className="text-xs text-muted-foreground">Nenhum aluno encontrado.</p>
      )}
      {escolhido && (
        <Alert variant="alerta">
          <AlertTitle>Confirme que é a mesma pessoa</AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <p>
              {escolhido.nome}, nascido(a) em {formatarDataBr(escolhido.data_nascimento)}
              {escolhido.matricula ? `, matrícula ${escolhido.matricula}` : ""}. O vínculo nunca é feito automaticamente.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => confirmar(true)} carregando={aplicando}>
                Vincular e preencher com os dados do aluno
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => confirmar(false)} disabled={aplicando}>
                Somente vincular
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEscolhido(null)} disabled={aplicando}>
                Cancelar
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Seções
// ---------------------------------------------------------------------------

function SecaoPessoais({ form, foto, aoFoto }: { form: Form; foto: File | null; aoFoto: (f: File | null) => void }) {
  const nasc = useWatch({ control: form.control, name: "data_nascimento" });
  const idade = nasc ? calcularIdade(nasc) : null;
  const previa = React.useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  React.useEffect(() => () => (previa ? URL.revokeObjectURL(previa) : undefined), [previa]);
  const e = (c: string) => erroDe(form, c);

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      <div className="flex items-center gap-4 sm:col-span-2">
        <span className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary ring-1 ring-border">
          {previa ? (
            // eslint-disable-next-line @next/next/no-img-element -- prévia local do arquivo escolhido
            <img src={previa} alt="Prévia da foto" className="size-full object-cover" />
          ) : (
            <UserRound className="size-6 text-muted-foreground" aria-hidden />
          )}
        </span>
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <label className="cursor-pointer">
                <ImagePlus /> {foto ? "Trocar foto" : "Escolher foto"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  // Fotos acima de 3 MB são reduzidas no envio (prepararArquivoEnvio).
                  onChange={(ev) => aoFoto(ev.target.files?.[0] ?? null)}
                />
              </label>
            </Button>
            {foto && (
              <Button type="button" variant="ghost" size="sm" onClick={() => aoFoto(null)}>
                Remover
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">JPG, PNG ou WebP, até 3 MB. Opcional.</p>
        </div>
      </div>

      <Campo id="pf-nome" rotulo="Nome completo" obrigatorio erro={e("nome")} className="sm:col-span-2">
        <Input {...ariaCampo("pf-nome", e("nome"))} autoComplete="name" autoCapitalize="words" {...form.register("nome")} />
      </Campo>
      <Campo id="pf-apelido" rotulo="Apelido" erro={e("apelido")} ajuda="Como é chamado no tatame.">
        <Input {...ariaCampo("pf-apelido", e("apelido"), true)} {...form.register("apelido")} />
      </Campo>
      <Campo
        id="pf-nascimento"
        rotulo="Data de nascimento"
        obrigatorio
        erro={e("data_nascimento")}
        ajuda={idade !== null ? `${idade} ano${idade === 1 ? "" : "s"}` : undefined}
      >
        <Input {...ariaCampo("pf-nascimento", e("data_nascimento"), idade !== null)} type="date" max={hojeISO()} {...form.register("data_nascimento")} />
      </Campo>
      <Campo id="pf-sexo" rotulo="Sexo" erro={e("sexo")}>
        <NativeSelect {...ariaCampo("pf-sexo", e("sexo"))} {...form.register("sexo")}>
          <option value="">Selecione</option>
          {SEXOS.map((s) => (
            <option key={s.valor} value={s.valor}>
              {s.rotulo}
            </option>
          ))}
        </NativeSelect>
      </Campo>
      <Campo id="pf-cpf" rotulo="CPF" erro={e("cpf")}>
        <Controller
          control={form.control}
          name="cpf"
          render={({ field }) => (
            <Input
              {...ariaCampo("pf-cpf", e("cpf"))}
              inputMode="numeric"
              placeholder="000.000.000-00"
              value={field.value}
              onBlur={field.onBlur}
              onChange={(ev) => field.onChange(mascararCpf(ev.target.value))}
            />
          )}
        />
      </Campo>
      <Campo id="pf-whatsapp" rotulo="WhatsApp" obrigatorio erro={e("whatsapp")}>
        <Controller
          control={form.control}
          name="whatsapp"
          render={({ field }) => (
            <Input
              {...ariaCampo("pf-whatsapp", e("whatsapp"))}
              type="tel"
              inputMode="tel"
              placeholder="(00) 00000-0000"
              value={field.value}
              onBlur={field.onBlur}
              onChange={(ev) => field.onChange(mascararTelefone(ev.target.value))}
            />
          )}
        />
      </Campo>
      <Campo id="pf-email" rotulo="E-mail" erro={e("email")} ajuda="Necessário para convidar o professor ao sistema.">
        <Input
          {...ariaCampo("pf-email", e("email"), true)}
          type="email"
          inputMode="email"
          autoCapitalize="none"
          {...form.register("email")}
        />
      </Campo>
    </div>
  );
}

function SecaoEnderecoEmergencia({ form }: { form: Form }) {
  const [buscando, setBuscando] = React.useState(false);
  const [aviso, setAviso] = React.useState<string | null>(null);
  const controle = React.useRef<AbortController | null>(null);
  const e = (c: string) => erroDe(form, c);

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
    document.getElementById("pf-end-numero")?.focus();
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-6">
        <Campo id="pf-end-cep" rotulo="CEP" erro={e("endereco.cep")} ajuda={aviso ?? "O endereço é preenchido automaticamente."} className="sm:col-span-2">
          <div className="relative">
            <Controller
              control={form.control}
              name="endereco.cep"
              render={({ field }) => (
                <Input
                  {...ariaCampo("pf-end-cep", e("endereco.cep"), true)}
                  inputMode="numeric"
                  placeholder="00000-000"
                  value={field.value}
                  onBlur={field.onBlur}
                  onChange={(ev) => {
                    const v = mascararCep(ev.target.value);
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
        <Campo id="pf-end-logradouro" rotulo="Logradouro" erro={e("endereco.logradouro")} className="sm:col-span-4">
          <Input {...ariaCampo("pf-end-logradouro")} {...form.register("endereco.logradouro")} />
        </Campo>
        <Campo id="pf-end-numero" rotulo="Número" erro={e("endereco.numero")} className="sm:col-span-2">
          <Input {...ariaCampo("pf-end-numero")} {...form.register("endereco.numero")} />
        </Campo>
        <Campo id="pf-end-complemento" rotulo="Complemento" erro={e("endereco.complemento")} className="sm:col-span-4">
          <Input {...ariaCampo("pf-end-complemento")} {...form.register("endereco.complemento")} />
        </Campo>
        <Campo id="pf-end-bairro" rotulo="Bairro" erro={e("endereco.bairro")} className="sm:col-span-2">
          <Input {...ariaCampo("pf-end-bairro")} {...form.register("endereco.bairro")} />
        </Campo>
        <Campo id="pf-end-cidade" rotulo="Cidade" erro={e("endereco.cidade")} className="sm:col-span-3">
          <Input {...ariaCampo("pf-end-cidade")} {...form.register("endereco.cidade")} />
        </Campo>
        <Campo id="pf-end-estado" rotulo="Estado" erro={e("endereco.estado")} className="sm:col-span-1">
          <NativeSelect {...ariaCampo("pf-end-estado")} {...form.register("endereco.estado")}>
            <option value="">UF</option>
            {ESTADOS.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </NativeSelect>
        </Campo>
      </div>

      <fieldset className="grid grid-cols-1 gap-5 border-t pt-6 sm:grid-cols-3">
        <legend className="rotulo-secao mb-4 text-[0.7rem] text-muted-foreground">Contato de emergência</legend>
        <Campo id="pf-em-nome" rotulo="Nome" erro={e("emergencia.nome")}>
          <Input {...ariaCampo("pf-em-nome", e("emergencia.nome"))} {...form.register("emergencia.nome")} />
        </Campo>
        <Campo id="pf-em-telefone" rotulo="Telefone" erro={e("emergencia.telefone")}>
          <Controller
            control={form.control}
            name="emergencia.telefone"
            render={({ field }) => (
              <Input
                {...ariaCampo("pf-em-telefone", e("emergencia.telefone"))}
                type="tel"
                inputMode="tel"
                placeholder="(00) 00000-0000"
                value={field.value}
                onBlur={field.onBlur}
                onChange={(ev) => field.onChange(mascararTelefone(ev.target.value))}
              />
            )}
          />
        </Campo>
        <Campo id="pf-em-relacao" rotulo="Relação" erro={e("emergencia.relacao")}>
          <Input {...ariaCampo("pf-em-relacao")} placeholder="Ex.: cônjuge, mãe" {...form.register("emergencia.relacao")} />
        </Campo>
      </fieldset>
    </div>
  );
}

function SecaoTecnica({ form, referencias }: { form: Form; referencias: ReferenciasProfessor }) {
  const faixaId = useWatch({ control: form.control, name: "tecnico.faixa_id" }) ?? "";
  const nasc = useWatch({ control: form.control, name: "data_nascimento" });
  const faixa = referencias.faixas.find((f) => f.id === faixaId);
  const e = (c: string) => erroDe(form, c);
  const anoAtual = new Date().getFullYear();

  return (
    <div className="flex flex-col gap-6">
      <Campo id="pf-faixa" rotulo="Faixa" erro={e("tecnico.faixa_id")}>
        <Controller
          control={form.control}
          name="tecnico.faixa_id"
          render={({ field }) => (
            <SeletorFaixa
              id="pf-faixa"
              faixas={referencias.faixas}
              valor={field.value ?? ""}
              idade={nasc ? calcularIdade(nasc) : null}
              aoMudar={(id) => {
                field.onChange(id);
                const f = referencias.faixas.find((x) => x.id === id);
                if (f && Number(form.getValues("tecnico.graus") ?? 0) > f.max_graus) form.setValue("tecnico.graus", f.max_graus);
              }}
            />
          )}
        />
      </Campo>
      {faixa && (
        <div className="flex flex-wrap items-end gap-4">
          <Campo id="pf-graus" rotulo="Graus" erro={e("tecnico.graus")}>
            <Controller
              control={form.control}
              name="tecnico.graus"
              render={({ field }) => (
                <SeletorGraus id="pf-graus" max={faixa.max_graus} valor={Number(field.value ?? 0)} aoMudar={field.onChange} />
              )}
            />
          </Campo>
          <Button type="button" variant="ghost" size="sm" onClick={() => form.setValue("tecnico.faixa_id", "", { shouldDirty: true })}>
            Limpar faixa
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Campo id="pf-ultima" rotulo="Última graduação" erro={e("tecnico.data_ultima_graduacao")}>
          <Input {...ariaCampo("pf-ultima", e("tecnico.data_ultima_graduacao"))} type="date" max={hojeISO()} {...form.register("tecnico.data_ultima_graduacao")} />
        </Campo>
        <Campo id="pf-ano-jj" rotulo="Início no Jiu-Jitsu (ano)" erro={e("tecnico.ano_inicio_jiu_jitsu")}>
          <Input {...ariaCampo("pf-ano-jj", e("tecnico.ano_inicio_jiu_jitsu"))} inputMode="numeric" maxLength={4} placeholder={String(anoAtual - 10)} {...form.register("tecnico.ano_inicio_jiu_jitsu")} />
        </Campo>
        <Campo id="pf-ano-prof" rotulo="Início como professor (ano)" erro={e("tecnico.ano_inicio_professor")}>
          <Input {...ariaCampo("pf-ano-prof", e("tecnico.ano_inicio_professor"))} inputMode="numeric" maxLength={4} {...form.register("tecnico.ano_inicio_professor")} />
        </Campo>
        <Campo id="pf-mestre" rotulo="Mestre responsável pela graduação" erro={e("tecnico.mestre_graduacao")} className="sm:col-span-2">
          <Input {...ariaCampo("pf-mestre")} {...form.register("tecnico.mestre_graduacao")} />
        </Campo>
        <Campo id="pf-equipe" rotulo="Equipe de origem" erro={e("tecnico.equipe_origem")}>
          <Input {...ariaCampo("pf-equipe")} {...form.register("tecnico.equipe_origem")} />
        </Campo>
        <Campo id="pf-federacao" rotulo="Federação" erro={e("tecnico.federacao")} className="sm:col-span-2">
          <Input {...ariaCampo("pf-federacao")} {...form.register("tecnico.federacao")} />
        </Campo>
        <Campo id="pf-registro" rotulo="Registro na federação" erro={e("tecnico.registro_federacao")}>
          <Input {...ariaCampo("pf-registro")} {...form.register("tecnico.registro_federacao")} />
        </Campo>
      </div>
      <Campo id="pf-certificacoes" rotulo="Certificações" erro={e("tecnico.certificacoes")}>
        <Textarea {...ariaCampo("pf-certificacoes")} rows={2} maxLength={2000} {...form.register("tecnico.certificacoes")} />
      </Campo>
      <Campo id="pf-especialidades" rotulo="Especialidades" erro={e("tecnico.especialidades")} ajuda="Ex.: guarda, passagem, defesa pessoal, turmas infantis.">
        <Textarea {...ariaCampo("pf-especialidades", undefined, true)} rows={2} maxLength={1000} {...form.register("tecnico.especialidades")} />
      </Campo>
      <Campo id="pf-historico" rotulo="Histórico esportivo" erro={e("tecnico.historico_esportivo")} ajuda="Certificados e comprovantes são anexados na aba Documentos do perfil.">
        <Textarea {...ariaCampo("pf-historico", undefined, true)} rows={3} maxLength={4000} {...form.register("tecnico.historico_esportivo")} />
      </Campo>
    </div>
  );
}

function SecaoVinculo({ form, referencias, novo }: { form: Form; referencias: ReferenciasProfessor; novo: boolean }) {
  const e = (c: string) => erroDe(form, c);
  return (
    <div className="flex flex-col gap-6">
      <Campo id="pf-funcao" rotulo="Função técnica" obrigatorio erro={e("vinculo.funcao_tecnica")} ajuda="A função não dá acesso administrativo ao sistema.">
        <Controller
          control={form.control}
          name="vinculo.funcao_tecnica"
          render={({ field }) => (
            <GrupoOpcoes
              id="pf-funcao"
              rotuloAcessivel="Função técnica"
              valor={field.value ?? ""}
              aoMudar={field.onChange}
              invalido={Boolean(e("vinculo.funcao_tecnica"))}
              className="grid-cols-2 sm:grid-cols-3"
              opcoes={referencias.funcoes.map((f) => ({ valor: f.codigo, rotulo: f.nome }))}
            />
          )}
        />
      </Campo>
      <Campo id="pf-tipo" rotulo="Tipo de vínculo" obrigatorio erro={e("vinculo.tipo_vinculo")}>
        <Controller
          control={form.control}
          name="vinculo.tipo_vinculo"
          render={({ field }) => (
            <GrupoOpcoes
              id="pf-tipo"
              rotuloAcessivel="Tipo de vínculo"
              valor={field.value ?? ""}
              aoMudar={field.onChange}
              invalido={Boolean(e("vinculo.tipo_vinculo"))}
              opcoes={TIPOS_VINCULO.map((t) => ({ valor: t.valor, rotulo: t.rotulo }))}
            />
          )}
        />
      </Campo>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Campo id="pf-entrada" rotulo="Data de entrada na equipe" erro={e("vinculo.data_entrada")}>
          <Input {...ariaCampo("pf-entrada", e("vinculo.data_entrada"))} type="date" {...form.register("vinculo.data_entrada")} />
        </Campo>
        <Campo id="pf-publico" rotulo="Público atendido" obrigatorio erro={e("vinculo.publico")}>
          <Controller
            control={form.control}
            name="vinculo.publico"
            render={({ field }) => (
              <GrupoOpcoes
                id="pf-publico"
                rotuloAcessivel="Público atendido"
                valor={field.value ?? ""}
                aoMudar={field.onChange}
                opcoes={PUBLICOS.map((p) => ({ valor: p.valor, rotulo: p.rotulo }))}
              />
            )}
          />
        </Campo>
      </div>
      <Campo id="pf-modalidades" rotulo="Modalidades" erro={e("vinculo.modalidades")}>
        <Controller
          control={form.control}
          name="vinculo.modalidades"
          render={({ field }) => {
            const lista = field.value ?? [];
            return (
              <div id="pf-modalidades" role="group" aria-label="Modalidades" className="flex flex-col gap-2">
                {referencias.modalidades.map((m) => (
                  <label key={m.codigo} className="flex items-center gap-3 text-sm">
                    <Checkbox
                      checked={lista.includes(m.codigo)}
                      onCheckedChange={(v) => field.onChange(v === true ? [...lista, m.codigo] : lista.filter((c) => c !== m.codigo))}
                    />
                    {m.nome}
                  </label>
                ))}
              </div>
            );
          }}
        />
      </Campo>
      {novo && (
        <Campo id="pf-situacao" rotulo="Situação" obrigatorio>
          <Controller
            control={form.control}
            name="vinculo.situacao"
            render={({ field }) => (
              <GrupoOpcoes
                id="pf-situacao"
                rotuloAcessivel="Situação"
                valor={field.value ?? "ativo"}
                aoMudar={field.onChange}
                opcoes={[
                  { valor: "ativo", rotulo: "Ativo" },
                  { valor: "inativo", rotulo: "Inativo" },
                ]}
              />
            )}
          />
        </Campo>
      )}
      <Campo id="pf-obs" rotulo="Observações internas" erro={e("vinculo.observacoes_internas")} ajuda="Visível apenas para a equipe autorizada. Sem dados de remuneração.">
        <Textarea {...ariaCampo("pf-obs", undefined, true)} rows={3} maxLength={2000} {...form.register("vinculo.observacoes_internas")} />
      </Campo>
    </div>
  );
}

function SecaoDisponibilidade({ form }: { form: Form }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "disponibilidade" });
  const itens = useWatch({ control: form.control, name: "disponibilidade" }) ?? [];
  const erros = form.formState.errors.disponibilidade as unknown as ({ inicio?: { message?: string }; fim?: { message?: string } } | undefined)[] | undefined;

  function adicionar(dia: number) {
    const doDia = itens.filter((i) => Number(i.dia) === dia).sort((a, b) => a.fim.localeCompare(b.fim));
    const ultimo = doDia[doDia.length - 1];
    const inicio = ultimo && ultimo.fim < "22:00" ? ultimo.fim : "18:00";
    const [h, m] = inicio.split(":").map(Number);
    const fim = `${String(Math.min(h + 1, 23)).padStart(2, "0")}:${String(h + 1 > 23 ? 59 : m).padStart(2, "0")}`;
    append({ dia, inicio, fim });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Horários em que o professor pode dar aula. Serão usados no futuro módulo de turmas; nenhuma turma é criada agora.
      </p>
      <ul className="flex flex-col gap-2">
        {DIAS_SEMANA.map((d) => {
          const doDia = fields.map((f, i) => ({ f, i })).filter(({ i }) => Number(itens[i]?.dia) === d.valor);
          return (
            <li key={d.valor} className="flex flex-col gap-2 rounded-2xl border p-3 sm:flex-row sm:items-start">
              <span className="w-32 shrink-0 pt-2 text-sm font-medium">{d.rotulo}</span>
              <div className="flex flex-1 flex-col gap-2">
                {doDia.length === 0 && <span className="pt-2 text-sm text-muted-foreground">Sem horário</span>}
                {doDia.map(({ f, i }) => {
                  const erro = erros?.[i]?.fim?.message ?? erros?.[i]?.inicio?.message;
                  return (
                    <div key={f.id} className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Input
                          type="time"
                          aria-label={`${d.rotulo}: início`}
                          aria-invalid={erro ? true : undefined}
                          className="w-32"
                          {...form.register(`disponibilidade.${i}.inicio`)}
                        />
                        <span className="text-sm text-muted-foreground">às</span>
                        <Input
                          type="time"
                          aria-label={`${d.rotulo}: fim`}
                          aria-invalid={erro ? true : undefined}
                          className="w-32"
                          {...form.register(`disponibilidade.${i}.fim`)}
                        />
                        <Button type="button" variant="ghost" size="icon-sm" onClick={() => remove(i)} aria-label={`Remover horário de ${d.rotulo}`}>
                          <Trash2 />
                        </Button>
                      </div>
                      {erro && (
                        <p role="alert" className="text-xs font-medium text-destructive">
                          {erro}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              <Button type="button" variant="outline" size="sm" className={cn("self-start")} onClick={() => adicionar(d.valor)}>
                <Plus /> Horário
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
