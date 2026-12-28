/**
 * O RISCO NO ENCAIXE (pedido do dono, 2026-12-28): o PLT ou DXF solto na lista é
 * molde de corte. Cada peça de cada tamanho vira uma linha, o Optmizar vira
 * "Risco", e o que sai é o arquivo do plotter com o contorno EXATO do molde, e
 * não a imagem que a mesa mostra.
 */
import { moldeDoCorte } from "../motores/corteAama";
import { riscoParaDXF, riscoParaPLT } from "../motores/corteExportar";
import { caixaDosPontos, conferirRisco, pecasDaUnidade } from "../motores/corteGeometria";
import { pontoDentro } from "../motores/moldes";
import { giroDaPosicao } from "../motores/exportarEncaixe";
import { adivinharPapel, lerArquivos } from "../telas/corte/lerMolde";

export const ehArquivoDeCorte = (f) => /\.(plt|hpgl|dxf)$/i.test(f.name);
/** O `.adsx` da Audaces: nomes, tamanhos e quantidades do PLT que vem junto. */
export const ehGabarito = (f) => /\.adsx$/i.test(f.name);

/** O nome na lista: "Frente · M". */
export const nomeDoMolde = (m) => (m.tamanho === "único" ? m.nome : `${m.nome} · ${m.tamanho}`);

const semExtensao = (f) => f.name.replace(/\.[^.]+$/, "").toLowerCase();
/** O gabarito deste desenho: o de mesmo nome ou, com um de cada, ele. */
export function gabaritoDe(file, gabaritos, desenhos) {
  return gabaritos.find((g) => semExtensao(g) === semExtensao(file))
    || (gabaritos.length === 1 && desenhos.length === 1 ? gabaritos[0] : undefined);
}

/** `{ pecas: [{ nome, tamanho, quantidade, contorno, furos, piques, fio, largura, altura }], avisos, origem }` */
export async function lerMoldeDeCorte(file, gabarito) {
  const lido = await lerArquivos([file, gabarito].filter(Boolean));
  // No molde graduado os contornos vêm soltos, na posição do arquivo: o miúdo DENTRO de
  // uma peça é letra ou marca dela. O miúdo de fora é peça (bolso, gola) e fica.
  const grandes = lido.pecas.filter((p) => p.usar);
  const usadas = lido.grade.length === 1 ? lido.pecas : lido.pecas.filter((p) => p.usar
    || (!gabarito && !Object.values(p.porTamanho).some((l) => grandes.some((g) => Object.values(g.porTamanho).some((m) => pontoDentro(l.pontos[0], m.pontos))))));
  // Arquivo que não diz nomes nem tamanhos é o caso comum: a tela conta isso num recado de
  // canto, e não na janela de aviso.
  const comum = /^(O PLT não diz|Este arquivo não diz)|entram como peças avulsas/;
  const avisos = lido.avisos.filter((a) => !comum.test(a));
  const molde = moldeDoCorte({
    nome: lido.nome, tamanhos: lido.grade, base: lido.grade[lido.base], origem: lido.origem, papelDe: adivinharPapel,
    pecas: usadas.map((p) => ({ ...p, porTamanho: Object.fromEntries(Object.entries(p.porTamanho).map(([i, l]) => [lido.grade[Number(i)], l])) })),
  });
  return { pecas: lido.grade.flatMap((t) => pecasDaUnidade(molde.pecas, t)), avisos, origem: lido.origem };
}

/** O molde de uma linha da lista, com o giro e a medida que ela tem agora. */
export function moldeNaMedida(peca) {
  const { contorno, furos, largura, altura } = pecaPosta({ item: { ...peca, bordaCm: 0 }, rot: 0, largura: peca.largura, altura: peca.altura }).peca;
  return { contorno, furos, largura, altura };
}

/** O molde desta posição como ficou na mesa: girado e na medida da linha, com o canto no zero. */
function pecaPosta(p) {
  const { molde } = p.item;
  const giro = giroDaPosicao(p);
  const girar = ({ x, y }) => (giro === 90 ? { x: -y, y: x } : giro === 180 ? { x: -x, y: -y } : giro === 270 ? { x: y, y: -x } : { x, y });
  const c = caixaDosPontos(molde.contorno.map(girar));
  const borda = p.item.bordaCm || 0;
  const largura = p.largura - 2 * borda, altura = p.altura - 2 * borda;
  // A medida só muda quando a pessoa a mudou na janela da peça.
  const fx = largura / (c.x1 - c.x0), fy = altura / (c.y1 - c.y0);
  const levar = (q) => { const g = girar(q); return { x: (g.x - c.x0) * fx, y: (g.y - c.y0) * fy }; };
  return {
    borda,
    peca: {
      nome: molde.nome, tamanho: molde.tamanho, copias: 1, largura, altura,
      contorno: molde.contorno.map(levar), furos: molde.furos.map((f) => f.map(levar)),
      piques: molde.piques.map((s) => s.map(levar)), fio: molde.fio.map(levar),
    },
  };
}

/** O risco (ou uma bancada dele) para `corteExportar` e para a conferência. */
export function montarRisco(posicoes, larguraUtil, comprimento, topo = 0) {
  const postas = posicoes.map(pecaPosta);
  return {
    larguraUtil, comprimento, pecas: postas.map((x) => x.peca),
    posicoes: posicoes.map((p, i) => ({ peca: i, x: p.x + postas[i].borda, y: p.y - topo + postas[i].borda, rot: 0 })),
  };
}

/** Pares de peças que se cruzam no contorno exato. */
export const cruzamentosDoRisco = (risco) => conferirRisco(risco).erros.filter((e) => e.tipo === "sobreposicao");

export const arquivoDoRisco = (risco, formato) => new Blob([formato === "dxf" ? riscoParaDXF(risco) : riscoParaPLT(risco)]);
