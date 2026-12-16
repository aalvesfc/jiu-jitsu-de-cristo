"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Campo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GrupoOpcoes } from "@/components/ui/opcoes";
import {
  SecaoComplementar,
  SecaoDadosPessoais,
  SecaoEndereco,
  SecaoPerfilEsportivo,
  SecaoResponsavel,
  SecaoSaude,
  SeletorFaixa,
  SeletorGraus,
  useIdade,
} from "./campos-cadastro";
import { VALORES_INICIAIS, criarSchemaCadastro, type CadastroEntrada, type CadastroValores } from "../schema-cadastro";
import { carregarModalAluno, type DadosEdicao, type ReferenciasAdmin } from "../carregar-edicao";
import { salvarAluno } from "../acoes";

type Estado =
  | { fase: "carregando" }
  | { fase: "erro"; erro: string }
  | { fase: "pronto"; referencias: ReferenciasAdmin; edicao: DadosEdicao | null };

/** Modal de cadastro manual e edição (todas as criações/edições são em modal). */
export function ModalAluno({
  aberto,
  aoFechar,
  alunoId,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  alunoId: string | null;
  aoSalvar?: (id: string) => void;
}) {
  const [estado, setEstado] = React.useState<Estado>({ fase: "carregando" });

  // Ao abrir (ou trocar de aluno), volta para "carregando" durante o render.
  const chave = aberto ? (alunoId ?? "novo") : null;
  const [chaveAnterior, setChaveAnterior] = React.useState(chave);
  if (chave !== chaveAnterior) {
    setChaveAnterior(chave);
    if (chave) setEstado({ fase: "carregando" });
  }

  React.useEffect(() => {
    if (!aberto) return;
    let cancelado = false;
    carregarModalAluno(alunoId).then((r) => {
      if (cancelado) return;
      setEstado(r.ok ? { fase: "pronto", referencias: r.referencias, edicao: r.edicao } : { fase: "erro", erro: r.erro });
    });
    return () => {
      cancelado = true;
    };
  }, [aberto, alunoId]);

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent tamanho="lg" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{alunoId ? "Editar cadastro" : "Novo aluno"}</DialogTitle>
          <DialogDescription>
            {alunoId ? "Atualize as informações do aluno." : "Cadastro manual pela equipe, com as mesmas informações do formulário público."}
          </DialogDescription>
        </DialogHeader>
        {estado.fase === "carregando" && (
          <DialogBody className="flex flex-col gap-4">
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
          <FormularioAluno
            alunoId={alunoId}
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
  { id: "pessoais", rotulo: "Pessoais", campos: ["nome", "data_nascimento", "sexo", "cpf", "whatsapp", "email"] },
  { id: "endereco", rotulo: "Endereço", campos: ["endereco"] },
  { id: "esportivo", rotulo: "Esportivo", campos: ["esportivo"] },
  { id: "saude", rotulo: "Saúde", campos: ["saude", "emergencia"] },
  { id: "responsavel", rotulo: "Responsável", campos: ["responsavel"] },
  { id: "complementar", rotulo: "Complementar", campos: ["origem_conhecimento", "origem_outro", "observacoes"] },
  { id: "equipe", rotulo: "Equipe", campos: [] },
] as const;

function FormularioAluno({
  alunoId,
  referencias,
  edicao,
  aoSalvar,
}: {
  alunoId: string | null;
  referencias: ReferenciasAdmin;
  edicao: DadosEdicao | null;
  aoSalvar: (id: string) => void;
}) {
  const router = useRouter();
  const schema = React.useMemo(
    () =>
      criarSchemaCadastro({
        faixas: referencias.faixas,
        documentos: referencias.documentos,
        modo: "admin",
        incluirSaude: referencias.podeSaude,
      }),
    [referencias],
  );
  const form = useForm<CadastroEntrada, unknown, CadastroValores>({
    resolver: zodResolver(schema),
    defaultValues: edicao?.valores ?? VALORES_INICIAIS,
    mode: "onTouched",
  });
  const idade = useIdade(form);
  const menor = idade !== null && idade < 18;
  const [aba, setAba] = React.useState<string>("pessoais");
  const [pendente, iniciar] = React.useTransition();

  // Extras da equipe
  const [situacaoInicial, setSituacaoInicial] = React.useState<"pendente" | "ativo">("pendente");
  const [observacao, setObservacao] = React.useState("");
  const [validarGraduacao, setValidarGraduacao] = React.useState(Boolean(edicao?.graduacaoValidada));
  const [faixaValidada, setFaixaValidada] = React.useState(edicao?.graduacaoValidada?.faixa_id ?? "");
  const [grausValidados, setGrausValidados] = React.useState(edicao?.graduacaoValidada?.graus ?? 0);
  const [aceitesPresenciais, setAceitesPresenciais] = React.useState<string[]>([]);
  const [usoImagem, setUsoImagem] = React.useState<"" | "sim" | "nao">("");
  const [assinante, setAssinante] = React.useState("");
  const [ignorarDuplicidade, setIgnorarDuplicidade] = React.useState(false);
  const [erroGeral, setErroGeral] = React.useState<string | null>(null);

  const declarada = useWatch({ control: form.control, name: "esportivo.faixa_id" });
  const docsAplicaveis = referencias.documentos.filter((d) => d.aplica_a === "todos" || menor);
  const obrigatorios = docsAplicaveis.filter((d) => d.obrigatorio);
  const faixaVal = referencias.faixas.find((f) => f.id === faixaValidada);

  const abas = ABAS.filter((a) => (a.id === "saude" ? referencias.podeSaude : true));

  async function enviar(valores: CadastroValores) {
    setErroGeral(null);
    const extras = {
      situacao_inicial: situacaoInicial,
      observacao_interna: observacao,
      graduacao_validada: validarGraduacao && faixaValidada ? { faixa_id: faixaValidada, graus: grausValidados } : null,
      aceites_presenciais: aceitesPresenciais.length
        ? {
            documentos: aceitesPresenciais,
            aceito_por_nome: assinante || (menor ? valores.responsavel.nome : valores.nome),
            aceito_por_tipo: menor ? "responsavel" : "aluno",
            uso_imagem: usoImagem === "" ? null : usoImagem === "sim",
          }
        : null,
      ignorar_duplicidade: ignorarDuplicidade,
    };
    iniciar(async () => {
      const r = await salvarAluno(alunoId, valores, extras);
      if (!r.ok) {
        setErroGeral(r.erro);
        toast.error(r.erro);
        return;
      }
      toast.success(alunoId ? "Cadastro atualizado." : "Aluno cadastrado.");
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
            {abas.map((a) => {
              const comErro = (a.campos as readonly string[]).some((c) => c in form.formState.errors);
              return (
                <TabsTrigger key={a.id} value={a.id} disabled={a.id === "responsavel" && !menor && !edicao?.responsavelId}>
                  {a.rotulo}
                  {comErro && <span className="size-1.5 rounded-full bg-destructive" aria-label="com erro" />}
                </TabsTrigger>
              );
            })}
          </TabsList>
          <TabsContent value="pessoais" forceMount className="data-[state=inactive]:hidden">
            <SecaoDadosPessoais form={form} prefixoId="adm" />
          </TabsContent>
          <TabsContent value="endereco" forceMount className="data-[state=inactive]:hidden">
            <SecaoEndereco form={form} prefixoId="adm" />
          </TabsContent>
          <TabsContent value="esportivo" forceMount className="data-[state=inactive]:hidden">
            <SecaoPerfilEsportivo form={form} faixas={referencias.faixas} objetivos={referencias.objetivos} prefixoId="adm" />
            {referencias.podeValidarGraduacao && (
              <div className="mt-8 flex flex-col gap-4 border-t pt-6">
                <label className="flex items-center gap-3 text-sm font-medium">
                  <Checkbox
                    checked={validarGraduacao}
                    onCheckedChange={(v) => {
                      setValidarGraduacao(v === true);
                      if (v === true && !faixaValidada) {
                        setFaixaValidada(declarada || "");
                        setGrausValidados(Number(form.getValues("esportivo.graus") ?? 0));
                      }
                    }}
                  />
                  Validar graduação (faixa conferida pela equipe técnica)
                </label>
                {validarGraduacao && (
                  <>
                    <SeletorFaixa id="adm-faixa-validada" faixas={referencias.faixas} valor={faixaValidada} aoMudar={setFaixaValidada} idade={idade} />
                    {faixaVal && (
                      <Campo id="adm-graus-validados" rotulo="Graus validados" obrigatorio>
                        <SeletorGraus id="adm-graus-validados" max={faixaVal.max_graus} valor={Math.min(grausValidados, faixaVal.max_graus)} aoMudar={setGrausValidados} />
                      </Campo>
                    )}
                  </>
                )}
              </div>
            )}
          </TabsContent>
          {referencias.podeSaude && (
            <TabsContent value="saude" forceMount className="data-[state=inactive]:hidden">
              <SecaoSaude form={form} prefixoId="adm" />
            </TabsContent>
          )}
          <TabsContent value="responsavel" forceMount className="data-[state=inactive]:hidden">
            <SecaoResponsavel form={form} prefixoId="adm" textoAutorizacao={false} />
          </TabsContent>
          <TabsContent value="complementar" forceMount className="data-[state=inactive]:hidden">
            <SecaoComplementar form={form} prefixoId="adm" />
          </TabsContent>
          <TabsContent value="equipe" forceMount className="data-[state=inactive]:hidden">
            <div className="flex flex-col gap-6">
              {!alunoId && referencias.podeAprovar && (
                <Campo id="adm-situacao" rotulo="Situação inicial" obrigatorio ajuda="Ativo exige os aceites obrigatórios registrados abaixo.">
                  <GrupoOpcoes
                    id="adm-situacao"
                    rotuloAcessivel="Situação inicial"
                    valor={situacaoInicial}
                    aoMudar={setSituacaoInicial}
                    opcoes={[
                      { valor: "pendente", rotulo: "Pendente" },
                      { valor: "ativo", rotulo: "Ativo" },
                    ]}
                  />
                </Campo>
              )}

              {referencias.podeAprovar && (
                <fieldset className="flex flex-col gap-3 rounded-lg border p-4">
                  <legend className="px-1 text-sm font-semibold">Autorizações registradas presencialmente</legend>
                  <p className="text-xs text-muted-foreground">
                    Marque somente os documentos assinados em papel ou confirmados presencialmente
                    {menor ? " pelo responsável legal" : " pelo aluno"}.
                  </p>
                  {obrigatorios.map((d) => (
                    <label key={d.codigo} className="flex items-center gap-3 text-sm">
                      <Checkbox
                        checked={aceitesPresenciais.includes(d.codigo)}
                        onCheckedChange={(v) =>
                          setAceitesPresenciais((a) => (v === true ? [...a, d.codigo] : a.filter((c) => c !== d.codigo)))
                        }
                      />
                      {d.nome}
                    </label>
                  ))}
                  {aceitesPresenciais.length > 0 && (
                    <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                      <Campo id="adm-assinante" rotulo={menor ? "Nome do responsável que assinou" : "Nome de quem assinou"}>
                        <Input id="adm-assinante" value={assinante} onChange={(e) => setAssinante(e.target.value)} placeholder="Padrão: nome do cadastro" />
                      </Campo>
                      <Campo id="adm-imagem" rotulo="Uso de imagem">
                        <GrupoOpcoes
                          id="adm-imagem"
                          rotuloAcessivel="Uso de imagem"
                          valor={usoImagem}
                          aoMudar={setUsoImagem}
                          opcoes={[
                            { valor: "sim", rotulo: "Autorizou" },
                            { valor: "nao", rotulo: "Recusou" },
                          ]}
                        />
                      </Campo>
                    </div>
                  )}
                </fieldset>
              )}

              {referencias.podeObservar && (
                <Campo id="adm-obs" rotulo="Observação interna" ajuda="Visível apenas para a equipe autorizada.">
                  <Textarea id="adm-obs" rows={3} maxLength={2000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
                </Campo>
              )}
            </div>
          </TabsContent>
        </Tabs>

        {erroGeral && (
          <Alert variant="perigo" className="mt-6">
            <div>
              <AlertTitle>Não foi possível salvar</AlertTitle>
              <AlertDescription>{erroGeral}</AlertDescription>
              {/duplicad/i.test(erroGeral) && (
                <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
                  <Checkbox checked={ignorarDuplicidade} onCheckedChange={(v) => setIgnorarDuplicidade(v === true)} />
                  Analisei e não se trata de duplicidade.
                </label>
              )}
            </div>
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="submit" carregando={pendente}>
          {alunoId ? "Salvar alterações" : "Cadastrar aluno"}
        </Button>
      </DialogFooter>
    </form>
  );
}
