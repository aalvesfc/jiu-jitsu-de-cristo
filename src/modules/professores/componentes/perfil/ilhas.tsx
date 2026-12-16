"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Camera, ExternalLink, FileUp, MailPlus, MessageCircle, Pause, Pencil, Play, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Campo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DialogoMotivo } from "@/modules/alunos/componentes/acoes-aluno";
import { TIPOS_DOCUMENTO_PROFESSOR } from "../../constantes";
import {
  definirAcessoProfessor,
  definirFotoProfessor,
  definirPermissoesProfessor,
  enviarDocumentoProfessor,
  reenviarConviteProfessor,
  removerDocumentoProfessor,
  urlDocumentoProfessor,
} from "../../acoes";
import { AcoesProfessor, DialogoConvite, type ProfessorResumoAcoes } from "../acoes-professor";
import { ModalProfessor } from "../modal-professor";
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
// Cabeçalho
// ---------------------------------------------------------------------------

export function FotoProfessor({
  professorId,
  nome,
  url,
  podeEditar,
}: {
  professorId: string;
  nome: string;
  url: string | null;
  podeEditar: boolean;
}) {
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
      return definirFotoProfessor(professorId, fd);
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

export function AcoesPerfilProfessor({
  professor,
  permissoes,
  whatsapp,
}: {
  professor: ProfessorResumoAcoes;
  permissoes: string[];
  whatsapp: string;
}) {
  const router = useRouter();
  const [editando, setEditando] = React.useState(false);
  const podeEditar = permissoes.includes("professores.editar") && professor.situacao !== "arquivado";
  return (
    <div className="flex flex-wrap gap-2">
      {podeEditar && (
        <Button onClick={() => setEditando(true)}>
          <Pencil /> Editar
        </Button>
      )}
      <Button asChild variant="outline">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer">
          <MessageCircle /> WhatsApp
        </a>
      </Button>
      <AcoesProfessor professor={professor} permissoes={permissoes} variante="botao" aoEditar={podeEditar ? () => setEditando(true) : undefined} />
      <ModalProfessor aberto={editando} professorId={professor.id} aoFechar={() => setEditando(false)} aoSalvar={() => router.refresh()} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Documentos
// ---------------------------------------------------------------------------

export function EnviarDocumentoProfessor({ professorId }: { professorId: string }) {
  const [aberto, setAberto] = React.useState(false);
  const [titulo, setTitulo] = React.useState("");
  const [tipo, setTipo] = React.useState("certificado");
  const [arquivo, setArquivo] = React.useState<File | null>(null);
  const { pendente, executar } = useAcao();
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setAberto(true)}>
        <FileUp /> Anexar documento
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent tamanho="sm">
          <DialogHeader>
            <DialogTitle>Anexar documento</DialogTitle>
            <DialogDescription>PDF, JPG, PNG ou WEBP de até 10 MB. Armazenamento privado, com acesso por link temporário.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Campo id="doc-tipo" rotulo="Tipo" obrigatorio>
              <NativeSelect id="doc-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {TIPOS_DOCUMENTO_PROFESSOR.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.rotulo}
                  </option>
                ))}
              </NativeSelect>
            </Campo>
            <Campo id="doc-titulo" rotulo="Título" obrigatorio>
              <Input id="doc-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Certificado de faixa preta" maxLength={150} />
            </Campo>
            <Campo id="doc-arquivo" rotulo="Arquivo" obrigatorio>
              <Input
                id="doc-arquivo"
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              />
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
                  fd.set("tipo", tipo);
                  if (arquivo) {
                    const preparado = await prepararArquivoEnvio(arquivo);
                    if (!preparado.ok) return preparado;
                    fd.set("arquivo", preparado.arquivo);
                  }
                  return enviarDocumentoProfessor(professorId, fd);
                }, "Documento anexado.", () => {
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

export function AbrirDocumentoProfessor({ documentoId }: { documentoId: string }) {
  const [pendente, iniciar] = React.useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      carregando={pendente}
      onClick={() =>
        iniciar(async () => {
          const r = await urlDocumentoProfessor(documentoId);
          if (r.ok) window.open(r.dados.url, "_blank", "noopener,noreferrer");
          else toast.error(r.erro);
        })
      }
    >
      <ExternalLink /> Abrir
    </Button>
  );
}

export function RemoverDocumentoProfessor({ professorId, documentoId, titulo }: { professorId: string; documentoId: string; titulo: string }) {
  const [aberto, setAberto] = React.useState(false);
  const router = useRouter();
  return (
    <>
      <Button size="sm" variant="ghost" aria-label={`Remover ${titulo}`} onClick={() => setAberto(true)}>
        <Trash2 />
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        {aberto && (
          <DialogoMotivo
            titulo="Remover documento"
            descricao={`"${titulo}" deixa de aparecer no perfil. O registro é mantido no histórico.`}
            obrigatorio={false}
            botao="Remover"
            perigo
            aoConfirmar={async () => {
              const r = await removerDocumentoProfessor(professorId, documentoId);
              if (!r.ok) return r.erro;
              toast.success("Documento removido.");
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
// Acesso ao sistema e permissões técnicas
// ---------------------------------------------------------------------------

export function AcoesAcesso({
  professor,
  podeConvidar,
  podeGerenciar,
}: {
  professor: ProfessorResumoAcoes & { temConta: boolean };
  podeConvidar: boolean;
  podeGerenciar: boolean;
}) {
  const router = useRouter();
  const [convite, setConvite] = React.useState(false);
  const [confirmar, setConfirmar] = React.useState<"suspender" | "reativar" | null>(null);
  const { pendente, executar } = useAcao();
  const a = professor.acesso_status;
  const ativo = professor.situacao === "ativo";

  return (
    <div className="flex flex-wrap gap-2">
      {podeConvidar && ativo && a === "sem_acesso" && (
        <Button onClick={() => setConvite(true)}>
          <MailPlus /> Convidar para o sistema
        </Button>
      )}
      {podeConvidar && ativo && a === "convite_enviado" && (
        <Button variant="outline" carregando={pendente} onClick={() => executar(() => reenviarConviteProfessor(professor.id), "Convite reenviado por e-mail.")}>
          <Send /> Reenviar convite
        </Button>
      )}
      {podeGerenciar && professor.temConta && (a === "ativo" || a === "convite_enviado") && (
        <Button variant="outline" onClick={() => setConfirmar("suspender")}>
          <Pause /> Suspender acesso
        </Button>
      )}
      {podeGerenciar && professor.temConta && a === "suspenso" && ativo && (
        <Button variant="outline" onClick={() => setConfirmar("reativar")}>
          <Play /> Reativar acesso
        </Button>
      )}

      <Dialog open={convite} onOpenChange={setConvite}>
        {convite && (
          <DialogoConvite
            professor={professor}
            aoConcluir={() => {
              setConvite(false);
              router.refresh();
            }}
          />
        )}
      </Dialog>
      <Dialog open={confirmar !== null} onOpenChange={(o) => !o && setConfirmar(null)}>
        {confirmar && (
          <DialogoMotivo
            titulo={confirmar === "suspender" ? "Suspender acesso de professor" : "Reativar acesso de professor"}
            descricao={
              confirmar === "suspender"
                ? "O professor deixa de acessar a área do professor. Outros perfis da mesma conta (aluno, administrativo) continuam como estão."
                : "O professor volta a acessar a área do professor."
            }
            obrigatorio={false}
            botao={confirmar === "suspender" ? "Suspender" : "Reativar"}
            perigo={confirmar === "suspender"}
            aoConfirmar={async () => {
              const r = await definirAcessoProfessor(professor.id, confirmar);
              if (!r.ok) return r.erro;
              toast.success(confirmar === "suspender" ? "Acesso suspenso." : "Acesso reativado.");
              setConfirmar(null);
              router.refresh();
              return null;
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

export type PermissaoTecnica = {
  codigo: string;
  nome: string;
  descricao: string | null;
  disponivel: boolean;
  individual: boolean | null;
  pelo_perfil: boolean;
};

export function PermissoesTecnicas({
  professorId,
  permissoes,
  podeEditar,
}: {
  professorId: string;
  permissoes: PermissaoTecnica[];
  podeEditar: boolean;
}) {
  const inicial = React.useMemo(
    () => Object.fromEntries(permissoes.map((p) => [p.codigo, p.individual === null ? "padrao" : p.individual ? "conceder" : "revogar"])),
    [permissoes],
  );
  const [escolhas, setEscolhas] = React.useState<Record<string, string>>(inicial);
  const { pendente, executar } = useAcao();
  const alterado = Object.keys(escolhas).some((k) => escolhas[k] !== inicial[k]);

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y rounded-2xl border">
        {permissoes.map((p) => {
          const efetiva = p.individual ?? p.pelo_perfil;
          return (
            <li key={p.codigo} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {p.nome}
                  {!p.disponivel ? (
                    <Badge variant="neutro">Módulo futuro</Badge>
                  ) : efetiva ? (
                    <Badge variant="sucesso">Permitido</Badge>
                  ) : (
                    <Badge variant="outline">Sem permissão</Badge>
                  )}
                </p>
                {p.descricao && <p className="text-xs text-muted-foreground">{p.descricao}</p>}
                {p.disponivel && <p className="text-xs text-muted-foreground">Pelo perfil de acesso: {p.pelo_perfil ? "sim" : "não"}</p>}
              </div>
              {p.disponivel && podeEditar && (
                <NativeSelect
                  className="sm:w-52"
                  aria-label={`Permissão individual: ${p.nome}`}
                  value={escolhas[p.codigo]}
                  onChange={(e) => setEscolhas((s) => ({ ...s, [p.codigo]: e.target.value }))}
                >
                  <option value="padrao">Seguir o perfil</option>
                  <option value="conceder">Conceder</option>
                  <option value="revogar">Revogar</option>
                </NativeSelect>
              )}
            </li>
          );
        })}
      </ul>
      {podeEditar && (
        <div className="flex justify-end">
          <Button
            disabled={!alterado}
            carregando={pendente}
            onClick={() =>
              executar(
                () =>
                  definirPermissoesProfessor(professorId, {
                    concedidas: Object.keys(escolhas).filter((k) => escolhas[k] === "conceder"),
                    revogadas: Object.keys(escolhas).filter((k) => escolhas[k] === "revogar"),
                  }),
                "Permissões atualizadas.",
              )
            }
          >
            Salvar permissões
          </Button>
        </div>
      )}
    </div>
  );
}
