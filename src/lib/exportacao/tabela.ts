import "server-only";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatarDataHora } from "@/lib/validacao/idade";

/**
 * Geração de planilhas e relatórios a partir de uma lista de colunas.
 * Usada pelas exportações de alunos e de professores.
 */
export type ColunaExportacao<T> = { titulo: string; largura: number; valor: (l: T) => string | number };

/** Evita injeção de fórmula ao abrir o CSV no Excel/Sheets. */
export function celulaSegura(v: string | number): string {
  const s = String(v);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function gerarCsvTabela<T>(cols: ColunaExportacao<T>[], linhas: T[]): string {
  const esc = (v: string | number) => {
    const s = celulaSegura(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const corpo = [cols.map((c) => esc(c.titulo)).join(";"), ...linhas.map((l) => cols.map((c) => esc(c.valor(l))).join(";"))];
  // BOM + ponto e vírgula: abre corretamente no Excel em pt-BR.
  return `﻿${corpo.join("\r\n")}\r\n`;
}

export async function gerarXlsxTabela<T>(
  cols: ColunaExportacao<T>[],
  linhas: T[],
  meta: { titulo: string; aba: string },
): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "CJJ | Jiu-Jitsu de Cristo";
  wb.created = new Date();
  const ws = wb.addWorksheet(meta.aba, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.titulo, width: c.largura }));
  for (const l of linhas) ws.addRow(cols.map((c) => c.valor(l)));
  const cab = ws.getRow(1);
  cab.font = { bold: true, color: { argb: "FFF2EDE5" } };
  cab.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF050505" } };
  cab.alignment = { vertical: "middle" };
  cab.height = 20;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  wb.title = meta.titulo;
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export function gerarPdfTabela<T>(
  cols: ColunaExportacao<T>[],
  linhas: T[],
  meta: { academia: string; relatorio: string; filtros: string; geradoPor: string; unidade: string; compacto?: boolean },
): ArrayBuffer {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const agora = formatarDataHora(new Date().toISOString());

  // Paleta oficial: preto absoluto, branco perolado e um filete dourado metálico.
  const cabecalho = () => {
    doc.setFillColor(5, 5, 5);
    doc.rect(0, 0, largura, 18, "F");
    doc.setFillColor(212, 160, 55);
    doc.rect(0, 18, largura, 0.8, "F");
    doc.setTextColor(242, 237, 229);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(meta.academia.toUpperCase(), 12, 11.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(meta.relatorio, largura - 12, 11.5, { align: "right" });
  };

  cabecalho();
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(9);
  doc.text(`Filtros: ${meta.filtros}`, 12, 25, { maxWidth: largura - 24 });
  doc.text(`Total: ${linhas.length} ${meta.unidade} · Gerado em ${agora} por ${meta.geradoPor}`, 12, 30);

  autoTable(doc, {
    startY: 34,
    margin: { top: 24, left: 12, right: 12, bottom: 14 },
    head: [cols.map((c) => c.titulo)],
    body: linhas.map((l) => cols.map((c) => String(c.valor(l)))),
    styles: {
      font: "helvetica",
      fontSize: meta.compacto ? 7 : 8.5,
      cellPadding: 1.8,
      textColor: [20, 20, 20],
      lineColor: [225, 220, 210],
      lineWidth: 0.1,
    },
    headStyles: { fillColor: [5, 5, 5], textColor: [242, 237, 229], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [247, 244, 238] },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) cabecalho();
      doc.setFontSize(8);
      doc.setTextColor(110, 110, 110);
      doc.text("Documento interno. Contém dados pessoais protegidos pela LGPD. Não compartilhe.", 12, altura - 6);
      doc.text(`Página ${d.pageNumber}`, largura - 12, altura - 6, { align: "right" });
    },
  });
  return doc.output("arraybuffer");
}
