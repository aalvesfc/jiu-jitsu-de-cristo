"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";

const EVENTO_INICIO = "cjj:navegacao-inicio";
/** Só aparece se a troca de tela demorar mais que isso (evita piscar). */
const ATRASO_MS = 120;
/** Nenhuma navegação deixa a barra presa: some sozinha depois disso. */
const LIMITE_MS = 15000;

/** Avisa a barra de que uma navegação por código (router.push/replace) começou. */
export function iniciarCarregamento() {
  window.dispatchEvent(new Event(EVENTO_INICIO));
}

function urlSemHash(url: URL) {
  return url.pathname + url.search;
}

/** O clique leva a outra tela do próprio sistema, na mesma aba? */
function ehNavegacaoInterna(e: MouseEvent): boolean {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const alvo = e.target instanceof Element ? e.target.closest("a") : null;
  if (!alvo || !alvo.href || alvo.hasAttribute("download")) return false;
  const destinoJanela = alvo.getAttribute("target");
  if (destinoJanela && destinoJanela !== "_self") return false;
  const destino = new URL(alvo.href, window.location.href);
  if (destino.origin !== window.location.origin) return false;
  return urlSemHash(destino) !== urlSemHash(new URL(window.location.href));
}

type Fase = "parado" | "carregando" | "concluindo";

function Barra() {
  const caminho = usePathname();
  const params = useSearchParams();
  const chave = `${caminho}?${params.toString()}`;
  const [fase, setFaseEstado] = React.useState<Fase>("parado");
  const faseAtual = React.useRef<Fase>("parado");
  const temporizadores = React.useRef<number[]>([]);

  const setFase = React.useCallback((nova: Fase) => {
    faseAtual.current = nova;
    setFaseEstado(nova);
  }, []);

  const limpar = React.useCallback(() => {
    temporizadores.current.forEach((t) => window.clearTimeout(t));
    temporizadores.current = [];
  }, []);

  const concluir = React.useCallback(() => {
    limpar();
    if (faseAtual.current !== "carregando") {
      if (faseAtual.current !== "parado") setFase("parado");
      return;
    }
    setFase("concluindo");
    temporizadores.current.push(window.setTimeout(() => setFase("parado"), 350));
  }, [limpar, setFase]);

  const iniciar = React.useCallback(() => {
    limpar();
    temporizadores.current.push(
      window.setTimeout(() => setFase("carregando"), ATRASO_MS),
      window.setTimeout(concluir, LIMITE_MS),
    );
  }, [limpar, setFase, concluir]);

  React.useEffect(() => {
    const aoClicar = (e: MouseEvent) => {
      if (ehNavegacaoInterna(e)) iniciar();
    };
    document.addEventListener("click", aoClicar, true);
    window.addEventListener(EVENTO_INICIO, iniciar);
    return () => {
      document.removeEventListener("click", aoClicar, true);
      window.removeEventListener(EVENTO_INICIO, iniciar);
      limpar();
    };
  }, [iniciar, limpar]);

  // A URL mudou: a navegação terminou (ou a tela de carregamento da rota assumiu).
  React.useEffect(() => {
    concluir();
  }, [chave, concluir]);

  return (
    <div
      aria-hidden
      data-barra-navegacao={fase}
      className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[100] h-[3px]"
    >
      <div
        className="h-full bg-primary"
        style={{
          width: fase === "parado" ? "0%" : fase === "carregando" ? "85%" : "100%",
          opacity: fase === "parado" ? 0 : 1,
          transition:
            fase === "carregando"
              ? "width 8s cubic-bezier(0.1, 0.7, 0.2, 1), opacity 150ms"
              : fase === "concluindo"
                ? "width 200ms ease-out, opacity 300ms 150ms"
                : "none",
        }}
      />
    </div>
  );
}

/** Barra dourada no topo durante a troca de telas, em todo o sistema. */
export function BarraNavegacao() {
  return (
    <React.Suspense fallback={null}>
      <Barra />
    </React.Suspense>
  );
}
