"use client";

import * as React from "react";
import { Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { useDebounce, useUrlParams } from "@/lib/hooks/use-url-params";
import { dataBrParaISO, formatarDataBr, hojeISO, mascararData } from "@/lib/validacao/idade";
import { FORMAS_SAIDA } from "../constantes";

const CHAVES_FILTRO = ["de", "ate", "forma", "comprovante", "canceladas"] as const;

/** Períodos rápidos, calculados no fuso de Brasília. */
function periodo(chave: string): { de: string; ate: string } | null {
  const hoje = hojeISO();
  const [a, m] = hoje.split("-").map(Number);
  const iso = (ano: number, mes: number, dia: number) => new Date(Date.UTC(ano, mes - 1, dia)).toISOString().slice(0, 10);
  if (chave === "mes") return { de: iso(a, m, 1), ate: hoje };
  if (chave === "mes_passado") return { de: iso(a, m - 1, 1), ate: iso(a, m, 0) };
  if (chave === "30") {
    const d = new Date(Date.UTC(a, m - 1, Number(hoje.slice(8, 10)) - 29));
    return { de: d.toISOString().slice(0, 10), ate: hoje };
  }
  if (chave === "ano") return { de: iso(a, 1, 1), ate: hoje };
  return null;
}

export function BarraFiltrosFinanceiro({ totalFiltros }: { totalFiltros: number }) {
  const { params, definir, pendente } = useUrlParams();
  const [busca, setBusca] = React.useState(params.get("q") ?? "");
  const atrasada = useDebounce(busca, 350);
  const [aberto, setAberto] = React.useState(totalFiltros > 0);
  const primeira = React.useRef(true);

  React.useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    if ((params.get("q") ?? "") !== atrasada.trim()) definir({ q: atrasada.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dispara só quando a busca muda
  }, [atrasada]);

  const v = (k: string) => params.get(k) ?? "";
  const algum = CHAVES_FILTRO.some((k) => params.get(k)) || Boolean(params.get("q"));

  function limpar() {
    setBusca("");
    definir(Object.fromEntries([...CHAVES_FILTRO, "q"].map((k) => [k, null])));
  }

  const presetAtual = ["mes", "mes_passado", "30", "ano"].find((k) => {
    const p = periodo(k);
    return p && p.de === v("de") && p.ate === v("ate");
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por contribuinte, destinatário ou descrição"
            aria-label="Buscar movimentações"
            className="pr-9 pl-9"
            enterKeyHint="search"
          />
          {pendente && (
            <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Atualizando" />
          )}
        </div>
        <Button
          type="button"
          variant={aberto ? "secondary" : "outline"}
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          aria-controls="painel-filtros-financeiro"
        >
          <SlidersHorizontal />
          <span className="hidden sm:inline">Filtros</span>
          {totalFiltros > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground">{totalFiltros}</span>
          )}
        </Button>
        {algum && (
          <Button type="button" variant="ghost" onClick={limpar} className="hidden sm:inline-flex">
            <X /> Limpar
          </Button>
        )}
      </div>

      <div
        id="painel-filtros-financeiro"
        hidden={!aberto}
        className={cn("grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 md:grid-cols-3 xl:grid-cols-6", !aberto && "hidden")}
      >
        <Filtro rotulo="Período" id="ff-periodo">
          <NativeSelect
            id="ff-periodo"
            value={presetAtual ?? (v("de") || v("ate") ? "personalizado" : "")}
            onChange={(e) => {
              const p = periodo(e.target.value);
              if (p) definir(p);
              else if (e.target.value === "") definir({ de: null, ate: null });
            }}
          >
            <option value="">Todo o período</option>
            <option value="mes">Este mês</option>
            <option value="mes_passado">Mês passado</option>
            <option value="30">Últimos 30 dias</option>
            <option value="ano">Este ano</option>
            <option value="personalizado" disabled>
              Personalizado
            </option>
          </NativeSelect>
        </Filtro>
        <CampoData rotulo="De" id="ff-de" valor={v("de")} aoMudar={(iso) => definir({ de: iso })} />
        <CampoData rotulo="Até" id="ff-ate" valor={v("ate")} aoMudar={(iso) => definir({ ate: iso })} />
        <Filtro rotulo="Forma" id="ff-forma">
          <NativeSelect id="ff-forma" value={v("forma")} onChange={(e) => definir({ forma: e.target.value })}>
            <option value="">Todas</option>
            {FORMAS_SAIDA.map((f) => (
              <option key={f.valor} value={f.valor}>
                {f.rotulo}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Comprovante" id="ff-comprovante">
          <NativeSelect id="ff-comprovante" value={v("comprovante")} onChange={(e) => definir({ comprovante: e.target.value })}>
            <option value="">Todos</option>
            <option value="sim">Com comprovante</option>
            <option value="nao">Sem comprovante</option>
          </NativeSelect>
        </Filtro>
        <div className="flex items-end pb-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={v("canceladas") === "1"} onCheckedChange={(c) => definir({ canceladas: c === true ? "1" : null })} />
            Mostrar canceladas
          </label>
        </div>
        <div className="col-span-2 flex items-end md:col-span-3 xl:col-span-6 xl:justify-end">
          <Button type="button" variant="ghost" className="w-full xl:w-auto" onClick={limpar} disabled={!algum}>
            <X /> Limpar filtros
          </Button>
        </div>
      </div>
    </div>
  );
}

function CampoData({ rotulo, id, valor, aoMudar }: { rotulo: string; id: string; valor: string; aoMudar: (iso: string | null) => void }) {
  const [texto, setTexto] = React.useState(valor ? formatarDataBr(valor) : "");
  const [anterior, setAnterior] = React.useState(valor);
  // Acompanha mudanças vindas da URL (limpar filtros, períodos rápidos).
  if (valor !== anterior) {
    setAnterior(valor);
    setTexto(valor ? formatarDataBr(valor) : "");
  }
  return (
    <Filtro rotulo={rotulo} id={id}>
      <Input
        id={id}
        inputMode="numeric"
        placeholder="DD/MM/AAAA"
        value={texto}
        onChange={(e) => {
          const t = mascararData(e.target.value);
          setTexto(t);
          if (t === "") aoMudar(null);
          else {
            const iso = dataBrParaISO(t);
            if (iso) aoMudar(iso);
          }
        }}
      />
    </Filtro>
  );
}

function Filtro({ rotulo, id, children }: { rotulo: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {rotulo}
      </Label>
      {children}
    </div>
  );
}
