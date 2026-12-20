// Baixa TODOS os arquivos de TODOS os buckets do Storage para uma pasta local.
// Usado pelo backup diário (.github/workflows/backup.yml); também roda na mão.
//
// Uso: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/backup-arquivos.mjs <pasta-destino>
//
// Só lê: nunca envia, move nem apaga nada no Storage.
import fs from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const chave = process.env.SUPABASE_SECRET_KEY;
const destino = process.argv[2];
if (!url || !chave || !destino) {
  console.error("Uso: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/backup-arquivos.mjs <pasta-destino>");
  process.exit(2);
}

const supabase = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
const PAGINA = 1000;

/** Lista recursivamente os arquivos de um bucket (pastas não têm `id`). */
async function listar(bucket, prefixo = "") {
  const arquivos = [];
  for (let offset = 0; ; offset += PAGINA) {
    const { data, error } = await supabase.storage.from(bucket).list(prefixo, { limit: PAGINA, offset });
    if (error) throw new Error(`listar ${bucket}/${prefixo}: ${error.message}`);
    for (const item of data) {
      const caminho = prefixo ? `${prefixo}/${item.name}` : item.name;
      if (item.id) arquivos.push(caminho);
      else arquivos.push(...(await listar(bucket, caminho)));
    }
    if (data.length < PAGINA) break;
  }
  return arquivos;
}

const { data: buckets, error } = await supabase.storage.listBuckets();
if (error) throw new Error(`listar buckets: ${error.message}`);

let total = 0;
let bytes = 0;
const falhas = [];
for (const bucket of buckets) {
  const arquivos = await listar(bucket.name);
  for (const caminho of arquivos) {
    const { data, error: erro } = await supabase.storage.from(bucket.name).download(caminho);
    if (erro || !data) {
      falhas.push(`${bucket.name}/${caminho}`);
      continue;
    }
    const alvo = path.join(destino, bucket.name, ...caminho.split("/"));
    await fs.mkdir(path.dirname(alvo), { recursive: true });
    const conteudo = Buffer.from(await data.arrayBuffer());
    await fs.writeFile(alvo, conteudo);
    total += 1;
    bytes += conteudo.length;
  }
  console.log(`${bucket.name}: ${arquivos.length} arquivo(s)`);
}

console.log(`Total: ${total} arquivo(s), ${(bytes / 1024 / 1024).toFixed(1)} MB`);
if (falhas.length) {
  // Falha parcial derruba o backup: melhor um alarme do que uma cópia incompleta silenciosa.
  console.error(`Falharam ${falhas.length} arquivo(s):\n${falhas.join("\n")}`);
  process.exit(1);
}
