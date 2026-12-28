/**
 * ===========================================================================
 * O RISCO PARA FORA — PLT (plotter) e DXF (mesa de corte e CAD)
 * ===========================================================================
 *
 * Em tamanho real. O arquivo sai deitado, como o plotter espera: o COMPRIMENTO
 * do risco no X e a largura do tecido no Y. A troca é um giro de 90°, e não um
 * espelho — peça espelhada aqui sairia cortada do lado errado.
 *
 * `risco`: `{ nome, larguraUtil, comprimento, pecas, posicoes }`.
 */
import { pontoNoTecido, caixaDosPontos } from "./corteGeometria";

/** (x na largura, y no comprimento, para baixo) → (comprimento, largura), para cima. */
const deitar = (p) => ({ x: p.y, y: p.x });

function desenhos(risco) {
  return risco.posicoes.map((pos) => {
    const peca = risco.pecas[pos.peca];
    const levar = (p) => deitar(pontoNoTecido(p, peca, pos));
    const contorno = peca.contorno.map(levar);
    const c = caixaDosPontos(contorno);
    return {
      contorno,
      furos: (peca.furos || []).map((f) => f.map(levar)),
      piques: (peca.piques || []).map((s) => s.map(levar)),
      fio: (peca.fio || []).map(levar),
      texto: semAcento(`${peca.nome} ${peca.tamanho}`),
      centro: { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 },
    };
  });
}

/** Plotter e DXF R12 só garantem ASCII. */
const semAcento = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "?");

/** HP-GL: 400 unidades por centímetro. Caneta 1 corta, caneta 2 marca. */
export function riscoParaPLT(risco) {
  const u = (p) => `${Math.round(p.x * 400)},${Math.round(p.y * 400)}`;
  const traco = (pontos, fecha) => {
    const resto = fecha ? [...pontos.slice(1), pontos[0]] : pontos.slice(1);
    return `PU${u(pontos[0])};PD${resto.map(u).join(",")};PU;`;
  };
  const linhas = ["IN;PA;SP2;"];
  const pecas = desenhos(risco);
  for (const d of pecas) {
    if (d.fio.length === 2) linhas.push(traco(d.fio, false));
    linhas.push(`PU${u(d.centro)};SI0.3,0.45;LB${d.texto}\x03`);
  }
  linhas.push("SP1;");
  for (const d of pecas) {
    d.piques.forEach((s) => linhas.push(traco(s, false)));
    d.furos.forEach((f) => linhas.push(traco(f, true)));
    linhas.push(traco(d.contorno, true));
  }
  linhas.push("PU0,0;SP0;");
  return linhas.join("\n");
}

/** DXF R12 em milímetros, com as camadas do AAMA: 1 corte, 4 pique, 7 fio, 11 furo, 15 texto. */
export function riscoParaDXF(risco) {
  const s = [];
  const par = (c, v) => { s.push(String(c), String(v)); };
  const mm = (v) => (Math.round(v * 100000) / 10000).toFixed(4);
  const ponto = (p) => { par(10, mm(p.x)); par(20, mm(p.y)); par(30, "0.0"); };
  const polilinha = (pontos, camada) => {
    par(0, "POLYLINE"); par(8, camada); par(66, 1); par(70, 1); par(10, "0.0"); par(20, "0.0"); par(30, "0.0");
    pontos.forEach((p) => { par(0, "VERTEX"); par(8, camada); ponto(p); });
    par(0, "SEQEND"); par(8, camada);
  };
  const linha = ([a, b], camada) => {
    par(0, "LINE"); par(8, camada); ponto(a); par(11, mm(b.x)); par(21, mm(b.y)); par(31, "0.0");
  };
  par(0, "SECTION"); par(2, "HEADER"); par(9, "$ACADVER"); par(1, "AC1009"); par(9, "$INSUNITS"); par(70, 4); par(0, "ENDSEC");
  par(0, "SECTION"); par(2, "ENTITIES");
  for (const d of desenhos(risco)) {
    polilinha(d.contorno, "1");
    d.furos.forEach((f) => polilinha(f, "11"));
    d.piques.forEach((q) => linha(q, "4"));
    if (d.fio.length === 2) linha(d.fio, "7");
    par(0, "TEXT"); par(8, "15"); ponto(d.centro); par(40, "8.0"); par(1, d.texto);
  }
  par(0, "ENDSEC"); par(0, "EOF");
  return s.join("\r\n") + "\r\n";
}
