"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { Check, Copy, Download, FileSpreadsheet, FileText, FileType, MessageCircle, Plus, Share2 } from "lucide-react";
import { toast } from "sonner";
import { iniciarCarregamento } from "@/components/carregamento/barra-navegacao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ModalAluno } from "../modal-aluno";

export function AcoesCabecalhoAlunos({
  linkCadastro,
  podeCriar,
  podeExportar,
  podeExportarSensivel,
}: {
  linkCadastro: string;
  podeCriar: boolean;
  podeExportar: boolean;
  podeExportarSensivel: boolean;
}) {
  const router = useRouter();
  const [novo, setNovo] = React.useState(false);
  const [compartilhar, setCompartilhar] = React.useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setCompartilhar(true)}>
        <Share2 /> <span className="hidden sm:inline">Compartilhar cadastro</span>
        <span className="sm:hidden">Compartilhar</span>
      </Button>
      {podeExportar && <MenuExportar sensivel={podeExportarSensivel} />}
      {podeCriar && (
        <Button onClick={() => setNovo(true)}>
          <Plus /> Novo aluno
        </Button>
      )}
      <ModalAluno
        aberto={novo}
        alunoId={null}
        aoFechar={() => setNovo(false)}
        aoSalvar={(id) => {
          iniciarCarregamento();
          router.push(`/admin/alunos/${id}`);
        }}
      />
      <ModalCompartilhar aberto={compartilhar} aoFechar={() => setCompartilhar(false)} link={linkCadastro} />
    </>
  );
}

function MenuExportar({ sensivel }: { sensivel: boolean }) {
  const params = useSearchParams();
  function url(formato: string, completo = false) {
    const p = new URLSearchParams(params.toString());
    p.delete("pagina");
    p.delete("por");
    p.set("formato", formato);
    if (completo) p.set("campos", "completo");
    return `/api/alunos/exportar?${p.toString()}`;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          <Download /> <span className="hidden sm:inline">Exportar</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <DropdownMenuLabel>Exporta com os filtros aplicados</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <a href={url("xlsx")} download>
            <FileSpreadsheet /> Excel (.xlsx)
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={url("csv")} download>
            <FileType /> CSV
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={url("pdf")} download>
            <FileText /> PDF
          </a>
        </DropdownMenuItem>
        {sensivel && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Com CPF, e-mail e endereço (auditado)</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <a href={url("xlsx", true)} download>
                <FileSpreadsheet /> Excel completo
              </a>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ModalCompartilhar({ aberto, aoFechar, link }: { aberto: boolean; aoFechar: () => void; link: string }) {
  const [qr, setQr] = React.useState<string | null>(null);
  const [copiado, setCopiado] = React.useState(false);

  React.useEffect(() => {
    if (!aberto) return;
    QRCode.toDataURL(link, { width: 640, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0b0b0b", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [aberto, link]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      toast.success("Link copiado.");
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast.error("Não foi possível copiar. Selecione o link manualmente.");
    }
  }

  const mensagem = `Faça seu cadastro no CJJ — Jiu-Jitsu de Cristo: ${link}`;
  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent tamanho="sm">
        <DialogHeader>
          <DialogTitle>Compartilhar cadastro</DialogTitle>
          <DialogDescription>Envie o link do formulário público ou mostre o QR Code.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="link-cadastro">Link público</Label>
            <div className="flex gap-2">
              <Input id="link-cadastro" readOnly value={link} onFocus={(e) => e.target.select()} />
              <Button variant="outline" size="icon" onClick={copiar} aria-label="Copiar link">
                {copiado ? <Check /> : <Copy />}
              </Button>
            </div>
          </div>
          <Button asChild variant="outline">
            <a href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle /> Compartilhar pelo WhatsApp
            </a>
          </Button>
          <div className="flex flex-col items-center gap-3 rounded-xl border bg-white p-4">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- imagem gerada localmente (data URL)
              <img src={qr} alt="QR Code do formulário de cadastro" className="size-52" />
            ) : (
              <div className="size-52 animate-pulse rounded-md bg-neutral-200" />
            )}
          </div>
          <Button asChild disabled={!qr}>
            <a href={qr ?? "#"} download="cjj-cadastro-qrcode.png">
              <Download /> Baixar QR Code
            </a>
          </Button>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
