"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Ban,
  CheckCircle2,
  Eye,
  FilePenLine,
  MessageCircle,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { linkWhatsApp } from "@/lib/validacao/telefone";
import type { Situacao } from "../constantes";
import { alterarSituacao, solicitarCorrecao } from "../acoes";

export type AlunoResumoAcoes = {
  id: string;
  nome: string;
  situacao: Situacao;
  matricula: string | null;
  whatsapp_contato: string | null;
  menor_idade: boolean;
  duplicidade_status: "nenhuma" | "suspeita" | "descartada";
  autorizacao_responsavel: "nao_aplicavel" | "pendente" | "confirmada";
};

type Dialogo =
  | { tipo: "aprovar" }
  | { tipo: "motivo"; situacao: Situacao; titulo: string; descricao: string; obrigatorio: boolean; botao: string; perigo?: boolean }
  | { tipo: "correcao" };

export function AcoesAluno({
  aluno,
  permissoes,
  aoEditar,
  variante = "icone",
}: {
  aluno: AlunoResumoAcoes;
  permissoes: string[];
  aoEditar?: () => void;
  variante?: "icone" | "botao";
}) {
  const router = useRouter();
  const [dialogo, setDialogo] = React.useState<Dialogo | null>(null);
  const pode = (p: string) => permissoes.includes(p);
  const s = aluno.situacao;
  const primeiroNome = aluno.nome.split(" ")[0];

  const whats = aluno.whatsapp_contato
    ? linkWhatsApp(aluno.whatsapp_contato, `Olá, ${primeiroNome}! Aqui é a equipe do CJJ — Jiu-Jitsu de Cristo.`)
    : null;

  return (
    <>
      {/* No perfil, a análise de uma inscrição pendente fica à vista. */}
      {variante === "botao" && s === "pendente" && pode("alunos.aprovar") && (
        <Button onClick={() => setDialogo({ tipo: "aprovar" })}>
          <CheckCircle2 /> Aprovar inscrição
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {variante === "icone" ? (
            <Button variant="ghost" size="icon-sm" aria-label={`Ações para ${aluno.nome}`}>
              <MoreHorizontal />
            </Button>
          ) : (
            <Button variant="outline" aria-label="Mais ações">
              <MoreHorizontal /> <span className="hidden sm:inline">Ações</span>
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60">
          <DropdownMenuLabel className="truncate">{aluno.nome}</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <Link href={`/admin/alunos/${aluno.id}`}>
              <Eye /> Visualizar perfil
            </Link>
          </DropdownMenuItem>
          {pode("alunos.editar") && aoEditar && s !== "arquivado" && (
            <DropdownMenuItem onSelect={aoEditar}>
              <Pencil /> Editar cadastro
            </DropdownMenuItem>
          )}
          {whats && (
            <DropdownMenuItem asChild>
              <a href={whats} target="_blank" rel="noopener noreferrer">
                <MessageCircle /> Contato pelo WhatsApp
              </a>
            </DropdownMenuItem>
          )}

          {s === "pendente" && pode("alunos.aprovar") && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setDialogo({ tipo: "aprovar" })}>
                <CheckCircle2 /> Aprovar inscrição
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialogo({ tipo: "correcao" })}>
                <FilePenLine /> Solicitar correção
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={() =>
                  setDialogo({
                    tipo: "motivo",
                    situacao: "rejeitado",
                    titulo: "Rejeitar inscrição",
                    descricao: "A inscrição ficará registrada como rejeitada. Informe o motivo.",
                    obrigatorio: true,
                    botao: "Rejeitar",
                    perigo: true,
                  })
                }
              >
                <XCircle /> Rejeitar inscrição
              </DropdownMenuItem>
            </>
          )}

          {s === "rejeitado" && pode("alunos.aprovar") && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setDialogo({ tipo: "motivo", situacao: "pendente", titulo: "Reabrir inscrição", descricao: "A inscrição volta para análise.", obrigatorio: false, botao: "Reabrir" })}>
                <RotateCcw /> Reabrir para análise
              </DropdownMenuItem>
            </>
          )}

          {pode("alunos.situacao") && ["ativo", "inativo", "suspenso"].includes(s) && <DropdownMenuSeparator />}
          {pode("alunos.situacao") && (s === "inativo" || s === "suspenso") && (
            <DropdownMenuItem onSelect={() => setDialogo({ tipo: "motivo", situacao: "ativo", titulo: "Ativar aluno", descricao: `${aluno.nome} voltará a ficar ativo.`, obrigatorio: false, botao: "Ativar" })}>
              <Play /> Ativar
            </DropdownMenuItem>
          )}
          {pode("alunos.situacao") && (s === "ativo" || s === "suspenso") && (
            <DropdownMenuItem onSelect={() => setDialogo({ tipo: "motivo", situacao: "inativo", titulo: "Inativar aluno", descricao: "Use quando o aluno deixar de treinar.", obrigatorio: false, botao: "Inativar" })}>
              <Pause /> Inativar
            </DropdownMenuItem>
          )}
          {pode("alunos.situacao") && (s === "ativo" || s === "inativo") && (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setDialogo({ tipo: "motivo", situacao: "suspenso", titulo: "Suspender aluno", descricao: "Informe o motivo da suspensão.", obrigatorio: true, botao: "Suspender", perigo: true })}
            >
              <Ban /> Suspender
            </DropdownMenuItem>
          )}
          {pode("alunos.situacao") && s !== "arquivado" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => setDialogo({ tipo: "motivo", situacao: "arquivado", titulo: "Arquivar cadastro", descricao: "O cadastro sai das listagens, mas não é excluído. Pode ser desarquivado depois.", obrigatorio: false, botao: "Arquivar" })}
              >
                <Archive /> Arquivar
              </DropdownMenuItem>
            </>
          )}
          {pode("alunos.situacao") && s === "arquivado" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() =>
                  setDialogo({
                    tipo: "motivo",
                    situacao: aluno.matricula ? "inativo" : "pendente",
                    titulo: "Desarquivar cadastro",
                    descricao: aluno.matricula ? "O aluno volta como inativo." : "A inscrição volta para análise.",
                    obrigatorio: false,
                    botao: "Desarquivar",
                  })
                }
              >
                <ArchiveRestore /> Desarquivar
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={dialogo !== null} onOpenChange={(o) => !o && setDialogo(null)}>
        {dialogo?.tipo === "aprovar" && (
          <DialogoAprovar aluno={aluno} aoConcluir={() => { setDialogo(null); router.refresh(); }} />
        )}
        {dialogo?.tipo === "motivo" && (
          <DialogoMotivo
            {...dialogo}
            aoConfirmar={async (motivo) => {
              const r = await alterarSituacao(aluno.id, dialogo.situacao, motivo);
              if (!r.ok) return r.erro;
              toast.success("Situação atualizada.");
              setDialogo(null);
              router.refresh();
              return null;
            }}
          />
        )}
        {dialogo?.tipo === "correcao" && (
          <DialogoMotivo
            situacao="pendente"
            titulo="Solicitar correção"
            descricao="Descreva o que precisa ser corrigido. Depois você poderá avisar o aluno pelo WhatsApp."
            obrigatorio
            botao="Registrar solicitação"
            aoConfirmar={async (motivo) => {
              const r = await solicitarCorrecao(aluno.id, motivo);
              if (!r.ok) return r.erro;
              toast.success("Correção solicitada.", {
                action: r.dados.whatsapp
                  ? { label: "Avisar no WhatsApp", onClick: () => window.open(r.dados.whatsapp!, "_blank", "noopener") }
                  : undefined,
                duration: 10000,
              });
              setDialogo(null);
              router.refresh();
              return null;
            }}
          />
        )}
      </Dialog>
    </>
  );
}

export function DialogoMotivo({
  titulo,
  descricao,
  obrigatorio,
  botao,
  perigo,
  aoConfirmar,
}: {
  situacao?: Situacao;
  titulo: string;
  descricao: string;
  obrigatorio: boolean;
  botao: string;
  perigo?: boolean;
  aoConfirmar: (motivo: string) => Promise<string | null>;
}) {
  const [motivo, setMotivo] = React.useState("");
  const [erro, setErro] = React.useState<string | null>(null);
  const [pendente, iniciar] = React.useTransition();
  return (
    <DialogContent tamanho="sm">
      <DialogHeader>
        <DialogTitle>{titulo}</DialogTitle>
        <DialogDescription>{descricao}</DialogDescription>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (obrigatorio && !motivo.trim()) {
            setErro("Informe o motivo.");
            return;
          }
          iniciar(async () => {
            const r = await aoConfirmar(motivo.trim());
            if (r) setErro(r);
          });
        }}
      >
        <DialogBody className="flex flex-col gap-2">
          <Label htmlFor="motivo">
            Motivo {!obrigatorio && <span className="text-xs font-normal text-muted-foreground">(opcional)</span>}
          </Label>
          <Textarea id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} aria-invalid={erro ? true : undefined} />
          {erro && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {erro}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" variant={perigo ? "destructive" : "default"} carregando={pendente}>
            {botao}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function DialogoAprovar({ aluno, aoConcluir }: { aluno: AlunoResumoAcoes; aoConcluir: () => void }) {
  const [confirmaDuplicidade, setConfirmaDuplicidade] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [pendente, iniciar] = React.useTransition();
  const suspeita = aluno.duplicidade_status === "suspeita";
  const semAutorizacao = aluno.menor_idade && aluno.autorizacao_responsavel !== "confirmada";

  return (
    <DialogContent tamanho="sm">
      <DialogHeader>
        <DialogTitle>Aprovar inscrição</DialogTitle>
        <DialogDescription>
          {aluno.nome} passará a ser aluno ativo e receberá um número de matrícula.
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        {semAutorizacao && (
          <Alert variant="alerta">
            <AlertTitle>Autorização do responsável pendente</AlertTitle>
            <AlertDescription>
              Menores só podem ser aprovados após a confirmação do responsável legal. Envie o link de autorização pelo
              perfil do aluno ou registre a autorização presencial.
            </AlertDescription>
          </Alert>
        )}
        {suspeita && (
          <Alert variant="alerta">
            <AlertTitle>Possível cadastro duplicado</AlertTitle>
            <AlertDescription className="flex flex-col gap-3">
              <p>Existe outro cadastro com dados parecidos. Confira antes de aprovar.</p>
              <label className="flex items-start gap-2 text-foreground">
                <Checkbox checked={confirmaDuplicidade} onCheckedChange={(v) => setConfirmaDuplicidade(v === true)} className="mt-0.5" />
                Analisei e não se trata de duplicidade.
              </label>
            </AlertDescription>
          </Alert>
        )}
        {erro && (
          <Alert variant="perigo">
            <AlertDescription className="mt-0 text-foreground">{erro}</AlertDescription>
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        {semAutorizacao ? (
          <Button asChild variant="outline">
            <Link href={`/admin/alunos/${aluno.id}?aba=responsaveis`}>Ir para responsáveis</Link>
          </Button>
        ) : null}
        <Button
          disabled={semAutorizacao || (suspeita && !confirmaDuplicidade)}
          carregando={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await alterarSituacao(aluno.id, "ativo", undefined, suspeita && confirmaDuplicidade);
              if (!r.ok) {
                setErro(r.erro);
                return;
              }
              toast.success(`Inscrição aprovada. Matrícula ${r.dados.matricula ?? ""}`.trim());
              aoConcluir();
            })
          }
        >
          <CheckCircle2 /> Aprovar
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
