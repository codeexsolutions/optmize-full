/**
 * O CÁLCULO DO CORTE, do lado da tela: o plano num worker próprio e o risco no
 * motor do Encaixe (busca e encolhimento, em paralelo). O que volta do motor só
 * vale depois de conferido no contorno exato das peças.
 */
import type { Enfesto, Ordem, P, PecaDoRisco, Plano, Posicao, Tecido } from "../../api/corte";
import type { PecaDoMolde } from "../../api/moldes";
import {
  areaDoContorno, conferirRisco, gradeDoCorte, itensParaOMotor, pecasDaUnidade, pecasDoRisco, posicoesDoResultado, resumoDaUnidade,
} from "../../motores/corteGeometria";
import { partesDaLista } from "../../motores/cortePlano";
import { buscarMelhorEncaixeEmParalelo } from "../../motores/encaixeParalelo";

/** Quanto vale montar mais um enfesto, em cm de tecido. */
const PREPARO = { tecido: 60, equilibrio: 300, enfestos: 1500 } as const;
/** Cm perdidos em cada ponta da folha, no Risco do Encaixe. */
export const PONTA_DO_ENFESTO = 2;
/** Aproveitamento suposto no plano; conservador, para o risco caber na mesa. */
const SUPOSTO = 0.75;

export interface ErroDoRisco { tipo: string; a: number; b?: number; distancia?: number }
export interface Conferencia {
  valido: boolean; erros: ErroDoRisco[]; comprimento: number; aproveitamento: number; menorDistancia: number | null;
}
export type EnfestoPlanejado = Pick<Enfesto, "composicao" | "camadas" | "comprimentoEstimado"> & {
  /** A lista foi repartida: a composição conta partes dela, e não a lista inteira (ver `partesDaLista`). */
  partes?: Record<string, number>;
};

const encolhimento = (t: Tecido) => ({ encolheComprimento: t.encolheComprimento, encolheLargura: t.encolheLargura });

/** As cores e quantidades viram enfestos, num worker próprio. */
export function calcularPlano(pedido: { cores: string[]; tamanhos: string[]; quantidades: Record<string, Record<string, number>> }, areas: Record<string, number>, opcoes: {
  larguraUtil: number; maxCamadas: number; comprimentoDaMesa: number | null; maxUnidades?: number; perdaDePonta?: number; sobraMaxima?: number; preparoCm?: number;
  naoCabem?: Record<string, number>[];
}): Promise<EnfestoPlanejado[]> {
  return new Promise((pronto, falhou) => {
    const w = new Worker(new URL("../../motores/cortePlanoWorker.js", import.meta.url), { type: "module" });
    const fim = (f: () => void) => { w.terminate(); f(); };
    w.onerror = () => fim(() => falhou(new Error("O cálculo do plano parou. Tente de novo.")));
    w.onmessage = (e) => fim(() => (e.data.erro ? falhou(new Error(e.data.erro)) : pronto(e.data.enfestos)));
    w.postMessage({ pedido, areas, opcoes: { aproveitamentoSuposto: SUPOSTO, ...opcoes } });
  });
}

/** Quantos riscos compridos demais o plano aceita trocar antes de entregar como está. */
const TROCAS = 24;

/**
 * O plano que cabe na mesa DE VERDADE: o plano estima o comprimento pela área, e
 * um risco de peças grandes pode passar. Cada composição é medida; a que passa
 * sai, e o plano é refeito sem ela. `medir` devolve cm, ou null se desistiram.
 */
export async function planejarNaMesa(
  pedido: Parameters<typeof calcularPlano>[0], areas: Record<string, number>,
  opcoes: Parameters<typeof calcularPlano>[2] & { comprimentoDaMesa: number; perdaDePonta: number },
  medir: (composicao: Record<string, number>, cabe: number) => Promise<number | null>,
): Promise<EnfestoPlanejado[] | null> {
  const cabe = opcoes.comprimentoDaMesa - 2 * opcoes.perdaDePonta;
  const naoCabem = [...(opcoes.naoCabem ?? [])];
  const cabem = new Set<string>();
  for (;;) {
    const plano = await calcularPlano(pedido, areas, { ...opcoes, naoCabem });
    let trocou = false;
    for (const { composicao } of plano) {
      const chave = JSON.stringify(composicao);
      if (cabem.has(chave)) continue;
      const comprimento = await medir(composicao, cabe);
      if (comprimento === null) return null;
      if (comprimento <= cabe + 0.01) { cabem.add(chave); continue; }
      naoCabem.push(composicao);
      trocou = true;
      break;
    }
    if (!trocou || naoCabem.length >= TROCAS) return plano;
  }
}

/**
 * Sem pedido por cor, a lista é o risco inteiro. Se ela passa da mesa, é repartida
 * em enfestos que cabem, todos com as mesmas folhas: o total de peças não muda.
 * Devolve null se a lista cabe inteira, ou se não há como repartir.
 */
export async function repartirNaMesa(
  pecas: { tamanho: string; qtd: number; contorno: P[] }[], cor: string, folhas: number,
  opcoes: { larguraUtil: number; comprimentoDaMesa: number; perdaDePonta: number },
  medir: (enfesto: Pick<EnfestoPlanejado, "composicao" | "partes">, cabe: number) => Promise<number | null>,
): Promise<EnfestoPlanejado[] | null> {
  const partes: Record<string, number> = partesDaLista(pecas);
  const total = somar(partes);
  if (total < 2) return null;
  const cabe = opcoes.comprimentoDaMesa - 2 * opcoes.perdaDePonta;
  const inteira = await medir({ composicao: partes, partes }, cabe);
  if (inteira === null || inteira <= cabe + 0.01) return null;
  const tamanhos = Object.keys(partes);
  const areas = Object.fromEntries(tamanhos.map((t) => [t, pecas.filter((p) => p.tamanho === t).reduce((s, p) => s + (p.qtd / partes[t]!) * areaDoContorno(p.contorno), 0)]));
  // Uma "camada" do plano é a pilha inteira de folhas.
  const plano = await planejarNaMesa({ cores: [cor], tamanhos, quantidades: { [cor]: partes } }, areas,
    { ...opcoes, maxCamadas: 1, maxUnidades: total, naoCabem: [partes] }, (composicao, c) => medir({ composicao, partes }, c));
  return plano && plano.map((e) => ({ ...e, camadas: { [cor]: folhas }, partes }));
}

export function planejar(ordem: Ordem, pecas: PecaDoMolde[]): Promise<EnfestoPlanejado[]> {
  const tamanhos = [...new Set(ordem.grade.map((l) => l.tamanho))];
  const cores = [...new Set(ordem.grade.map((l) => l.cor))];
  const quantidades: Record<string, Record<string, number>> = {};
  for (const l of ordem.grade) (quantidades[l.cor] ??= {})[l.tamanho] = l.quantidade;
  const areas = Object.fromEntries(tamanhos.map((t) => [t, resumoDaUnidade(pecasDaUnidade(pecas, t, encolhimento(ordem.tecido))).area]));
  const p = ordem.parametros;
  return calcularPlano({ cores, tamanhos, quantidades }, areas, {
    larguraUtil: ordem.tecido.larguraUtil, maxCamadas: p.maxCamadas, maxUnidades: p.maxUnidades, comprimentoDaMesa: p.comprimentoDaMesa,
    perdaDePonta: p.perdaDePonta, sobraMaxima: p.sobraMaxima, preparoCm: PREPARO[p.prioridade],
  });
}

export const conferir = (plano: Plano, pecas: PecaDoRisco[], posicoes: Posicao[]): Conferencia => conferirRisco({
  pecas, posicoes, larguraUtil: plano.tecido.larguraUtil, folga: plano.parametros.folga, giro: plano.tecido.giro,
  comprimentoMaximo: (plano.parametros.comprimentoDaMesa - 2 * plano.parametros.perdaDePonta) as any,
}) as Conferencia;

export async function calcularRisco(plano: Plano, enfesto: Enfesto, doMolde: PecaDoMolde[], opcoes: {
  tempoMs: number; deveParar: () => boolean; aoProgredir: (consumoCm: number | null) => void;
}): Promise<{ pecas: PecaDoRisco[]; posicoes: Posicao[]; tempoMs: number }> {
  const { tecido, parametros: { folga } } = plano;
  const larguraTecido = tecido.larguraUtil;
  const porTamanho = Object.fromEntries(Object.keys(enfesto.composicao).map((t) => [t, pecasDaUnidade(doMolde, t, encolhimento(tecido))]));
  const pecas = pecasDoRisco(enfesto.composicao, porTamanho) as PecaDoRisco[];
  const larga = pecas.find((p) => p.largura > larguraTecido);
  if (larga) throw new Error(`${larga.nome} ${larga.tamanho} tem ${larga.largura.toFixed(1).replace(".", ",")} cm e não cabe na largura útil do tecido.`);

  const { passo, raio } = gradeDoCorte(larguraTecido, folga);
  const itens = itensParaOMotor(pecas, { passo, raio, giro: tecido.giro });
  const inicio = Date.now();
  const resultado = await buscarMelhorEncaixeEmParalelo(itens, {
    larguraTecido, espaco: folga, passo, raio, alturaMax: 0, comprimentoBancada: 0,
    tempoMaximoMs: opcoes.tempoMs, msSemGanho: opcoes.tempoMs * 0.25,
    memoria: null, alvo: null, rede: null, redeMadura: false,
    deveParar: opcoes.deveParar,
    aoProgredir: (e: { consumo?: number }) => opcoes.aoProgredir(e.consumo && e.consumo > 0 ? e.consumo : null),
  } as any) as any;
  if (!resultado || resultado.naoEncaixadas?.length) throw new Error("O encaixe parou antes de colocar todas as peças.");
  const posicoes = posicoesDoResultado(resultado) as Posicao[];
  const c = conferir(plano, pecas, posicoes);
  const grave = c.erros.find((e) => e.tipo !== "maior-que-a-mesa");
  // Não acontece por construção; se acontecer, o risco não vai para a mesa.
  if (grave) throw new Error(`O risco não passou na conferência (${grave.tipo}). Calcule de novo.`);
  return { pecas, posicoes, tempoMs: Date.now() - inicio };
}

/** Um risco rápido, só para a janela mostrar enquanto se preenche. O de verdade é o do Encaixe. */
export async function simularRisco(pecas: (PecaDoRisco & { sentido: string })[], { largura, folga, tempoMs, deveParar, basta = 0 }: {
  largura: number; folga: number; tempoMs: number; deveParar: () => boolean;
  /** Chegou neste comprimento, em cm, não precisa procurar mais. */
  basta?: number;
}): Promise<{ posicoes: Posicao[]; comprimento: number; aproveitamento: number } | null> {
  const passo = Math.max(0.4, largura / 400);
  const raio = Math.ceil(folga / 2 / passo - 1e-9);
  const itens = itensParaOMotor(pecas, { passo, raio, giro: "180" })
    .map((item: { indice: number }) => ({ ...item, giro: pecas[item.indice]!.sentido === "vira" ? "180" : "fixa" }));
  let bastou = false;
  const resultado = await buscarMelhorEncaixeEmParalelo(itens, {
    larguraTecido: largura, espaco: folga, passo, raio, alturaMax: 0, comprimentoBancada: 0,
    tempoMaximoMs: tempoMs, msSemGanho: tempoMs, memoria: null, alvo: null, rede: null, redeMadura: false,
    deveParar: () => bastou || deveParar(),
    aoProgredir: (e: { consumo?: number }) => { if (e.consumo && e.consumo > 0 && e.consumo <= basta) bastou = true; },
  } as any) as any;
  if (!resultado || deveParar()) return null;
  if (resultado.naoEncaixadas?.length) throw new Error("Nem todas as peças couberam na largura do tecido.");
  const posicoes = posicoesDoResultado(resultado) as Posicao[];
  const comprimento = Math.max(...posicoes.map((p) => p.y + pecas[p.peca]!.altura));
  const area = pecas.reduce((s, p) => s + p.copias * areaDoContorno(p.contorno), 0);
  return { posicoes, comprimento, aproveitamento: area / (comprimento * largura) };
}

export const somar = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

/** O tecido do enfesto, pelo risco feito ou, sem ele, pela estimativa. */
export function consumo(plano: Plano, e: Enfesto) {
  const comprimento = e.risco?.comprimento ?? e.comprimentoEstimado;
  return { comprimento, estimado: !e.risco, metros: (somar(e.camadas) * (comprimento + 2 * plano.parametros.perdaDePonta)) / 100 };
}

export const pontosDoSvg = (pontos: P[]) => pontos.map((p) => `${p.x},${p.y}`).join(" ");
