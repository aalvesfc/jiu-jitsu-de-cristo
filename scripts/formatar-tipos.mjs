// Formata o arquivo de tipos gerado pelo Supabase usando o TypeScript já
// instalado no projeto (a CLI entrega o arquivo local sem formatação).
import fs from "node:fs";
import ts from "typescript";

const arquivo = process.argv[2] ?? "src/lib/supabase/database.types.ts";
const fonte = ts.createSourceFile("t.ts", fs.readFileSync(arquivo, "utf8"), ts.ScriptTarget.Latest, true);
const saida = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed }).printFile(fonte);
fs.writeFileSync(arquivo, saida.replace(/^( {4})+/gm, (m) => "  ".repeat(m.length / 4)));
