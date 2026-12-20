"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import { formatarReais } from "@/modules/financeiro/dinheiro";
import type { MesFinanceiro } from "./financeiro-mensal";
import { rotuloMes } from "./grafico-mensal";

const SERIES = [
  { chave: "entradas", nome: "Entradas", cor: "var(--sucesso)" },
  { chave: "saidas", nome: "Saídas", cor: "var(--destructive)" },
  { chave: "saldo", nome: "Saldo acumulado", cor: "var(--grafico-1)" },
] as const;

const NOMES: Record<string, string> = Object.fromEntries(
  SERIES.map((s) => [s.chave, s.nome]),
);

/** Eixo compacto em reais: 1,2 mil / 15 mil. */
function eixoReais(centavos: number) {
  const reais = centavos / 100;
  if (Math.abs(reais) >= 1000)
    return `${(reais / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return reais.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
}

/**
 * Entradas e saídas por mês (barras) e saldo acumulado ao fim de cada mês
 * (linha), tudo no mesmo eixo em reais.
 */
export function GraficoFinanceiro({ dados, className }: { dados: MesFinanceiro[]; className?: string }) {
  const linhas = dados.map((d) => ({ ...d, rotulo: rotuloMes(d.mes) }));
  return (
    <div className={cn("flex h-64 flex-col", className)}>
      <ul
        // Legenda embaixo do gráfico (order-last no flex; é só visual, a tabela acessível nomeia as séries).
        className="order-last mt-3 flex shrink-0 flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground"
        aria-hidden
      >
        {SERIES.map((s) => (
          <li key={s.chave} className="flex items-center gap-1.5">
            <span
              className={
                s.chave === "saldo"
                  ? "h-0.5 w-4 rounded-full"
                  : "size-2.5 rounded-full"
              }
              style={{ background: s.cor }}
            />
            {s.nome}
          </li>
        ))}
      </ul>
      <div className="min-h-0 w-full flex-1" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={linhas}
            margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
            barCategoryGap="24%"
            barGap={2}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="rotulo"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              interval="preserveStartEnd"
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              width={52}
              tickFormatter={eixoReais}
            />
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
              itemStyle={{ color: "var(--popover-foreground)" }}
              formatter={(v, nome) => [
                formatarReais(Number(v)),
                NOMES[String(nome)] ?? String(nome),
              ]}
            />
            <Bar
              dataKey="entradas"
              name="entradas"
              fill="var(--sucesso)"
              radius={[4, 4, 0, 0]}
              maxBarSize={18}
            />
            <Bar
              dataKey="saidas"
              name="saidas"
              fill="var(--destructive)"
              radius={[4, 4, 0, 0]}
              maxBarSize={18}
            />
            <Line
              dataKey="saldo"
              name="saldo"
              type="linear"
              isAnimationActive={false}
              stroke="var(--grafico-1)"
              strokeWidth={2}
              dot={{
                r: 3,
                fill: "var(--grafico-1)",
                stroke: "var(--card)",
                strokeWidth: 2,
              }}
              activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        <table>
          <caption>
            Entradas, saídas e saldo acumulado por mês nos últimos 12 meses
          </caption>
          <thead>
            <tr>
              <th>Mês</th>
              <th>Entradas</th>
              <th>Saídas</th>
              <th>Saldo acumulado</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.mes}>
                <td>{l.rotulo}</td>
                <td>{formatarReais(l.entradas)}</td>
                <td>{formatarReais(l.saidas)}</td>
                <td>{formatarReais(l.saldo)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
