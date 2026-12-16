"use client";

import * as React from "react";
import { Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useDebounce, useUrlParams } from "@/lib/hooks/use-url-params";
import { CANAIS, ORIGENS, ROTULO_SITUACAO, SEXOS, SITUACOES } from "../../constantes";

const CHAVES_FILTRO = ["situacao", "faixa", "idade_min", "idade_max", "sexo", "de", "ate", "origem", "canal", "menor"] as const;

export function BarraFiltros({
  faixas,
  totalFiltros,
}: {
  faixas: { id: string; nome: string; categoria: string }[];
  totalFiltros: number;
}) {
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

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, CPF, WhatsApp, e-mail ou matrícula"
            aria-label="Buscar alunos"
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
          aria-controls="painel-filtros"
        >
          <SlidersHorizontal />
          <span className="hidden sm:inline">Filtros</span>
          {totalFiltros > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground">
              {totalFiltros}
            </span>
          )}
        </Button>
        {algum && (
          <Button type="button" variant="ghost" onClick={limpar} className="hidden sm:inline-flex">
            <X /> Limpar
          </Button>
        )}
      </div>

      <div
        id="painel-filtros"
        hidden={!aberto}
        className={cn("grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 md:grid-cols-4 xl:grid-cols-5", !aberto && "hidden")}
      >
        <Filtro rotulo="Situação" id="f-situacao">
          <NativeSelect id="f-situacao" value={v("situacao")} onChange={(e) => definir({ situacao: e.target.value })}>
            <option value="">Todas (exceto arquivados)</option>
            {SITUACOES.map((s) => (
              <option key={s} value={s}>
                {ROTULO_SITUACAO[s]}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Faixa" id="f-faixa">
          <NativeSelect id="f-faixa" value={v("faixa")} onChange={(e) => definir({ faixa: e.target.value })}>
            <option value="">Todas</option>
            <optgroup label="Adultas">
              {faixas.filter((f) => f.categoria === "adulta").map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </optgroup>
            <optgroup label="Infantis">
              {faixas.filter((f) => f.categoria === "infantil").map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </optgroup>
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Idade" id="f-idade-min">
          <div className="flex items-center gap-2" key={`${v("idade_min")}-${v("idade_max")}`}>
            <Input
              id="f-idade-min"
              inputMode="numeric"
              placeholder="De"
              aria-label="Idade mínima"
              defaultValue={v("idade_min")}
              onBlur={(e) => definir({ idade_min: e.target.value.replace(/\D/g, "") })}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
            <Input
              inputMode="numeric"
              placeholder="Até"
              aria-label="Idade máxima"
              defaultValue={v("idade_max")}
              onBlur={(e) => definir({ idade_max: e.target.value.replace(/\D/g, "") })}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
          </div>
        </Filtro>
        <Filtro rotulo="Menor ou maior" id="f-menor">
          <NativeSelect id="f-menor" value={v("menor")} onChange={(e) => definir({ menor: e.target.value })}>
            <option value="">Todos</option>
            <option value="sim">Menores de idade</option>
            <option value="nao">Maiores de idade</option>
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Sexo" id="f-sexo">
          <NativeSelect id="f-sexo" value={v("sexo")} onChange={(e) => definir({ sexo: e.target.value })}>
            <option value="">Todos</option>
            {SEXOS.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.rotulo}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Cadastro a partir de" id="f-de">
          <Input id="f-de" type="date" value={v("de")} onChange={(e) => definir({ de: e.target.value })} />
        </Filtro>
        <Filtro rotulo="Cadastro até" id="f-ate">
          <Input id="f-ate" type="date" value={v("ate")} onChange={(e) => definir({ ate: e.target.value })} />
        </Filtro>
        <Filtro rotulo="Como conheceu" id="f-origem">
          <NativeSelect id="f-origem" value={v("origem")} onChange={(e) => definir({ origem: e.target.value })}>
            <option value="">Todas</option>
            {ORIGENS.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.rotulo}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Origem do cadastro" id="f-canal">
          <NativeSelect id="f-canal" value={v("canal")} onChange={(e) => definir({ canal: e.target.value })}>
            <option value="">Todas</option>
            {CANAIS.map((c) => (
              <option key={c.valor} value={c.valor}>
                {c.rotulo}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <div className="col-span-2 flex items-end md:col-span-1">
          <Button type="button" variant="ghost" className="w-full" onClick={limpar} disabled={!algum}>
            <X /> Limpar filtros
          </Button>
        </div>
      </div>
    </div>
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
