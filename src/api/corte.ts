/** A conversa com `/api/corte` (ver `servidor/corte-api.js`). Medidas em cm. */
import { api } from "./cliente";
import type { PecaDoMolde } from "./moldes";

export type P = { x: number; y: number };

export interface Tecido {
  id: number; nome: string; codigo: string | null; composicao: string | null;
  largura: number; ourela: number; larguraUtil: number; gramatura: number; precoMetro: number;
  encolheComprimento: number; encolheLargura: number; giro: "180" | "fixa"; ativo: boolean;
}
export type TecidoParaGravar = Omit<Tecido, "id" | "larguraUtil" | "ativo">;

export interface Parametros {
  maxCamadas: number; comprimentoDaMesa: number; maxUnidades: number; perdaDePonta: number;
  folga: number; sobraMaxima: number; prioridade: "tecido" | "equilibrio" | "enfestos";
}
export interface LinhaDaGrade { cor: string; tamanho: string; quantidade: number }

export interface PecaDoRisco {
  nome: string; papel: string | null; tamanho: string; quantidade: number; copias: number;
  largura: number; altura: number; contorno: P[]; furos: P[][]; piques: P[][]; fio: P[];
}
export interface Posicao { peca: number; x: number; y: number; rot: number }
export interface VersaoDoRisco {
  id: number; versao: number; origem: "encaixe" | "manual"; larguraUtil: number; folga: number; giro: "180" | "fixa";
  comprimento: number; aproveitamento: number; tempoMs: number | null; criadoEm: string;
}
export type Risco = VersaoDoRisco & { pecas: PecaDoRisco[]; posicoes: Posicao[] };

export interface Enfesto {
  id: number; numero: number; composicao: Record<string, number>; camadas: Record<string, number>;
  comprimentoEstimado: number; risco: Risco | null; versoes: VersaoDoRisco[];
  apontamento: { camadas: Record<string, number>; metros: number; responsavel: string | null; observacoes: string | null; criadoEm: string } | null;
}
export interface Plano { id: number; numero: number; parametros: Parametros; tecido: Tecido; enfestos: Enfesto[] }

export type SituacaoDaOrdem = "aberta" | "em-corte" | "cortada";
export interface Ordem {
  id: number; numero: string; referencia: string | null; cliente: string | null; situacao: SituacaoDaOrdem; prazo: string | null;
  observacoes: string | null; parametros: Parametros; criadoEm: string; molde: { id: number; nome: string }; tecido: Tecido;
  grade: LinhaDaGrade[]; plano: Plano | null; planosAnteriores: number;
  eventos: { tipo: string; detalhe: string | null; criadoEm: string }[];
}
export interface OrdemNaLista {
  id: number; numero: string; referencia: string | null; cliente: string | null; situacao: SituacaoDaOrdem; prazo: string | null;
  molde: string; tecido: string; unidades: number; enfestos: number; riscos: number; cortados: number;
}
export interface OrdemParaGravar {
  numero: string; referencia: string; cliente: string; prazo: string; observacoes: string;
  moldeId: number; tecidoId: number; grade: LinhaDaGrade[]; parametros: Parametros;
}
export interface MoldeNaLista {
  id: number; nome: string; tamanhos: string[]; totalPecas: number; pecasPorUnidade: number;
  previa: { papel: string; largura: number; altura: number; contorno: [number, number][] }[];
}

export const corteApi = {
  tecidos: () => api.get<Tecido[]>("/corte/tecidos"),
  gravarTecido: (t: TecidoParaGravar, id?: number) => (id ? api.put<Tecido>(`/corte/tecidos/${id}`, t) : api.post<Tecido>("/corte/tecidos", t)),
  apagarTecido: (id: number) => api.apagar(`/corte/tecidos/${id}`),
  ordens: () => api.get<OrdemNaLista[]>("/corte/ordens"),
  ordem: (id: number) => api.get<Ordem>(`/corte/ordens/${id}`),
  gravarOrdem: (o: OrdemParaGravar, id?: number) => (id ? api.put<Ordem>(`/corte/ordens/${id}`, o) : api.post<Ordem>("/corte/ordens", o)),
  apagarOrdem: (id: number) => api.apagar(`/corte/ordens/${id}`),
  gravarPlano: (id: number, enfestos: Pick<Enfesto, "composicao" | "camadas" | "comprimentoEstimado">[]) =>
    api.post<Ordem>(`/corte/ordens/${id}/planos`, { enfestos }),
  gravarRisco: (enfestoId: number, r: { origem: "encaixe" | "manual"; pecas: PecaDoRisco[]; posicoes: Posicao[]; tempoMs?: number }) =>
    api.post<Ordem>(`/corte/enfestos/${enfestoId}/riscos`, r),
  apontar: (enfestoId: number, a: { camadas: Record<string, number>; metros: number; responsavel: string; observacoes: string }) =>
    api.post<Ordem>(`/corte/enfestos/${enfestoId}/apontamento`, a),
  moldes: () => api.get<MoldeNaLista[]>("/moldes"),
  molde: (id: number) => api.get<{ id: number; nome: string; pecas: PecaDoMolde[] }>(`/moldes/${id}`),
  criarMolde: (m: unknown) => api.post<{ id: number }>("/moldes", m),
  apagarMolde: (id: number) => api.apagar(`/moldes/${id}`),
};
