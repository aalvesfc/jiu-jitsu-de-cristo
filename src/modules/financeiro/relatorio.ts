import "server-only";
import path from "node:path";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import sharp from "sharp";
import { logoOficialDisponivel } from "@/components/marca/logo-servidor";
import { formatarDataBr, formatarDataHora } from "@/lib/validacao/idade";
import { centavosDoBanco, formatarReais } from "./dinheiro";

/**
 * Prestação de contas em PDF: fundo branco, detalhes em preto e dourado,
 * próprio para enviar no WhatsApp e imprimir. Não contém observações internas,
 * comprovantes, documentos, telefones ou dados bancários.
 */

export type DadosRelatorio = {
  resumo: { saldo_anterior: string | number; entradas: string | number; saidas: string | number; saldo_final: string | number };
  inicio: string | null;
  entradas: { data: string; descricao: string; valor: string | number; nome: string | null }[];
  saidas: { data: string; descricao: string; valor: string | number; nome: string | null }[];
};

const PRETO: [number, number, number] = [5, 5, 5];
const DOURADO: [number, number, number] = [212, 160, 55];
const BRONZE: [number, number, number] = [153, 101, 21];
const CINZA: [number, number, number] = [110, 110, 110];

// A fonte padrão do PDF não tem o sinal de menos tipográfico.
const reais = (v: string | number) => formatarReais(centavosDoBanco(v)).replace("−", "-");

let logoCache: { dados: string; largura: number; altura: number } | null | undefined;

async function logoPng() {
  if (logoCache !== undefined) return logoCache;
  try {
    if (!logoOficialDisponivel()) return (logoCache = null);
    const { data, info } = await sharp(path.join(process.cwd(), "public", "brand", "LOGO.webp"))
      .resize({ width: 240, withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer({ resolveWithObject: true });
    logoCache = { dados: `data:image/png;base64,${data.toString("base64")}`, largura: info.width, altura: info.height };
  } catch {
    logoCache = null;
  }
  return logoCache;
}

export async function gerarPrestacaoContas(
  dados: DadosRelatorio,
  meta: { de: string | null; ate: string; incluirNomes: boolean; geradoEm?: Date },
): Promise<ArrayBuffer> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const margem = 14;
  const emissao = formatarDataHora((meta.geradoEm ?? new Date()).toISOString());
  const inicio = meta.de ?? dados.inicio;
  const periodo = meta.de
    ? `${formatarDataBr(meta.de)} a ${formatarDataBr(meta.ate)}`
    : inicio
      ? `Todo o período (${formatarDataBr(inicio)} a ${formatarDataBr(meta.ate)})`
      : `Todo o período (até ${formatarDataBr(meta.ate)})`;

  // Cabeçalho
  let y = margem;
  const logo = await logoPng();
  let xTexto = margem;
  if (logo) {
    const h = 20;
    const w = (logo.largura / logo.altura) * h;
    doc.addImage(logo.dados, "PNG", margem, y, w, h);
    xTexto = margem + w + 5;
  }
  doc.setTextColor(...PRETO);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("CJJ — Jiu-Jitsu de Cristo", xTexto, y + 5);
  doc.setFontSize(18);
  doc.text("Prestação de contas", xTexto, y + 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...CINZA);
  doc.text(`Período: ${periodo}`, xTexto, y + 18.5);
  doc.text(`Emitido em ${emissao}`, largura - margem, y + 5, { align: "right" });
  y += 24;
  doc.setFillColor(...DOURADO);
  doc.rect(margem, y, largura - margem * 2, 0.8, "F");
  y += 7;

  // Resumo
  const caixas: [string, string, boolean][] = [
    ["Saldo anterior ao período", reais(dados.resumo.saldo_anterior), false],
    ["Entradas no período", reais(dados.resumo.entradas), false],
    ["Saídas no período", reais(dados.resumo.saidas), false],
    ["Saldo final", reais(dados.resumo.saldo_final), true],
  ];
  const gap = 3;
  const wCaixa = (largura - margem * 2 - gap * 3) / 4;
  caixas.forEach(([rotulo, valor, destaque], i) => {
    const x = margem + i * (wCaixa + gap);
    if (destaque) {
      doc.setFillColor(...PRETO);
      doc.roundedRect(x, y, wCaixa, 20, 2, 2, "F");
    } else {
      doc.setDrawColor(...DOURADO);
      doc.setLineWidth(0.3);
      doc.roundedRect(x, y, wCaixa, 20, 2, 2, "S");
    }
    doc.setFontSize(7.5);
    doc.setTextColor(...(destaque ? DOURADO : CINZA));
    doc.text(rotulo.toUpperCase(), x + 3, y + 6, { maxWidth: wCaixa - 6 });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...(destaque ? ([242, 237, 229] as [number, number, number]) : PRETO));
    doc.text(valor, x + 3, y + 15.5);
    doc.setFont("helvetica", "normal");
  });
  y += 28;

  const estiloTabela = {
    theme: "plain" as const,
    margin: { left: margem, right: margem, bottom: 18 },
    styles: { font: "helvetica", fontSize: 9, cellPadding: 2.2, textColor: PRETO, lineColor: [225, 225, 225] as [number, number, number] },
    headStyles: { fontStyle: "bold" as const, textColor: BRONZE, fontSize: 8, lineWidth: { bottom: 0.4 }, lineColor: DOURADO },
    bodyStyles: { lineWidth: { bottom: 0.1 } },
    footStyles: { fontStyle: "bold" as const, textColor: PRETO, lineWidth: { top: 0.4 }, lineColor: DOURADO },
    // Coluna de valor alinhada à direita no cabeçalho, no corpo e no total.
    didParseCell: (c: { cell: { styles: { halign: string } }; column: { index: number }; table: { columns: unknown[] } }) => {
      if (c.column.index === c.table.columns.length - 1) c.cell.styles.halign = "right";
    },
  };

  function titulo(texto: string) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...PRETO);
    doc.text(texto, margem, y);
    doc.setFont("helvetica", "normal");
    y += 2;
  }

  // Entradas
  titulo("Relação de entradas");
  const colEntradas = meta.incluirNomes ? ["Data", "Nome", "Descrição", "Valor"] : ["Data", "Descrição", "Valor"];
  autoTable(doc, {
    ...estiloTabela,
    startY: y,
    head: [colEntradas],
    body: dados.entradas.length
      ? dados.entradas.map((e) =>
          meta.incluirNomes
            ? [formatarDataBr(e.data), e.nome ?? "—", e.descricao, reais(e.valor)]
            : [formatarDataBr(e.data), e.descricao, reais(e.valor)],
        )
      : [[{ content: "Nenhuma entrada no período.", colSpan: colEntradas.length, styles: { textColor: CINZA } }]],
    foot: [[{ content: "Total de entradas", colSpan: colEntradas.length - 1 }, reais(dados.resumo.entradas)]],
    columnStyles: { 0: { cellWidth: 22 }, [colEntradas.length - 1]: { halign: "right", cellWidth: 30 } },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  if (y > altura - 40) {
    doc.addPage();
    y = margem + 4;
  }

  // Saídas
  titulo("Relação de saídas");
  autoTable(doc, {
    ...estiloTabela,
    startY: y,
    head: [["Data", "Descrição", "Destinatário", "Valor"]],
    body: dados.saidas.length
      ? dados.saidas.map((s) => [formatarDataBr(s.data), s.descricao, s.nome ?? "—", reais(s.valor)])
      : [[{ content: "Nenhuma saída no período.", colSpan: 4, styles: { textColor: CINZA } }]],
    foot: [[{ content: "Total de saídas", colSpan: 3 }, reais(dados.resumo.saidas)]],
    columnStyles: { 0: { cellWidth: 22 }, 3: { halign: "right", cellWidth: 30 } },
  });

  // Rodapé em todas as páginas
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFillColor(...DOURADO);
    doc.rect(margem, altura - 13, largura - margem * 2, 0.3, "F");
    doc.setFontSize(8);
    doc.setTextColor(...CINZA);
    doc.text("CJJ | Jiu-Jitsu de Cristo · Prestação de contas", margem, altura - 8);
    doc.text(`Página ${p} de ${total}`, largura - margem, altura - 8, { align: "right" });
  }

  return doc.output("arraybuffer");
}
