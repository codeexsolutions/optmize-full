/**
 * O RISCO NA TELA — deitado, como na mesa — e a mexida à mão.
 *
 * Arrastar move a peça; soltar confere o risco inteiro no contorno exato. Peça
 * em cima de outra, fora do tecido ou com folga a menos fica vermelha e o risco
 * não salva. Salvar grava uma versão NOVA: a calculada continua guardada.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { Plano, Posicao, Risco } from "../../api/corte";
import { Botao } from "../../casca/Botao";
import { encostarNoInicio } from "../../motores/corteGeometria";
import { conferir, pontosDoSvg } from "./calcular";
import { n } from "./campos";

/** As cores dos tamanhos no risco. Sem vermelho: ele é só do erro. */
const CORES = ["#4da3ff", "#ffb84d", "#4fd1a5", "#c58bff", "#ffe066", "#5fd3e8", "#ff8fc7", "#a5d65a"];

const ERROS: Record<string, string> = {
  sobreposicao: "peça em cima de peça", folga: "folga menor que a pedida", "fora-do-tecido": "peça fora do tecido",
  "maior-que-a-mesa": "risco maior que a mesa", "giro-proibido": "giro que o tecido não aceita", quantidade: "quantidade errada",
};

export function VisorDoRisco({ plano, tamanhos, risco, travado, aoSalvar }: {
  /** Os da ordem inteira: o M tem a mesma cor em todos os enfestos. */
  tamanhos: string[]; plano: Plano; risco: Risco; travado: boolean; aoSalvar: (posicoes: Posicao[]) => Promise<void> }) {
  const [posicoes, setPosicoes] = useState(risco.posicoes);
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [salvando, setSalvando] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const arrasto = useRef<{ i: number; px: number; py: number; x: number; y: number; escala: number } | null>(null);
  useEffect(() => { setPosicoes(risco.posicoes); setEscolhida(null); }, [risco]);

  const [conferidas, setConferidas] = useState(risco.posicoes);
  useEffect(() => { if (!arrasto.current) setConferidas(posicoes); }, [posicoes]);
  const c = useMemo(() => conferir(plano, risco.pecas, conferidas), [plano, risco, conferidas]);
  const ruins = useMemo(() => new Set(c.erros.flatMap((e) => (e.tipo === "quantidade" || e.tipo === "maior-que-a-mesa" ? [] : [e.a, e.b ?? e.a]))), [c]);
  const mexido = posicoes !== risco.posicoes;
  const noRisco = tamanhos.filter((t) => risco.pecas.some((p) => p.tamanho === t));
  const comprimento = Math.max(c.comprimento, risco.comprimento);

  const pegar = (e: PointerEvent, i: number) => {
    setEscolhida(i);
    if (travado || !svg.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasto.current = { i, px: e.clientX, py: e.clientY, x: posicoes[i]!.x, y: posicoes[i]!.y, escala: svg.current.getScreenCTM()!.a };
  };
  const mover = (e: PointerEvent) => {
    const a = arrasto.current;
    if (!a) return;
    // Deitado: o comprimento (y) corre na horizontal, a largura (x) sobe.
    const dy = (e.clientX - a.px) / a.escala, dx = -(e.clientY - a.py) / a.escala;
    if (!dx && !dy) return;
    const peca = risco.pecas[posicoes[a.i]!.peca]!;
    const x = Math.min(Math.max(0, a.x + dx), risco.larguraUtil - peca.largura);
    setPosicoes((l) => l.map((p, k) => (k === a.i ? { ...p, x, y: Math.max(0, a.y + dy) } : p)));
  };
  const soltar = () => { if (arrasto.current) { arrasto.current = null; setConferidas(posicoes); } };

  const salvar = async () => {
    setSalvando(true);
    try { await aoSalvar(encostarNoInicio(posicoes) as Posicao[]); } finally { setSalvando(false); }
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px] text-tinta-fraca">
        {noRisco.map((t) => <span key={t} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: CORES[tamanhos.indexOf(t) % CORES.length] }} />{t}</span>)}
        <span className="flex-1" />
        {!travado && risco.giro === "180" && escolhida !== null && (
          <Botao tamanho="pequeno" onClick={() => setPosicoes((l) => l.map((p, k) => (k === escolhida ? { ...p, rot: p.rot === 180 ? 0 : 180 } : p)))}>Virar 180°</Botao>
        )}
        <label className="flex items-center gap-2">Zoom<input type="range" min={1} max={6} step={0.25} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
      </div>
      <div className="overflow-x-auto rounded-lg border border-linha bg-[#17181b]">
        <svg ref={svg} viewBox={`-1 -1 ${comprimento + 2} ${risco.larguraUtil + 2}`} style={{ width: `${zoom * 100}%`, maxHeight: zoom === 1 ? 420 : undefined }} className="block touch-none select-none"
          onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} role="img" aria-label="Desenho do risco">
          <rect x={0} y={0} width={c.comprimento} height={risco.larguraUtil} fill="#212327" stroke="#666" strokeWidth={0.3} />
          {posicoes.map((p, i) => {
            const peca = risco.pecas[p.peca]!;
            const giro = p.rot === 180 ? ` translate(${peca.largura} ${peca.altura}) rotate(180)` : "";
            const cor = ruins.has(i) ? "#ff3b3b" : CORES[tamanhos.indexOf(peca.tamanho) % CORES.length]!;
            const nome = `${peca.nome.replace(" (espelhada)", " E")} ${peca.tamanho}`;
            return (
              // (x, y) → (y, largura − x): gira 90°, sem espelhar.
              <g key={i} onPointerDown={(e) => pegar(e, i)} style={{ cursor: travado ? "default" : "grab" }}>
                <g transform={`matrix(0 -1 1 0 0 ${risco.larguraUtil}) translate(${p.x} ${p.y})${giro}`}>
                  <polygon points={pontosDoSvg(peca.contorno)} fill={cor} fillOpacity={ruins.has(i) ? 0.55 : 0.22} stroke={i === escolhida ? "#fff" : cor} strokeWidth={i === escolhida ? 0.8 : 0.35} />
                  {peca.furos.map((f, k) => <polygon key={k} points={pontosDoSvg(f)} fill="#17181b" stroke={cor} strokeWidth={0.3} />)}
                  {peca.piques.map((s, k) => <polyline key={k} points={pontosDoSvg(s)} stroke="#fff" strokeWidth={0.3} />)}
                </g>
                <text x={p.y + peca.altura / 2} y={risco.larguraUtil - p.x - peca.largura / 2} fill="#fff" fontSize={Math.min(5, peca.altura / (nome.length * 0.62), peca.largura / 2)} textAnchor="middle" dominantBaseline="central" pointerEvents="none">{nome}</text>
              </g>
            );
          })}
        </svg>
      </div>
      {mexido && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[13px]">
          <span className={c.valido ? "text-certo" : "text-alerta"}>
            {c.valido ? `${n(c.comprimento / 100)} m, ${n(c.aproveitamento * 100, 1)}% (era ${n(risco.comprimento / 100)} m)` : `Não dá para salvar: ${[...new Set(c.erros.map((e) => ERROS[e.tipo] ?? e.tipo))].join(", ")}.`}
          </span>
          <span className="flex-1" />
          <Botao tamanho="pequeno" onClick={() => setPosicoes(risco.posicoes)}>Desfazer</Botao>
          <Botao tamanho="pequeno" jeito="primario" disabled={!c.valido || salvando} onClick={() => void salvar()}>Salvar versão nova</Botao>
        </div>
      )}
    </div>
  );
}
