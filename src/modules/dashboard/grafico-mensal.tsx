"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function rotuloMes(m: string) {
  const [ano, mes] = m.split("-");
  return `${MESES[Number(mes) - 1]}/${ano.slice(2)}`;
}

/** Série única (cadastros por mês): um tom neutro, sem legenda, tooltip por barra. */
export function GraficoMensal({ dados, className }: { dados: { mes: string; total: number }[]; className?: string }) {
  const linhas = dados.map((d) => ({ ...d, rotulo: rotuloMes(d.mes) }));
  return (
    <div className={cn("flex h-64 flex-col", className)}>
      <div className="min-h-0 w-full flex-1" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={linhas} margin={{ top: 8, right: 4, left: -20, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="rotulo" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} interval="preserveStartEnd" />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} width={40} />
            <Tooltip
              cursor={{ fill: "var(--muted)" }}
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                color: "var(--popover-foreground)",
                fontSize: 12,
              }}
              labelStyle={{ color: "var(--muted-foreground)" }}
              formatter={(v) => [`${v} cadastro(s)`, ""]}
              separator=""
            />
            <Bar dataKey="total" fill="var(--grafico-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Tabela dentro de uma div: uma tabela não encolhe para 1px e faria a página rolar para o lado. */}
      <div className="sr-only">
      <table>
        <caption>Cadastros por mês nos últimos 12 meses</caption>
        <thead>
          <tr>
            <th>Mês</th>
            <th>Cadastros</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.mes}>
              <td>{l.rotulo}</td>
              <td>{l.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
