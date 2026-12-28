/**
 * OS PADRÕES DE TRABALHO: a máquina, a mídia, o perfil de cor e as tintas, com
 * um nome. É o que o RIP vai fazer.
 *
 * Escolhe-se na barra da janela e edita-se no "…" ao lado
 * (`casca/PadraoDeTrabalho.tsx`); a máquina também se troca ao lado do Exportar
 * (`casca/SaidaDoRip.tsx`). Quem usa é o Ripar do Encaixe
 * (`producao/controlador.js`), que também põe a largura e o espaçamento nos
 * campos dele. Fica guardado neste computador: é a impressora dele, e não da conta.
 */

import { create } from "zustand";
import { encaixeApi, type AjustesDoRip, type CatalogoDoMotor } from "../api/encaixe";

/**
 * O RIP AINDA NÃO VAI PARA OS CLIENTES (pedido do dono, 2026-12-28): só o
 * Exportar aparece. `true` traz de volta o Padrão de trabalho, a saída do RIP e
 * o botão Ripar.
 */
export const RIP_LIGADO: boolean = false;

const CHAVE = "optmize-saida-do-rip";
/** Serve em qualquer RIP; o arquivo da máquina só faz sentido para quem a tem. */
const MODO_PADRAO = "tiff-cmyk";

export interface Padrao {
  id: string;
  nome: string;
  /** A máquina: um dos `modos` do motor. */
  modo: string;
  /** O caminho do perfil ICC; `null` sai com a cor aproximada. */
  icc: string | null;
  /** Em cm; `null` deixa a que estiver no Encaixe. */
  largura: number | null;
  espacoX: number | null;
  espacoY: number | null;
  /** Só o que foi mudado; o resto segue o de fábrica da máquina. */
  ajustes: Partial<AjustesDoRip>;
}

interface EstadoDaSaida {
  padroes: Padrao[];
  atual: string;
  /** `null` enquanto não foi lido. */
  catalogo: CatalogoDoMotor | null;
  erro: string | null;
  carregar: () => Promise<void>;
  escolher: (id: string) => void;
  /** Guarda um padrão, novo ou mudado, e passa a usá-lo. */
  salvar: (padrao: Padrao) => void;
  excluir: (id: string) => void;
  /** Abre o seletor do Windows e guarda a pasta em que os ripados são salvos. */
  escolherPasta: () => Promise<void>;
  /** Traz um arquivo ICC para dentro do programa e devolve o caminho dele. */
  puxarPerfil: (arquivo: File) => Promise<string>;
}

export const padraoNovo = (nome: string): Padrao => ({
  id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
  nome, modo: MODO_PADRAO, icc: null, largura: null, espacoX: null, espacoY: null, ajustes: {},
});

/** A curva é da máquina com aquele perfil: trocando um dos dois, ela não vale mais. */
export function comMaquina(padrao: Padrao, novo: { modo?: string; icc?: string | null }): Padrao {
  const { curves: _, ...ajustes } = padrao.ajustes;
  return { ...padrao, ...novo, ajustes };
}

export const padraoAtual = ({ padroes, atual }: Pick<EstadoDaSaida, "padroes" | "atual">): Padrao =>
  padroes.find((p) => p.id === atual) ?? padroes[0]!; // o último não se exclui

function lidos(): { padroes: Padrao[]; atual: string } {
  try {
    const guardado = JSON.parse(localStorage.getItem(CHAVE) || "{}");
    const padroes = (Array.isArray(guardado.padroes) ? guardado.padroes : [])
      .filter((p: Partial<Padrao> | null) => p && typeof p.id === "string" && typeof p.nome === "string" && typeof p.modo === "string")
      .map((p: Padrao) => ({ ...padraoNovo(p.nome), ...p, nome: p.nome === "Padrão" ? "Nenhum" : p.nome, ajustes: p.ajustes ?? {} }));
    if (padroes.length) return { padroes, atual: String(guardado.atual) };
  } catch { /* estragado: começa de novo */ }
  const primeiro = padraoNovo("Nenhum");
  return { padroes: [primeiro], atual: primeiro.id };
}

export const useSaidaDoRip = create<EstadoDaSaida>((mudar, ver) => {
  const guardar = (novo: { padroes?: Padrao[]; atual?: string }) => {
    mudar(novo);
    try {
      localStorage.setItem(CHAVE, JSON.stringify({ padroes: ver().padroes, atual: ver().atual }));
    } catch { /* vale até fechar o programa */ }
  };
  return {
    ...lidos(),
    catalogo: null,
    erro: null,
    async carregar() {
      try {
        mudar({ catalogo: await encaixeApi.motor(), erro: null });
      } catch (erro) {
        mudar({ erro: (erro as Error).message });
      }
    },
    escolher: (atual) => guardar({ atual }),
    salvar(padrao) {
      const { padroes } = ver();
      const existe = padroes.some((p) => p.id === padrao.id);
      guardar({ padroes: existe ? padroes.map((p) => (p.id === padrao.id ? padrao : p)) : [...padroes, padrao], atual: padrao.id });
    },
    excluir(id) {
      const padroes = ver().padroes.filter((p) => p.id !== id);
      if (padroes.length) guardar({ padroes, atual: padraoAtual({ padroes, atual: ver().atual }).id });
    },
    async escolherPasta() {
      const janela = (window as unknown as { __TAURI_INTERNALS__?: { invoke: (c: string) => Promise<unknown> } }).__TAURI_INTERNALS__;
      const escolhida = await janela?.invoke("escolher_pasta").catch(() => undefined);
      if (escolhida === undefined) throw new Error("Feche e abra o Optmize para trocar a pasta.");
      if (typeof escolhida !== "string") return; // desistiu
      const pasta = await encaixeApi.guardarPastaDeSaida(escolhida);
      const { catalogo } = ver();
      if (catalogo) mudar({ catalogo: { ...catalogo, pasta } });
    },
    async puxarPerfil(arquivo) {
      const caminho = await encaixeApi.guardarPerfil(arquivo);
      mudar({ catalogo: await encaixeApi.motor(), erro: null });
      return caminho;
    },
  };
});
