/**
 * O PEDIDO DO RISCO: tecido, cores e quantidades por tamanho. Quem abre e fecha a
 * janela (`telas/corte/JanelaDoRisco.tsx`) e entrega as peças é o controlador da
 * produção; a janela devolve o pedido por `montar`. Cada área tem o pedido dela.
 */
import { create } from "zustand";
import type { P } from "../api/corte";
import type { EnfestoPlanejado } from "../telas/corte/calcular";

export interface CorDoRisco { nome: string; /** A tinta escolhida; sem ela, sai do nome. */ tinta?: string; quantidades: Record<string, number> }
export interface PedidoDoRisco { tecido: string; folhas: number; cores: CorDoRisco[] }
/** Uma linha da lista: o molde na medida da linha, e quantas vão numa roupa. */
export type Fio = "vira" | "0" | "90" | "180" | "270";
export interface PecaDaLista {
  id: number; nome: string; tamanho: string; qtd: number; cor: string;
  /** O sentido do fio: pode virar 180°, ou um lado só (em graus). O contorno já vem girado. */
  fio: Fio;
  largura: number; altura: number; contorno: P[]; furos: P[][];
}
/** O que mora nos campos do Encaixe: a janela lê daqui e devolve ao montar. */
export interface AjustesDoRisco { largura: number; espaco: number; espacoY: number; minutos: number; /** O comprimento da mesa de corte, em cm; 0 é sem limite. */ mesa: number }

export const pedidoNovo = (): PedidoDoRisco => ({ tecido: "", folhas: 50, cores: [{ nome: "", quantidades: {} }] });

export interface Abertura {
  area: number;
  pecas: PecaDaLista[];
  tamanhos: string[];
  /** A área já é um enfesto: não há pedido para perguntar, só refazer o risco dele. */
  enfesto: { nome: string; camadas: Record<string, number> } | null;
  ajustes: AjustesDoRisco;
  mudarPeca: (ids: number[], m: { qtd?: number; nome?: string; tamanho?: string; fio?: Fio }) => void;
  montar: (ajustes: AjustesDoRisco, plano: EnfestoPlanejado[] | null, tecido: string) => void;
}

interface Risco {
  aberta: Abertura | null;
  pedidos: Record<number, PedidoDoRisco>;
  abrir: (a: Abertura) => void;
  /** A lista mudou atrás da janela. */
  trocarPecas: (pecas: PecaDaLista[], tamanhos: string[]) => void;
  fechar: () => void;
  mudar: (area: number, pedido: PedidoDoRisco) => void;
}

export const useRisco = create<Risco>((set) => ({
  aberta: null,
  pedidos: {},
  abrir: (aberta) => set({ aberta }),
  trocarPecas: (pecas, tamanhos) => set((s) => (s.aberta ? { aberta: { ...s.aberta, pecas, tamanhos } } : s)),
  fechar: () => set({ aberta: null }),
  mudar: (area, pedido) => set((s) => ({ pedidos: { ...s.pedidos, [area]: pedido } })),
}));

/** As cores com alguma quantidade; a que ficou sem nome vira "Cor 2". */
export const coresPedidas = (p: PedidoDoRisco, tamanhos: string[]): CorDoRisco[] => p.cores
  .map((c, i) => ({ tinta: c.tinta, nome: c.nome.trim() || `Cor ${i + 1}`, quantidades: Object.fromEntries(tamanhos.map((t) => [t, c.quantidades[t] || 0])) }))
  .filter((c) => Object.values(c.quantidades).some((q) => q > 0));
