/**
 * O RISCO ATRÁS DA PORTA — a camiseta de exemplo graduada, só em linha.
 *
 * Cada peça aparece nos quatro tamanhos, um dentro do outro, como no risco que
 * vai para a mesa de corte. São os contornos de `moldes/exemplo.ts`, bem
 * apagados: dão assunto ao fundo sem disputar com o cartão. As linhas
 * aparecem uma vez ao abrir e param.
 */

import { moldeDeExemplo } from "./moldes/exemplo";

/** Onde cada peça fica, com o centro em porcentagem da tela, e a altura dela em `vh`. */
const LUGARES = [
  { papel: "frente", x: 13, y: 60, altura: 74, giro: -10 },
  { papel: "costas", x: 88, y: 42, altura: 74, giro: 12 },
  { papel: "manga", x: 31, y: 6, altura: 30, giro: 16 },
  { papel: "manga", x: 69, y: 97, altura: 30, giro: -14 },
];

const PECAS = moldeDeExemplo().pecas;

export function RiscoDeMoldes() {
  return (
    <div aria-hidden="true" className="porta-risco">
      {LUGARES.map((lugar, i) => {
        const tamanhos = PECAS.filter((p) => p.papel === lugar.papel);
        const largura = Math.max(...tamanhos.map((p) => p.largura));
        const altura = Math.max(...tamanhos.map((p) => p.altura));
        return (
          <svg
            key={i}
            viewBox={`-1 -1 ${largura + 2} ${altura + 2}`}
            style={{
              left: `${lugar.x}%`,
              top: `${lugar.y}%`,
              height: `${lugar.altura}vh`,
              transform: `translate(-50%, -50%) rotate(${lugar.giro}deg)`,
            }}
          >
            {tamanhos.map((p, ordem) => (
              <polygon
                key={p.tamanho}
                points={p.contorno.map((c) => `${c.x + (largura - p.largura) / 2},${c.y + (altura - p.altura) / 2}`).join(" ")}
                style={{ animationDelay: `${ordem * 0.12}s` }}
              />
            ))}
          </svg>
        );
      })}
    </div>
  );
}
