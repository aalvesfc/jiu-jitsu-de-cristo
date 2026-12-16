import "server-only";

/** Arquivos aceitos nos documentos privados (alunos e professores). */
export const TIPOS_PERMITIDOS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const TAMANHO_MAXIMO = 10 * 1024 * 1024;

/** Fotos de iPhone, aceitas só na importação financeira (a IA lê; o navegador baixa). */
export const TIPOS_HEIC: Record<string, string> = { "image/heic": "heic", "image/heif": "heif" };
const MARCAS_HEIF = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1", "heif"];

/** Confere a assinatura do arquivo (não confia só no tipo enviado pelo navegador). */
async function assinaturaConfere(arquivo: File, mime: string): Promise<boolean> {
  const b = new Uint8Array(await arquivo.slice(0, 12).arrayBuffer());
  const h = (...x: number[]) => x.every((v, i) => b[i] === v);
  if (mime === "application/pdf") return h(0x25, 0x50, 0x44, 0x46);
  if (mime === "image/jpeg") return h(0xff, 0xd8, 0xff);
  if (mime === "image/png") return h(0x89, 0x50, 0x4e, 0x47);
  if (mime === "image/heic" || mime === "image/heif") {
    const tipo = String.fromCharCode(...b.slice(4, 8));
    const marca = String.fromCharCode(...b.slice(8, 12));
    return tipo === "ftyp" && MARCAS_HEIF.includes(marca);
  }
  if (mime === "image/webp") return h(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  return false;
}

export async function validarArquivo(arquivo: FormDataEntryValue | null, apenasImagem = false, aceitarHeic = false): Promise<string | File> {
  if (!(arquivo instanceof File) || arquivo.size === 0) return "Selecione um arquivo.";
  if (arquivo.size > TAMANHO_MAXIMO) return "O arquivo deve ter no máximo 10 MB.";
  const ext = TIPOS_PERMITIDOS[arquivo.type] ?? (aceitarHeic ? TIPOS_HEIC[arquivo.type] : undefined);
  if (!ext || (apenasImagem && arquivo.type === "application/pdf")) {
    if (aceitarHeic) return "Formatos aceitos: PDF, JPG, PNG, WEBP, HEIC ou HEIF.";
    return apenasImagem ? "Envie uma imagem JPG, PNG ou WEBP." : "Formatos aceitos: PDF, JPG, PNG ou WEBP.";
  }
  if (!(await assinaturaConfere(arquivo, arquivo.type))) return "O conteúdo do arquivo não corresponde ao formato.";
  return arquivo;
}
