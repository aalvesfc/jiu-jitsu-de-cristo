"use client";

import * as React from "react";
import { Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useDebounce, useUrlParams } from "@/lib/hooks/use-url-params";
import { ACESSOS, ROTULO_SITUACAO_PROFESSOR, SITUACOES_PROFESSOR, TIPOS_VINCULO, type FuncaoTecnicaRef, type ModalidadeRef } from "../../constantes";

const CHAVES_FILTRO = ["situacao", "funcao", "faixa", "graus", "vinculo", "modalidade", "acesso"] as const;

export function BarraFiltrosProfessores({
  faixas,
  funcoes,
  modalidades,
  totalFiltros,
}: {
  faixas: { id: string; nome: string; categoria: string; max_graus: number }[];
  funcoes: FuncaoTecnicaRef[];
  modalidades: ModalidadeRef[];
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
  const maxGraus = Math.max(0, ...faixas.map((f) => f.max_graus));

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
            placeholder="Buscar por nome, apelido, CPF, WhatsApp, e-mail ou código"
            aria-label="Buscar professores"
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
          aria-controls="painel-filtros-professores"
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
        id="painel-filtros-professores"
        hidden={!aberto}
        className={cn("grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 md:grid-cols-4", !aberto && "hidden")}
      >
        <Filtro rotulo="Função técnica" id="fp-funcao">
          <NativeSelect id="fp-funcao" value={v("funcao")} onChange={(e) => definir({ funcao: e.target.value })}>
            <option value="">Todas</option>
            {funcoes.map((f) => (
              <option key={f.codigo} value={f.codigo}>
                {f.nome}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Faixa" id="fp-faixa">
          <NativeSelect id="fp-faixa" value={v("faixa")} onChange={(e) => definir({ faixa: e.target.value })}>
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
        <Filtro rotulo="Graduação (graus)" id="fp-graus">
          <NativeSelect id="fp-graus" value={v("graus")} onChange={(e) => definir({ graus: e.target.value })}>
            <option value="">Todos</option>
            {Array.from({ length: maxGraus + 1 }).map((_, n) => (
              <option key={n} value={n}>
                {n === 0 ? "Sem grau" : `${n} grau${n === 1 ? "" : "s"}`}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Tipo de vínculo" id="fp-vinculo">
          <NativeSelect id="fp-vinculo" value={v("vinculo")} onChange={(e) => definir({ vinculo: e.target.value })}>
            <option value="">Todos</option>
            {TIPOS_VINCULO.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.rotulo}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Modalidade" id="fp-modalidade">
          <NativeSelect id="fp-modalidade" value={v("modalidade")} onChange={(e) => definir({ modalidade: e.target.value })}>
            <option value="">Todas</option>
            {modalidades.map((m) => (
              <option key={m.codigo} value={m.codigo}>
                {m.nome}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Situação" id="fp-situacao">
          <NativeSelect id="fp-situacao" value={v("situacao")} onChange={(e) => definir({ situacao: e.target.value })}>
            <option value="">Todas (exceto arquivados)</option>
            {SITUACOES_PROFESSOR.map((s) => (
              <option key={s} value={s}>
                {ROTULO_SITUACAO_PROFESSOR[s]}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <Filtro rotulo="Acesso ao sistema" id="fp-acesso">
          <NativeSelect id="fp-acesso" value={v("acesso")} onChange={(e) => definir({ acesso: e.target.value })}>
            <option value="">Todos</option>
            {ACESSOS.map((a) => (
              <option key={a.valor} value={a.valor}>
                {a.rotulo}
              </option>
            ))}
          </NativeSelect>
        </Filtro>
        <div className="flex items-end">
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
