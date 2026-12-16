/**
 * Ajuste de arquivos no navegador antes do envio.
 *
 * Na Vercel cada requisição aceita no máximo 4,5 MB. Fotos maiores que o
 * limite (comprovante fotografado com o celular, por exemplo) são reduzidas
 * aqui mesmo, para JPEG de até 2560 px; PDFs e outros arquivos acima do limite
 * são recusados com uma mensagem clara, em vez de um erro genérico do servidor.
 */
export const LIMITE_ENVIO = 4 * 1024 * 1024;
const LADO_MAXIMO = 2560;

export type ArquivoPreparado = { ok: true; arquivo: File } | { ok: false; erro: string };

function megas(bytes: number) {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

async function reduzirImagem(arquivo: File): Promise<File | null> {
  try {
    const imagem = await createImageBitmap(arquivo);
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(imagem.width * escala);
    canvas.height = Math.round(imagem.height * escala);
    const contexto = canvas.getContext("2d");
    if (!contexto) return null;
    // Fundo branco: PNG transparente não vira fundo preto no JPEG.
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    imagem.close();
    const blob = await new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, "image/jpeg", 0.85));
    if (!blob) return null;
    return new File([blob], `${arquivo.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
  } catch {
    return null;
  }
}

export async function prepararArquivoEnvio(arquivo: File, limite = LIMITE_ENVIO): Promise<ArquivoPreparado> {
  if (arquivo.size <= limite) return { ok: true, arquivo };
  if (/^image\/(jpeg|png|webp)$/.test(arquivo.type)) {
    const reduzido = await reduzirImagem(arquivo);
    if (reduzido && reduzido.size <= limite) return { ok: true, arquivo: reduzido };
  }
  return {
    ok: false,
    erro: `${arquivo.name} tem mais de ${megas(limite)}. Envie uma versão menor (foto mais leve ou PDF compactado).`,
  };
}
