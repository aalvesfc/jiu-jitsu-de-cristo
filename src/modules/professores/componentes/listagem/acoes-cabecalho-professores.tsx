"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { iniciarCarregamento } from "@/components/carregamento/barra-navegacao";
import { Download, FileSpreadsheet, FileText, FileType, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ModalProfessor } from "../modal-professor";

export function AcoesCabecalhoProfessores({ podeCriar, podeExportar }: { podeCriar: boolean; podeExportar: boolean }) {
  const router = useRouter();
  const [novo, setNovo] = React.useState(false);
  return (
    <>
      {podeExportar && <MenuExportar />}
      {podeCriar && (
        <Button onClick={() => setNovo(true)}>
          <Plus /> Novo professor
        </Button>
      )}
      <ModalProfessor
        aberto={novo}
        professorId={null}
        aoFechar={() => setNovo(false)}
        aoSalvar={(id) => {
          iniciarCarregamento();
          router.push(`/admin/professores/${id}`);
        }}
      />
    </>
  );
}

function MenuExportar() {
  const params = useSearchParams();
  function url(formato: string) {
    const p = new URLSearchParams(params.toString());
    p.delete("pagina");
    p.delete("por");
    p.set("formato", formato);
    return `/api/professores/exportar?${p.toString()}`;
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
