"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Eye, KeyRound, MailPlus, MessageCircle, MoreHorizontal, Pause, Pencil, Play, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { linkWhatsApp } from "@/lib/validacao/telefone";
import { DialogoMotivo } from "@/modules/alunos/componentes/acoes-aluno";
import type { AcessoStatus, SituacaoProfessor } from "../constantes";
import { alterarSituacaoProfessor, convidarProfessor, reenviarConviteProfessor } from "../acoes";

export type ProfessorResumoAcoes = {
  id: string;
  nome: string;
  situacao: SituacaoProfessor;
  whatsapp: string;
  email: string | null;
  acesso_status: AcessoStatus;
};

type Dialogo =
  | { tipo: "situacao"; situacao: SituacaoProfessor; titulo: string; descricao: string; botao: string; perigo?: boolean }
  | { tipo: "convite" };

export function AcoesProfessor({
  professor,
  permissoes,
  aoEditar,
  variante = "icone",
}: {
  professor: ProfessorResumoAcoes;
  permissoes: string[];
  aoEditar?: () => void;
  variante?: "icone" | "botao";
}) {
  const router = useRouter();
  const [dialogo, setDialogo] = React.useState<Dialogo | null>(null);
  const [reenviando, iniciarReenvio] = React.useTransition();
  const pode = (p: string) => permissoes.includes(p);
  const s = professor.situacao;
  const primeiroNome = professor.nome.split(" ")[0];
  const whats = linkWhatsApp(professor.whatsapp, `Olá, ${primeiroNome}! Aqui é a equipe do CJJ — Jiu-Jitsu de Cristo.`);
  const podeConvidar = pode("professores.convidar") && s === "ativo" && professor.acesso_status === "sem_acesso";
  const podeReenviar = pode("professores.convidar") && s === "ativo" && professor.acesso_status === "convite_enviado";

  function reenviar() {
    iniciarReenvio(async () => {
      const r = await reenviarConviteProfessor(professor.id);
      if (!r.ok) {
        toast.error(r.erro);
        return;
      }
      toast.success("Convite reenviado por e-mail.");
      router.refresh();
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {variante === "icone" ? (
            <Button variant="ghost" size="icon-sm" aria-label={`Ações para ${professor.nome}`}>
              <MoreHorizontal />
            </Button>
          ) : (
            <Button variant="outline" aria-label="Mais ações" carregando={reenviando}>
              <MoreHorizontal /> <span className="hidden sm:inline">Ações</span>
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-64">
          <DropdownMenuLabel className="truncate">{professor.nome}</DropdownMenuLabel>
          {variante === "icone" && (
            <DropdownMenuItem asChild>
              <Link href={`/admin/professores/${professor.id}`}>
                <Eye /> Visualizar perfil
              </Link>
            </DropdownMenuItem>
          )}
          {pode("professores.editar") && aoEditar && s !== "arquivado" && (
            <DropdownMenuItem onSelect={aoEditar}>
              <Pencil /> Editar cadastro
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <a href={whats} target="_blank" rel="noopener noreferrer">
              <MessageCircle /> Contato pelo WhatsApp
            </a>
          </DropdownMenuItem>

          {(podeConvidar || podeReenviar || pode("professores.acessos")) && <DropdownMenuSeparator />}
          {podeConvidar && (
            <DropdownMenuItem onSelect={() => setDialogo({ tipo: "convite" })}>
              <MailPlus /> Convidar para o sistema
            </DropdownMenuItem>
          )}
          {podeReenviar && (
            <DropdownMenuItem onSelect={reenviar} disabled={reenviando}>
              <Send /> Reenviar convite
            </DropdownMenuItem>
          )}
          {(pode("professores.acessos") || pode("professores.convidar")) && (
            <DropdownMenuItem asChild>
              <Link href={`/admin/professores/${professor.id}?aba=acessos`}>
                <KeyRound /> Gerenciar acesso e permissões
              </Link>
            </DropdownMenuItem>
          )}

          {pode("professores.situacao") && s !== "arquivado" && <DropdownMenuSeparator />}
          {pode("professores.situacao") && s === "inativo" && (
            <DropdownMenuItem
              onSelect={() =>
                setDialogo({
                  tipo: "situacao",
                  situacao: "ativo",
                  titulo: "Ativar professor",
                  descricao: `${professor.nome} volta a fazer parte da equipe técnica ativa. O acesso ao sistema, se suspenso, é reativado na aba Acessos.`,
                  botao: "Ativar",
                })
              }
            >
              <Play /> Ativar
            </DropdownMenuItem>
          )}
          {pode("professores.situacao") && s === "ativo" && (
            <DropdownMenuItem
              onSelect={() =>
                setDialogo({
                  tipo: "situacao",
                  situacao: "inativo",
                  titulo: "Inativar professor",
                  descricao:
                    "As permissões técnicas da conta são suspensas. Outros perfis da mesma conta (por exemplo, aluno ou administrativo) continuam como estão.",
                  botao: "Inativar",
                })
              }
            >
              <Pause /> Inativar
            </DropdownMenuItem>
          )}
          {pode("professores.arquivar") && s !== "arquivado" && (
            <DropdownMenuItem
              onSelect={() =>
                setDialogo({
                  tipo: "situacao",
                  situacao: "arquivado",
                  titulo: "Arquivar professor",
                  descricao: "O cadastro sai das listagens, mas não é excluído. O acesso de professor é suspenso.",
                  botao: "Arquivar",
                  perigo: true,
                })
              }
            >
              <Archive /> Arquivar
            </DropdownMenuItem>
          )}
          {pode("professores.arquivar") && s === "arquivado" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() =>
                  setDialogo({
                    tipo: "situacao",
                    situacao: "inativo",
                    titulo: "Desarquivar professor",
                    descricao: "O professor volta como inativo. Depois, ative-o se ele voltar à equipe.",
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
        {dialogo?.tipo === "situacao" && (
          <DialogoMotivo
            titulo={dialogo.titulo}
            descricao={dialogo.descricao}
            obrigatorio={false}
            botao={dialogo.botao}
            perigo={dialogo.perigo}
            aoConfirmar={async (motivo) => {
              const r = await alterarSituacaoProfessor(professor.id, dialogo.situacao, motivo);
              if (!r.ok) return r.erro;
              toast.success("Situação atualizada.");
              setDialogo(null);
              router.refresh();
              return null;
            }}
          />
        )}
        {dialogo?.tipo === "convite" && (
          <DialogoConvite
            professor={professor}
            aoConcluir={() => {
              setDialogo(null);
              router.refresh();
            }}
          />
        )}
      </Dialog>
    </>
  );
}

/** Convite por e-mail; conta já existente só é vinculada com confirmação explícita. */
export function DialogoConvite({ professor, aoConcluir }: { professor: ProfessorResumoAcoes; aoConcluir: () => void }) {
  const [contaExistente, setContaExistente] = React.useState<string | null>(null);
  const [confirmado, setConfirmado] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [pendente, iniciar] = React.useTransition();

  function enviar() {
    setErro(null);
    iniciar(async () => {
      const r = await convidarProfessor(professor.id, contaExistente !== null && confirmado);
      if (!r.ok) {
        setErro(r.erro);
        return;
      }
      if (r.dados.estado === "confirmar_conta") {
        setContaExistente(r.dados.mensagem);
        return;
      }
      toast.success(r.dados.mensagem);
      aoConcluir();
    });
  }

  return (
    <DialogContent tamanho="sm">
      <DialogHeader>
        <DialogTitle>Convidar para o sistema</DialogTitle>
        <DialogDescription>
          {professor.nome} receberá um convite para criar a própria senha. Nenhuma senha é enviada por e-mail ou WhatsApp.
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        {professor.email ? (
          <p className="text-sm">
            O convite será enviado para <span className="font-medium break-all">{professor.email}</span>.
          </p>
        ) : (
          <Alert variant="alerta">
            <AlertTitle>E-mail não cadastrado</AlertTitle>
            <AlertDescription>Edite o cadastro e informe o e-mail do professor antes de convidar.</AlertDescription>
          </Alert>
        )}
        <p className="text-xs text-muted-foreground">
          O acesso dá somente a área do professor. Permissões administrativas não são concedidas automaticamente.
        </p>
        {contaExistente && (
          <Alert variant="alerta">
            <AlertTitle>Conta já existente</AlertTitle>
            <AlertDescription className="flex flex-col gap-3">
              <p>{contaExistente}</p>
              <label className="flex items-start gap-2 text-foreground">
                <Checkbox checked={confirmado} onCheckedChange={(v) => setConfirmado(v === true)} className="mt-0.5" />
                Confirmo que esta conta pertence a {professor.nome}.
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
        <Button onClick={enviar} carregando={pendente} disabled={!professor.email || (contaExistente !== null && !confirmado)}>
          <MailPlus /> {contaExistente ? "Vincular conta existente" : "Enviar convite"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
