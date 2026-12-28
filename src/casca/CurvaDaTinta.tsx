/**
 * A LINEARIZAÇÃO: quanta tinta sai para cada pedido, uma curva por tinta. Mexe-se
 * nos pontos de 10 em 10%, arrastando ou digitando. O desenho fino da curva da
 * máquina continua por baixo, e a tinta nunca cai quando o pedido sobe.
 */

import { useRef, useState, type PointerEvent } from "react";
import { Numero } from "./JanelaDoPadrao";
import type { CurvaDoRip } from "../api/encaixe";

const PONTOS = Array.from({ length: 11 }, (_, i) => i / 10);
const RETA: CurvaDoRip = [[0, 0], [1, 1]];
/** Na ordem em que o motor guarda as curvas. */
const ORDEM = ["cyan", "magenta", "yellow", "black", "white", "varnish"];

/** Quanto a curva dá em `x`; depois do último ponto dela, segue como ele. */
function em(curva: CurvaDoRip, x: number): number {
  let [x0, y0] = [0, 0];
  for (const [x1, y1] of curva) {
    if (x1 >= x) return x1 > x0 ? y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) : y1;
    [x0, y0] = [x1, y1];
  }
  return y0;
}

/** Põe o ponto `n` em `y`, empurra quem ficou no caminho e soma a diferença à curva da máquina. */
function mexer(maquina: CurvaDoRip, agora: CurvaDoRip, n: number, y: number): CurvaDoRip {
  const alvo = Math.min(1, Math.max(0, y));
  const diferenca: CurvaDoRip = PONTOS.map((x, i) => {
    const v = i === 0 ? 0 : i === n ? alvo : i < n ? Math.min(alvo, em(agora, x)) : Math.max(alvo, em(agora, x));
    return [x, v - em(maquina, x)];
  });
  let antes = 0;
  const xs = [...new Set([...maquina.map((p) => p[0]), ...PONTOS])].sort((a, b) => a - b);
  return xs.map((x) => {
    antes = Math.min(1, Math.max(antes, em(maquina, x) + em(diferenca, x)));
    return [+x.toFixed(4), +antes.toFixed(4)];
  });
}

const L = 300;
const A = 220;
const caminho = (c: CurvaDoRip) => [...c, [1, em(c, 1)] as const].map(([x, y], i) => `${i ? "L" : "M"}${(x * L).toFixed(1)} ${((1 - y) * A).toFixed(1)}`).join("");

export function CurvaDaTinta({ tintas, fabrica, curvas, mudar }: {
  tintas: (readonly [string, string])[];
  fabrica: CurvaDoRip[];
  /** Só as mexidas; vazia segue a da máquina. */
  curvas: CurvaDoRip[];
  mudar: (curvas: CurvaDoRip[]) => void;
}) {
  const [tinta, setTinta] = useState("cyan");
  const preso = useRef<number | null>(null);
  const i = ORDEM.indexOf(tinta);
  const nome = tintas.find((t) => t[0] === tinta)?.[1] ?? "";
  const daFabrica = fabrica[i] ?? [];
  const daPessoa = curvas[i] ?? [];
  const maquina = daFabrica.length ? daFabrica : RETA;
  const mexida = daPessoa.length > 0;
  const curva = mexida ? daPessoa : maquina;
  const trocar = (nova: CurvaDoRip) => mudar(ORDEM.map((_, n) => (n === i ? nova : curvas[n] ?? [])));

  const lugar = (e: PointerEvent<SVGSVGElement>) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return { x: p.x / L, y: 1 - p.y / A };
  };

  return (
    <div className="padrao-curva">
      <div className="padrao-abas" role="radiogroup" aria-label="Tinta">
        {tintas.map(([cor, rotulo]) => (
          <button key={cor} type="button" role="radio" aria-checked={cor === tinta} data-tinta={cor} onClick={() => setTinta(cor)}>{rotulo}</button>
        ))}
      </div>
      <div className="padrao-curva-meio">
        <svg
          viewBox={`-8 -8 ${L + 16} ${A + 16}`}
          data-tinta={tinta}
          role="img"
          aria-label={`Curva do ${nome.toLowerCase()}: tinta que sai para cada pedido`}
          onPointerDown={(e) => {
            const { x, y } = lugar(e);
            const n = Math.round(x * 10);
            if (e.button || n < 1 || n > 10 || Math.hypot((x - n / 10) * L, (y - em(curva, n / 10)) * A) > 14) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            preso.current = n;
          }}
          onPointerMove={(e) => { if (preso.current !== null) trocar(mexer(maquina, curva, preso.current, lugar(e).y)); }}
          onPointerUp={() => { preso.current = null; }}
          onPointerCancel={() => { preso.current = null; }}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((t) => <path key={t} className="grade" d={`M0 ${t * A}H${L}M${t * L} 0V${A}`} />)}
          {mexida && <path className="maquina" d={caminho(maquina)} />}
          <path className="curva" d={caminho(curva)} />
          {PONTOS.slice(1).map((x) => <circle key={x} cx={x * L} cy={(1 - em(curva, x)) * A} r={5} />)}
        </svg>
        <div className="padrao-pontos">
          {PONTOS.slice(1).map((x, n) => (
            <div key={x}>
              <span>{Math.round(x * 100)}%</span>
              <Numero nome={`Tinta para ${Math.round(x * 100)}% do pedido`} unidade="%" valor={Math.round(em(curva, x) * 1000) / 10} min={0} max={100} mudar={(v) => trocar(mexer(maquina, curva, n + 1, (v ?? 0) / 100))} />
            </div>
          ))}
        </div>
      </div>
      <button type="button" className="seletor-campo" disabled={!mexida} onClick={() => trocar([])}>Voltar à curva da máquina</button>
    </div>
  );
}
