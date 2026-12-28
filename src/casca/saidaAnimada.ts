/**
 * A SAÍDA ANIMADA das janelas de dentro do programa.
 *
 * O React tira a janela da tela na mesma hora em que ela fecha, e não sobra
 * nada para animar. Aqui fica uma CÓPIA dela, só desenho, que some em seguida:
 * vale para o X, o Esc, o Cancelar e o Salvar, sem cada tela segurar um estado
 * de "fechando", e a janela de verdade já saiu quando a cópia aparece.
 *
 * Quem usa monta a janela só enquanto ela está aberta.
 */

import { useLayoutEffect, useRef } from "react";

const DURACAO = 170;

/** O que o `cloneNode` não leva: o digitado, o escolhido e a rolagem. */
function copiar(original: HTMLElement): HTMLElement {
  const copia = original.cloneNode(true) as HTMLElement;
  const de = [original, ...original.querySelectorAll<HTMLElement>("*")];
  const para = [copia, ...copia.querySelectorAll<HTMLElement>("*")];
  const rolagens: [HTMLElement, number, number][] = [];
  de.forEach((a, i) => {
    const b = para[i]!; // a cópia tem os mesmos nós, na mesma ordem
    // Sem nome, id nem papel: a cópia não pode ser achada como se fosse a janela.
    for (const atributo of ["id", "name", "role", "autofocus"]) b.removeAttribute(atributo);
    if (a instanceof HTMLInputElement && a.type !== "file") {
      (b as HTMLInputElement).value = a.value;
      (b as HTMLInputElement).checked = a.checked;
    } else if (a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) {
      (b as HTMLTextAreaElement | HTMLSelectElement).value = a.value;
    } else if (a instanceof HTMLCanvasElement && a.width && a.height) {
      (b as HTMLCanvasElement).getContext("2d")?.drawImage(a, 0, 0);
    }
    if (a.scrollTop || a.scrollLeft) rolagens.push([b, a.scrollTop, a.scrollLeft]);
  });
  copia.inert = true;
  copia.setAttribute("aria-hidden", "true");
  copia.dataset.saindo = "";
  copia.style.pointerEvents = "none";
  copia.style.animation = "none"; // senão a cópia repete a entrada
  copia.addEventListener("rolar", () => rolagens.forEach(([no, y, x]) => no.scrollTo(x, y)), { once: true });
  return copia;
}

/** Ponha o `ref` na raiz da janela. `caixa` é o seletor da parte que encolhe, quando a raiz é o véu. */
export function useSaidaAnimada<T extends HTMLElement>(caixa?: string) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const no = ref.current;
    if (!no) return;
    return () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const copia = copiar(no);
      const acima: HTMLElement[] = [];
      for (let pai = no.parentElement; pai; pai = pai.parentElement) acima.push(pai);
      queueMicrotask(() => {
        if (no.isConnected) return; // o StrictMode só ensaiou a saída
        // Perto de onde estava, para valer a mesma folha e o mesmo canto da tela.
        const lugar = acima.find((pai) => pai.isConnected);
        if (!lugar) return;
        lugar.append(copia);
        copia.dispatchEvent(new Event("rolar"));
        const tempo = { duration: DURACAO, easing: "ease-in", fill: "forwards" } as const;
        const encolhe = [{ transform: "none" }, { transform: "translateY(8px) scale(.97)" }];
        copia.animate([{ opacity: 1 }, { opacity: 0 }], tempo);
        (caixa ? copia.querySelector(caixa) : copia)?.animate(encolhe, tempo);
        // Por relógio: a animação não termina com a janela do programa escondida.
        window.setTimeout(() => copia.remove(), DURACAO);
      });
    };
  }, [caixa]);
  return ref;
}
