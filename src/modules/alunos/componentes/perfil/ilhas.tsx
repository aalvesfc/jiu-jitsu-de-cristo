"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  FileUp,
  Link2,
  MessageCircle,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Campo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { GrupoOpcoes } from "@/components/ui/opcoes";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { mascararCpf } from "@/lib/validacao/cpf";
import { mascararTelefone } from "@/lib/validacao/telefone";
import { PARENTESCOS } from "../../constantes";
import {
  adicionarObservacao,
  anonimizarAluno,
  buscarResponsaveis,
  concluirCorrecao,
  definirFoto,
  descartarDuplicidade,
  desvincularResponsavel,
  enviarDocumento,
  gerarLinkResponsavel,
  registrarAceitesPresenciais,
  removerDocumento,
  revogarAceite,
  salvarResponsavel,
  urlDocumento,
  vincularResponsavelExistente,
} from "../../acoes";
import { AcoesAluno, DialogoMotivo, type AlunoResumoAcoes } from "../acoes-aluno";
import { ModalAluno } from "../modal-aluno";
import { prepararArquivoEnvio } from "@/lib/arquivos/preparar-envio";

function useAcao() {
  const router = useRouter();
  const [pendente, iniciar] = React.useTransition();
  const executar = React.useCallback(
    (fn: () => Promise<{ ok: boolean; erro?: string }>, sucesso?: string, depois?: () => void) =>
      iniciar(async () => {
        const r = await fn();
        if (!r.ok) {
          toast.error(r.erro ?? "Não foi possível concluir.");
          return;
        }
        if (sucesso) toast.success(sucesso);
        depois?.();
        router.refresh();
      }),
    [router],
  );
  return { pendente, executar };
}

// ---------------------------------------------------------------------------
// Cabeçalho: foto, editar, WhatsApp e menu de ações
// ---------------------------------------------------------------------------

export function FotoAluno({ alunoId, nome, url, podeEditar }: { alunoId: string; nome: string; url: string | null; podeEditar: boolean }) {
  const entrada = React.useRef<HTMLInputElement>(null);
  const { pendente, executar } = useAcao();
  function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    executar(async () => {
      const preparado = await prepararArquivoEnvio(arquivo, 3 * 1024 * 1024);
      if (!preparado.ok) return preparado;
      const fd = new FormData();
      fd.set("arquivo", preparado.arquivo);
      return definirFoto(alunoId, fd);
    }, "Foto atualizada.");
  }
  return (
    <div className="relative shrink-0">
      <Avatar nome={nome} src={url} className="size-20 text-xl sm:size-24 sm:text-2xl" />
      {podeEditar && (
        <>
          <button
            type="button"
            onClick={() => entrada.current?.click()}
            disabled={pendente}
            className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full border bg-card shadow-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
            aria-label="Alterar foto"
          >
            <Camera className="size-4" />
          </button>
          <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={escolher} tabIndex={-1} />
        </>
      )}
    </div>
  );
}

export function AcoesPerfil({
  aluno,
  permissoes,
  whatsapp,
}: {
  aluno: AlunoResumoAcoes;
  permissoes: string[];
  whatsapp: string | null;
}) {
  const router = useRouter();
  const [editando, setEditando] = React.useState(false);
  const podeEditar = permissoes.includes("alunos.editar") && aluno.situacao !== "arquivado";
  return (
    <div className="flex flex-wrap gap-2">
      {podeEditar && (
        <Button variant={aluno.situacao === "pendente" ? "outline" : "default"} onClick={() => setEditando(true)}>
          <Pencil /> Editar
        </Button>
      )}
      {whatsapp && (
        <Button asChild variant="outline">
          <a href={whatsapp} target="_blank" rel="noopener noreferrer">
            <MessageCircle /> WhatsApp
          </a>
        </Button>
      )}
      <AcoesAluno aluno={aluno} permissoes={permissoes} variante="botao" aoEditar={podeEditar ? () => setEditando(true) : undefined} />
      <ModalAluno aberto={editando} alunoId={aluno.id} aoFechar={() => setEditando(false)} aoSalvar={() => router.refresh()} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pendências da análise
// ---------------------------------------------------------------------------

export function BotaoDescartarDuplicidade({ alunoId }: { alunoId: string }) {
  const { pendente, executar } = useAcao();
  return (
    <Button size="sm" variant="outline" carregando={pendente} onClick={() => executar(() => descartarDuplicidade(alunoId), "Suspeita descartada.")}>
      <Check /> Não é duplicado
    </Button>
  );
}

export function BotaoConcluirCorrecao({ alunoId }: { alunoId: string }) {
  const { pendente, executar } = useAcao();
  return (
    <Button size="sm" variant="outline" carregando={pendente} onClick={() => executar(() => concluirCorrecao(alunoId), "Correção concluída.")}>
      <Check /> Marcar como corrigido
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Observações internas
// ---------------------------------------------------------------------------

export function NovaObservacao({ alunoId }: { alunoId: string }) {
  const [texto, setTexto] = React.useState("");
  const { pendente, executar } = useAcao();
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        executar(() => adicionarObservacao(alunoId, texto), "Observação registrada.", () => setTexto(""));
      }}
    >
      <label htmlFor="nova-obs" className="sr-only">
        Nova observação interna
      </label>
      <Textarea id="nova-obs" rows={2} maxLength={2000} placeholder="Escreva uma observação interna..." value={texto} onChange={(e) => setTexto(e.target.value)} />
      <Button type="submit" size="sm" variant="secondary" className="self-end" disabled={!texto.trim()} carregando={pendente}>
        <Plus /> Adicionar
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Responsáveis e autorização
// ---------------------------------------------------------------------------

export function AutorizacaoResponsavel({
  alunoId,
  temResponsavel,
  podeEditar,
  podeAprovar,
  documentos,
  responsavelNome,
}: {
  alunoId: string;
  temResponsavel: boolean;
  podeEditar: boolean;
  podeAprovar: boolean;
  documentos: { codigo: string; nome: string; obrigatorio: boolean; aplica_a: string }[];
  responsavelNome: string;
}) {
  const [link, setLink] = React.useState<{ url: string; whatsapp: string | null; expiraEm: string } | null>(null);
  const [presencial, setPresencial] = React.useState(false);
  const [pendente, iniciar] = React.useTransition();
  const [copiado, setCopiado] = React.useState(false);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {podeEditar && (
          <Button
            size="sm"
            disabled={!temResponsavel}
            carregando={pendente}
            onClick={() =>
              iniciar(async () => {
                const r = await gerarLinkResponsavel(alunoId);
                if (!r.ok) toast.error(r.erro);
                else setLink(r.dados);
              })
            }
          >
            <Link2 /> Gerar link de autorização
          </Button>
        )}
        {podeAprovar && (
          <Button size="sm" variant="outline" disabled={!temResponsavel} onClick={() => setPresencial(true)}>
            <ShieldCheck /> Registrar autorização presencial
          </Button>
        )}
      </div>
      {link && (
        <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-3">
          <p className="text-xs text-muted-foreground">
            Link válido até {new Date(link.expiraEm).toLocaleString("pt-BR")}. Envie somente para o WhatsApp do responsável cadastrado.
          </p>
          <div className="flex gap-2">
            <Input readOnly value={link.url} aria-label="Link de autorização" onFocus={(e) => e.target.select()} />
            <Button
              variant="outline"
              size="icon"
              aria-label="Copiar link"
              onClick={async () => {
                await navigator.clipboard.writeText(link.url).catch(() => null);
                setCopiado(true);
                setTimeout(() => setCopiado(false), 2000);
              }}
            >
              {copiado ? <Check /> : <Copy />}
            </Button>
          </div>
          {link.whatsapp && (
            <Button asChild size="sm" className="self-start">
              <a href={link.whatsapp} target="_blank" rel="noopener noreferrer">
                <MessageCircle /> Enviar ao responsável pelo WhatsApp
              </a>
            </Button>
          )}
        </div>
      )}
      <Dialog open={presencial} onOpenChange={setPresencial}>
        {presencial && (
          <DialogoPresencial
            alunoId={alunoId}
            documentos={documentos}
            responsavelNome={responsavelNome}
            aoConcluir={() => setPresencial(false)}
          />
        )}
      </Dialog>
    </div>
  );
}

function DialogoPresencial({
  alunoId,
  documentos,
  responsavelNome,
  aoConcluir,
}: {
  alunoId: string;
  documentos: { codigo: string; nome: string; obrigatorio: boolean }[];
  responsavelNome: string;
  aoConcluir: () => void;
}) {
  const obrigatorios = documentos.filter((d) => d.obrigatorio);
  const [marcados, setMarcados] = React.useState<string[]>([]);
  const [nome, setNome] = React.useState(responsavelNome);
  const [imagem, setImagem] = React.useState<"" | "sim" | "nao">("");
  const { pendente, executar } = useAcao();
  return (
    <DialogContent tamanho="sm">
      <DialogHeader>
        <DialogTitle>Autorização presencial</DialogTitle>
        <DialogDescription>
          Registre apenas o que o responsável legal assinou em papel ou confirmou pessoalmente. Guarde o documento físico.
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        <Campo id="pres-nome" rotulo="Nome do responsável que assinou" obrigatorio>
          <Input id="pres-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
        </Campo>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Documentos assinados</legend>
          {obrigatorios.map((d) => (
            <label key={d.codigo} className="flex items-center gap-3 text-sm">
              <Checkbox
                checked={marcados.includes(d.codigo)}
                onCheckedChange={(v) => setMarcados((m) => (v === true ? [...m, d.codigo] : m.filter((x) => x !== d.codigo)))}
              />
              {d.nome}
            </label>
          ))}
        </fieldset>
        <Campo id="pres-imagem" rotulo="Uso de imagem">
          <GrupoOpcoes
            id="pres-imagem"
            rotuloAcessivel="Uso de imagem"
            valor={imagem}
            aoMudar={setImagem}
            opcoes={[
              { valor: "sim", rotulo: "Autorizou" },
              { valor: "nao", rotulo: "Recusou" },
            ]}
          />
        </Campo>
      </DialogBody>
      <DialogFooter>
        <Button
          carregando={pendente}
          disabled={marcados.length === 0}
          onClick={() =>
            executar(
              () =>
                registrarAceitesPresenciais(alunoId, {
                  documentos: marcados,
                  aceito_por_nome: nome,
                  aceito_por_tipo: "responsavel",
                  uso_imagem: imagem === "" ? null : imagem === "sim",
                }),
              "Autorização registrada.",
              aoConcluir,
            )
          }
        >
          Registrar
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

type RespForm = { id?: string; nome: string; cpf: string; whatsapp: string; email: string; parentesco: string };

export function GerenciarResponsavel({ alunoId, responsavel }: { alunoId: string; responsavel?: RespForm }) {
  const [aberto, setAberto] = React.useState(false);
  return (
    <>
      {responsavel ? (
        <Button size="sm" variant="ghost" onClick={() => setAberto(true)} aria-label={`Editar ${responsavel.nome}`}>
          <Pencil /> Editar
        </Button>
      ) : (
        <Button size="sm" variant="outline" onClick={() => setAberto(true)}>
          <UserPlus /> Adicionar responsável
        </Button>
      )}
      <Dialog open={aberto} onOpenChange={setAberto}>
        {aberto && <DialogoResponsavel alunoId={alunoId} inicial={responsavel} aoConcluir={() => setAberto(false)} />}
      </Dialog>
    </>
  );
}

function DialogoResponsavel({ alunoId, inicial, aoConcluir }: { alunoId: string; inicial?: RespForm; aoConcluir: () => void }) {
  const [modo, setModo] = React.useState<"novo" | "existente">("novo");
  const [d, setD] = React.useState<RespForm>(inicial ?? { nome: "", cpf: "", whatsapp: "", email: "", parentesco: "" });
  const [busca, setBusca] = React.useState("");
  const [resultados, setResultados] = React.useState<{ id: string; nome: string; whatsapp: string | null }[]>([]);
  const [escolhido, setEscolhido] = React.useState<string | null>(null);
  const { pendente, executar } = useAcao();
  const visiveis = modo === "existente" && busca.trim().length >= 3 ? resultados : [];

  React.useEffect(() => {
    if (modo !== "existente" || busca.trim().length < 3) return;
    const t = setTimeout(async () => {
      const r = await buscarResponsaveis(busca);
      if (r.ok) setResultados(r.dados);
    }, 300);
    return () => clearTimeout(t);
  }, [busca, modo]);

  const campo = (k: keyof RespForm) => ({
    value: d[k] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => ({ ...x, [k]: e.target.value })),
  });

  return (
    <DialogContent tamanho="md">
      <DialogHeader>
        <DialogTitle>{inicial ? "Editar responsável" : "Adicionar responsável"}</DialogTitle>
        <DialogDescription>O responsável não precisa criar conta nesta fase.</DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-5">
        {!inicial && (
          <GrupoOpcoes
            rotuloAcessivel="Tipo de vínculo"
            valor={modo}
            aoMudar={setModo}
            opcoes={[
              { valor: "novo", rotulo: "Novo responsável" },
              { valor: "existente", rotulo: "Já cadastrado" },
            ]}
          />
        )}
        {modo === "existente" && !inicial ? (
          <div className="flex flex-col gap-3">
            <Campo id="resp-busca" rotulo="Buscar pelo nome" obrigatorio>
              <Input id="resp-busca" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Digite ao menos 3 letras" />
            </Campo>
            <ul className="flex flex-col gap-1" role="listbox" aria-label="Responsáveis encontrados">
              {visiveis.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={escolhido === r.id}
                    onClick={() => setEscolhido(r.id)}
                    className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm ${escolhido === r.id ? "border-primary bg-accent" : "hover:bg-accent"}`}
                  >
                    <span>{r.nome}</span>
                    <span className="text-xs text-muted-foreground">{r.whatsapp ? mascararTelefone(r.whatsapp) : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Campo id="resp-par-ex" rotulo="Grau de parentesco" obrigatorio>
              <NativeSelect id="resp-par-ex" value={d.parentesco} onChange={(e) => setD((x) => ({ ...x, parentesco: e.target.value }))}>
                <option value="">Selecione</option>
                {PARENTESCOS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </NativeSelect>
            </Campo>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo id="resp-nome" rotulo="Nome completo" obrigatorio className="sm:col-span-2">
              <Input id="resp-nome" {...campo("nome")} />
            </Campo>
            <Campo id="resp-par" rotulo="Grau de parentesco" obrigatorio>
              <NativeSelect id="resp-par" value={d.parentesco} onChange={(e) => setD((x) => ({ ...x, parentesco: e.target.value }))}>
                <option value="">Selecione</option>
                {PARENTESCOS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </NativeSelect>
            </Campo>
            <Campo id="resp-whats" rotulo="WhatsApp" obrigatorio>
              <Input id="resp-whats" inputMode="tel" value={d.whatsapp} onChange={(e) => setD((x) => ({ ...x, whatsapp: mascararTelefone(e.target.value) }))} />
            </Campo>
            <Campo id="resp-cpf" rotulo="CPF">
              <Input id="resp-cpf" inputMode="numeric" value={d.cpf} onChange={(e) => setD((x) => ({ ...x, cpf: mascararCpf(e.target.value) }))} />
            </Campo>
            <Campo id="resp-email" rotulo="E-mail">
              <Input id="resp-email" type="email" {...campo("email")} />
            </Campo>
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <Button
          carregando={pendente}
          onClick={() =>
            modo === "existente" && !inicial
              ? escolhido
                ? executar(() => vincularResponsavelExistente(alunoId, escolhido, d.parentesco), "Responsável vinculado.", aoConcluir)
                : toast.error("Selecione um responsável.")
              : executar(() => salvarResponsavel(alunoId, { ...d, principal: true }), "Responsável salvo.", aoConcluir)
          }
        >
          Salvar
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export function BotaoDesvincular({ alunoId, responsavelId, nome }: { alunoId: string; responsavelId: string; nome: string }) {
  const { pendente, executar } = useAcao();
  return (
    <Button
      size="sm"
      variant="ghost"
      carregando={pendente}
      aria-label={`Desvincular ${nome}`}
      onClick={() => {
        if (window.confirm(`Desvincular ${nome} deste aluno?`)) executar(() => desvincularResponsavel(alunoId, responsavelId), "Responsável desvinculado.");
      }}
    >
      <Trash2 />
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Documentos e aceites
// ---------------------------------------------------------------------------

export function EnviarArquivo({ alunoId }: { alunoId: string }) {
  const [aberto, setAberto] = React.useState(false);
  const [titulo, setTitulo] = React.useState("");
  const [arquivo, setArquivo] = React.useState<File | null>(null);
  const { pendente, executar } = useAcao();
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setAberto(true)}>
        <FileUp /> Anexar arquivo
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent tamanho="sm">
          <DialogHeader>
            <DialogTitle>Anexar arquivo</DialogTitle>
            <DialogDescription>PDF, JPG, PNG ou WEBP de até 10 MB. Armazenamento privado.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Campo id="arq-titulo" rotulo="Título" obrigatorio>
              <Input id="arq-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Termo assinado" />
            </Campo>
            <Campo id="arq-arquivo" rotulo="Arquivo" obrigatorio>
              <Input id="arq-arquivo" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
            </Campo>
          </DialogBody>
          <DialogFooter>
            <Button
              carregando={pendente}
              disabled={!arquivo || titulo.trim().length < 2}
              onClick={() => {
                executar(async () => {
                  const fd = new FormData();
                  fd.set("titulo", titulo);
                  if (arquivo) {
                    const preparado = await prepararArquivoEnvio(arquivo);
                    if (!preparado.ok) return preparado;
                    fd.set("arquivo", preparado.arquivo);
                  }
                  return enviarDocumento(alunoId, fd);
                }, "Arquivo anexado.", () => {
                  setAberto(false);
                  setTitulo("");
                  setArquivo(null);
                });
              }}
            >
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AbrirArquivo({ documentoId }: { documentoId: string }) {
  const [pendente, iniciar] = React.useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      carregando={pendente}
      onClick={() =>
        iniciar(async () => {
          const r = await urlDocumento(documentoId);
          if (r.ok) window.open(r.dados.url, "_blank", "noopener,noreferrer");
          else toast.error(r.erro);
        })
      }
    >
      <ExternalLink /> Abrir
    </Button>
  );
}

export function RemoverArquivo({ alunoId, documentoId }: { alunoId: string; documentoId: string }) {
  const { pendente, executar } = useAcao();
  return (
    <Button
      size="sm"
      variant="ghost"
      carregando={pendente}
      aria-label="Remover arquivo"
      onClick={() => window.confirm("Remover este arquivo?") && executar(() => removerDocumento(alunoId, documentoId), "Arquivo removido.")}
    >
      <Trash2 />
    </Button>
  );
}

export function BotaoRevogarAceite({ alunoId, aceiteId, documento }: { alunoId: string; aceiteId: string; documento: string }) {
  const [aberto, setAberto] = React.useState(false);
  const router = useRouter();
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setAberto(true)}>
        Revogar
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        {aberto && (
          <DialogoMotivo
            titulo={`Revogar: ${documento}`}
            descricao="Registre a revogação (ex.: pedido do titular). O registro original é mantido."
            obrigatorio
            botao="Revogar"
            perigo
            aoConfirmar={async (motivo) => {
              const r = await revogarAceite(alunoId, aceiteId, motivo);
              if (!r.ok) return r.erro;
              toast.success("Aceite revogado.");
              setAberto(false);
              router.refresh();
              return null;
            }}
          />
        )}
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------------------
// LGPD
// ---------------------------------------------------------------------------

export function BotaoAnonimizar({ alunoId, nome }: { alunoId: string; nome: string }) {
  const [aberto, setAberto] = React.useState(false);
  const router = useRouter();
  return (
    <>
      <Button size="sm" variant="destructive" onClick={() => setAberto(true)}>
        <Trash2 /> Anonimizar dados (LGPD)
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        {aberto && (
          <DialogoMotivo
            titulo="Anonimizar dados pessoais"
            descricao={`Os dados pessoais de ${nome} (nome, contatos, CPF, endereço, saúde, arquivos e histórico) serão apagados de forma irreversível. Ficam apenas dados estatísticos anônimos.`}
            obrigatorio
            botao="Anonimizar definitivamente"
            perigo
            aoConfirmar={async (motivo) => {
              const r = await anonimizarAluno(alunoId, motivo);
              if (!r.ok) return r.erro;
              toast.success("Dados anonimizados.");
              setAberto(false);
              router.refresh();
              return null;
            }}
          />
        )}
      </Dialog>
    </>
  );
}
