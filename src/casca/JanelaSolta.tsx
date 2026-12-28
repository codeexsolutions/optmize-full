/**
 * A JANELA DE DENTRO DO PROGRAMA: sem véu atrás, arrasta pelo título e tem os
 * mesmos botões da janela do Optmize. É a moldura do Padrão de trabalho e do Risco.
 */
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { BotoesDaJanela } from "./BarraDaJanela";
import { useSaidaAnimada } from "./saidaAnimada";

export function JanelaSolta({ titulo, medida = [1080, 640], aoFechar, children }: {
  titulo: string;
  /** Largura e altura; na tela menor ela encolhe. */
  medida?: [number, number];
  aoFechar: () => void;
  children: ReactNode;
}) {
  // Arrastar pelo título, sem deixar a janela sair da tela.
  const caixa = useSaidaAnimada<HTMLDivElement>();
  const [tamanho, setTamanho] = useState<"normal" | "maximizada" | "minimizada">("normal");
  const [lugar, setLugar] = useState({ x: 0, y: 0 });
  const topoDaTela = () => document.querySelector(".barra-da-janela")?.getBoundingClientRect().bottom ?? 0;
  const mudarTamanho = (para: "normal" | "maximizada" | "minimizada") => {
    // Minimizada ela vai mais longe do que cabe aberta: ao abrir, volta para dentro.
    if (tamanho === "minimizada") {
      const sobra = (tela: number, lado: number) => (tela - Math.min(lado, tela - 24)) / 2;
      const [x, y] = [sobra(innerWidth, medida[0]), sobra(innerHeight - topoDaTela(), medida[1])];
      setLugar({ x: Math.max(-x, Math.min(x, lugar.x)), y: Math.max(-y, Math.min(y, lugar.y)) });
    }
    setTamanho(para);
  };
  const soltar = () => { arrasto.current = null; delete caixa.current?.dataset.naMao; };
  const arrasto = useRef<{ x: number; y: number; de: [number, number]; ate: [number, number] } | null>(null);
  const pegar = (e: PointerEvent<HTMLElement>) => {
    if (e.button || tamanho === "maximizada" || (e.target as Element).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = caixa.current!.getBoundingClientRect();
    const topo = topoDaTela();
    arrasto.current = {
      x: e.clientX - lugar.x,
      y: e.clientY - lugar.y,
      de: [lugar.x - r.left, lugar.y - (r.top - topo)],
      ate: [lugar.x + innerWidth - r.right, lugar.y + innerHeight - r.bottom],
    };
  };
  const arrastar = (e: PointerEvent) => {
    const d = arrasto.current;
    if (!d) return;
    const entre = (v: number, i: 0 | 1) => Math.max(d.de[i], Math.min(d.ate[i], v));
    caixa.current!.dataset.naMao = "";
    setLugar({ x: entre(e.clientX - d.x, 0), y: entre(e.clientY - d.y, 1) });
  };

  return (
    <div
      ref={caixa}
      role="dialog"
      aria-label={titulo}
      className={`padrao-janela ${tamanho}`}
      style={{ "--larga": `${medida[0]}px`, "--alta": `${medida[1]}px`, ...(tamanho !== "maximizada" && { translate: `${lugar.x}px ${lugar.y}px` }) } as CSSProperties}
      onKeyDown={(e) => {
        // O que se digita aqui não é atalho do encaixe atrás; o Esc de uma lista fecha só a lista.
        e.stopPropagation();
        if (e.key === "Escape" && !(e.target as Element).closest("select")) aoFechar();
      }}
    >
      <header onDoubleClick={(e) => { if (!(e.target as Element).closest("button")) mudarTamanho(tamanho === "normal" ? "maximizada" : "normal"); }} onPointerDown={pegar} onPointerMove={arrastar} onPointerUp={soltar} onPointerCancel={soltar}>
        <h2>{titulo}</h2>
        <BotoesDaJanela
          maximizada={tamanho !== "normal"}
          aoMinimizar={() => mudarTamanho(tamanho === "minimizada" ? "normal" : "minimizada")}
          aoMaximizar={() => mudarTamanho(tamanho === "normal" ? "maximizada" : "normal")}
          aoFechar={aoFechar}
        />
      </header>

      {children}
    </div>
  );
}
