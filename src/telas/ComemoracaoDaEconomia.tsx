/**
 * ===========================================================================
 * COMEMORAÇÃO DA ECONOMIA — "você atingiu 15 m de economia"
 * ===========================================================================
 *
 * Pedido do dono (2026-11-18): ao abrir o Encaixe, comemorar o quanto de
 * mídia o Optmize já economizou.
 *
 * O NÚMERO É O DE VERDADE. Sai do mesmo lugar do Relatório
 * (`/api/encaixe/relatorio`, servidor/encaixe-relatorio.js), somado desde o
 * primeiro encaixe: contorno contra quadrado. Número inventado é promessa que
 * a gráfica confere no rolo e não encontra.
 *
 * COMEMORA MARCOS, NÃO TODA ABERTURA. A tela abre dezenas de vezes por dia; a
 * festa só aparece quando o total passa um marco novo (`MARCOS`), e o último
 * marco comemorado fica guardado na máquina. Assim "15 m" aparece uma vez, e
 * a próxima é em 25 m.
 *
 * PARA VER SEM ESPERAR O MARCO: abra com `?comemorar=15` no endereço (o
 * número é em metros). Isso não grava nada.
 */

import { useEffect, useRef, useState } from "react";

const CHAVE_DO_MARCO = "optmize:marco-de-economia";

/** Em metros. Depois do último, um marco a cada 500 m. */
const MARCOS = [1, 5, 10, 15, 25, 50, 75, 100, 150, 200, 300, 500, 750, 1000];

function marcoAtingido(metros: number): number {
  if (metros < MARCOS[0]!) return 0;
  const ultimo = MARCOS[MARCOS.length - 1]!;
  if (metros >= ultimo) return ultimo + Math.floor((metros - ultimo) / 500) * 500;
  return [...MARCOS].reverse().find((m) => metros >= m) ?? 0;
}

const diaLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const metrosPorExtenso = (m: number, casas = 0) =>
  m.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

interface Festa {
  marco: number;
  /** O total de verdade, em metros. Na prévia (`?comemorar`), o próprio marco. */
  total: number;
  previa: boolean;
}

export function ComemoracaoDaEconomia() {
  const [festa, setFesta] = useState<Festa | null>(null);

  useEffect(() => {
    const pedido = Number(new URLSearchParams(window.location.search).get("comemorar"));
    if (pedido > 0) {
      setFesta({ marco: pedido, total: pedido, previa: true });
      return;
    }

    let vivo = true;
    (async () => {
      try {
        const resposta = await fetch(`/api/encaixe/relatorio?de=2000-01-01&ate=${diaLocal(new Date())}`);
        if (!resposta.ok) return;
        const corpo = await resposta.json();
        const total = (Number(corpo?.totais?.economiaCm) || 0) / 100;
        const marco = marcoAtingido(total);
        const jaComemorado = Number(localStorage.getItem(CHAVE_DO_MARCO)) || 0;
        if (vivo && marco > jaComemorado) setFesta({ marco, total, previa: false });
      } catch {
        // Sem relatório, sem festa: a tela segue como sempre.
      }
    })();
    return () => { vivo = false; };
  }, []);

  if (!festa) return null;

  const fechar = () => {
    if (!festa.previa) localStorage.setItem(CHAVE_DO_MARCO, String(festa.marco));
    setFesta(null);
  };

  return <Comemoracao festa={festa} aoFechar={fechar} />;
}

function Comemoracao({ festa, aoFechar }: { festa: Festa; aoFechar: () => void }) {
  useEffect(() => {
    const noEsc = (e: KeyboardEvent) => { if (e.key === "Escape") aoFechar(); };
    window.addEventListener("keydown", noEsc);
    return () => window.removeEventListener("keydown", noEsc);
  }, [aoFechar]);

  return (
    <div
      className="fixed inset-0 z-90 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md animar-entrada"
      onClick={aoFechar}
    >
      <Confete />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Você atingiu ${metrosPorExtenso(festa.marco)} metros de economia`}
        onClick={(e) => e.stopPropagation()}
        className="modal-caixa comemoracao-caixa relative w-full max-w-[420px] overflow-hidden rounded-[20px] border border-[var(--border-hairline)] px-7 pt-8 pb-6 text-center"
      >
        <p className="m-0 text-[11px] font-medium tracking-[0.14em] text-ambar uppercase">Marco atingido</p>

        <p className="mt-3 mb-0 font-titulo leading-none text-tinta">
          <span className="comemoracao-numero text-[64px]">{metrosPorExtenso(festa.marco)}</span>
          <span className="ml-1.5 text-[26px] text-tinta-fraca">m</span>
        </p>

        <h2 className="mt-3 mb-0 font-titulo text-[1.2rem] leading-snug text-tinta">
          Você atingiu {metrosPorExtenso(festa.marco)} metros de economia só usando o Optmize
        </h2>

        <p className="mt-2 mb-0 text-[13px] text-tinta-apagada">
          {festa.previa
            ? "Prévia da comemoração: nada foi gravado."
            : `Ao todo, ${metrosPorExtenso(festa.total, 2)} m de mídia a menos do que o encaixe pelo quadrado gastaria.`}
        </p>

        <button
          type="button"
          onClick={aoFechar}
          autoFocus
          className="mt-6 h-11 w-full rounded-xl bg-ambar font-medium text-ambar-tinta transition-colors hover:bg-ambar-claro"
        >
          Bora encaixar
        </button>
      </div>
    </div>
  );
}

/**
 * O confete: uma tela por cima de tudo, uns 3,5 s de papel caindo e some.
 * Desenhado à mão para não trazer uma biblioteca só para isto. Quem pediu
 * menos movimento no sistema não vê confete nenhum.
 */
function Confete() {
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = tela.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const medir = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    medir();
    window.addEventListener("resize", medir);

    const destaque = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#F5A524";
    const cores = [destaque, "#FFFFFF", "#32CD32", "#0047FF", "#E00000", "#FFD43B"];
    const w = window.innerWidth;
    const h = window.innerHeight;

    // Dois canhões, um de cada canto de baixo, atirando para o meio.
    const papeis = Array.from({ length: 160 }, (_, i) => {
      const daEsquerda = i % 2 === 0;
      const angulo = (daEsquerda ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.7;
      const forca = 11 + Math.random() * 9;
      return {
        x: daEsquerda ? -10 : w + 10,
        y: h * 0.85,
        vx: Math.cos(angulo) * forca,
        vy: Math.sin(angulo) * forca,
        giro: Math.random() * Math.PI,
        vGiro: (Math.random() - 0.5) * 0.3,
        largura: 6 + Math.random() * 6,
        altura: 8 + Math.random() * 8,
        cor: cores[i % cores.length]!,
      };
    });

    const DURACAO = 3500;
    const inicio = performance.now();
    let quadro = 0;
    const desenhar = (agora: number) => {
      const passado = agora - inicio;
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = passado > DURACAO - 700 ? Math.max(0, (DURACAO - passado) / 700) : 1;
      for (const p of papeis) {
        p.vy += 0.32;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.giro += p.vGiro;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.giro);
        ctx.scale(1, Math.cos(p.giro * 2)); // o papel virando no ar
        ctx.fillStyle = p.cor;
        ctx.fillRect(-p.largura / 2, -p.altura / 2, p.largura, p.altura);
        ctx.restore();
      }
      if (passado < DURACAO) quadro = requestAnimationFrame(desenhar);
      else ctx.clearRect(0, 0, w, h);
    };
    quadro = requestAnimationFrame(desenhar);

    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener("resize", medir);
    };
  }, []);

  return <canvas ref={tela} aria-hidden="true" className="pointer-events-none fixed inset-0 size-full" />;
}
