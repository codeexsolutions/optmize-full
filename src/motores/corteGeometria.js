/**
 * ===========================================================================
 * O CORTE EM GEOMETRIA — do molde graduado às peças do risco, em centímetros
 * ===========================================================================
 *
 * O Encaixe nasceu para ARTE: a peça chega como imagem e a silhueta sai dos
 * pixels. No corte têxtil a peça já é um contorno exato, e passá-la por uma
 * imagem jogaria fora a precisão que o molde tem. Aqui o contorno entra direto
 * na grade do motor (`rasterizarPoligono`, o mesmo caminho da bancada), e o que
 * o motor devolve é conferido de novo NOS POLÍGONOS, sem grade nenhuma.
 *
 * AS COORDENADAS são as do motor: x atravessa a largura do tecido, y anda no
 * comprimento e cresce para baixo. O FIO corre no comprimento (y).
 */
import { mascarasDeSilhueta, rasterizarPoligono, gradeDaPeca } from "./encaixeMascara";
import { desenhoDaPeca, marcacoesPadrao, nosDoPoligono, pecasParaOEncaixe } from "./montagem";

const EPS = 1e-6;
const arredondar4 = (v) => Math.round(v * 10000) / 10000;

export function caixaDosPontos(pontos) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pontos) {
    if (p.x < x0) x0 = p.x;
    if (p.x > x1) x1 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1 };
}

export function areaDoContorno(pontos) {
  let soma = 0;
  for (let i = 0; i < pontos.length; i++) {
    const a = pontos[i], b = pontos[(i + 1) % pontos.length];
    soma += a.x * b.y - b.x * a.y;
  }
  return Math.abs(soma / 2);
}

/** Aplica `mover` a tudo o que a peça desenha e a encosta no canto. */
function transformar(peca, mover) {
  const contorno = peca.contorno.map(mover);
  const c = caixaDosPontos(contorno);
  const canto = (p) => ({ x: arredondar4(p.x - c.x0), y: arredondar4(p.y - c.y0) });
  const levar = (p) => canto(mover(p));
  return {
    ...peca,
    contorno: contorno.map(canto),
    furos: peca.furos.map((f) => f.map(levar)),
    piques: peca.piques.map((s) => s.map(levar)),
    fio: peca.fio.map(levar),
    largura: arredondar4(c.x1 - c.x0),
    altura: arredondar4(c.y1 - c.y0),
  };
}

/**
 * As peças de UMA unidade do tamanho pedido, prontas para o risco: com o fio no
 * comprimento do tecido, o par espelhado separado em duas peças e o contorno já
 * aumentado pelo encolhimento.
 *
 * O encolhimento é do TECIDO: se ele perde 5% no comprimento, a peça é cortada
 * com 1/(1 − 0,05) da medida, para chegar certa depois.
 */
export function pecasDaUnidade(pecasDoMolde, tamanho, { encolheComprimento = 0, encolheLargura = 0 } = {}) {
  const fatorX = 1 / (1 - encolheLargura / 100);
  const fatorY = 1 / (1 - encolheComprimento / 100);
  const doTamanho = pecasDoMolde
    .filter((p) => p.tamanho === tamanho && Array.isArray(p.contorno) && p.contorno.length >= 3)
    .map((p) => (p.marcacoes ? p : { ...p, marcacoes: marcacoesPadrao(nosDoPoligono(p.contorno)) }));

  return pecasParaOEncaixe(doTamanho).map((p) => {
    const espelhada = / \(espelhada\)$/.test(p.nome || "") && p.marcacoes.espelhar;
    const nos = Array.isArray(p.nos) && p.nos.length >= 3 ? p.nos : nosDoPoligono(p.contorno);
    const desenho = desenhoDaPeca({ ...p, nos });
    // `pecasParaOEncaixe` espelha o contorno e os furos; os piques e o fio vêm
    // dos nós, que continuam do lado de cá.
    const lado = (pt) => (espelhada ? { x: p.largura - pt.x, y: pt.y } : { x: pt.x, y: pt.y });
    const angulo = ((p.marcacoes.fio?.angulo || 0) * (espelhada ? -1 : 1) * Math.PI) / 180;
    const cos = Math.cos(angulo), sen = Math.sin(angulo);
    // O fio guarda a direção como (sen a, cos a); esta volta a leva a (0, 1).
    const girar = (pt) => ({ x: (pt.x * cos - pt.y * sen) * fatorX, y: (pt.x * sen + pt.y * cos) * fatorY });
    return transformar({
      nome: p.nome || p.papel,
      papel: p.papel,
      tamanho,
      quantidade: p.quantidade,
      contorno: p.contorno,
      furos: p.furos || [],
      piques: desenho.piques.map((q) => [lado(q.de), lado(q.ate)]),
      fio: desenho.fio ? desenho.fio.linha.map(lado) : [],
    }, girar);
  });
}

/** Peças e área de tecido (cm²) de uma unidade, por tamanho. */
export function resumoDaUnidade(pecas) {
  return {
    pecas: pecas.reduce((s, p) => s + p.quantidade, 0),
    area: pecas.reduce((s, p) => s + p.quantidade * areaDoContorno(p.contorno), 0),
  };
}

/**
 * As peças do risco: a composição (`{ P: 1, M: 2 }`) vezes as peças de cada
 * tamanho. Uma linha por peça diferente; `copias` diz quantas vão no risco.
 */
export function pecasDoRisco(composicao, pecasPorTamanho) {
  const lista = [];
  for (const [tamanho, vezes] of Object.entries(composicao)) {
    if (!(vezes > 0)) continue;
    for (const p of pecasPorTamanho[tamanho] || []) lista.push({ ...p, copias: p.quantidade * vezes });
  }
  return lista;
}

/**
 * A célula do corte. Mais fina que a do Encaixe de arte quando a folga é
 * pequena: com folga zero a `grade()` de lá usa célula de até 6 mm, e cada peça
 * engordaria quase isso. Até 1600 colunas, o máximo que a bancada já mediu.
 */
export function gradeDoCorte(larguraUtil, folga) {
  const piso = Math.max(0.1, larguraUtil / 1600);
  if (!(folga > 0)) return { passo: piso, raio: 0 };
  const metade = folga / 2;
  const alvo = Math.max(piso, 0.2);
  const partes = Math.max(1, Math.ceil(metade / alvo - 1e-9));
  const passo = metade / partes;
  if (passo >= piso) return { passo, raio: partes };
  return { passo: piso, raio: Math.ceil(metade / piso - 1e-9) };
}

/** As peças do risco como o motor as recebe, uma por cópia. */
export function itensParaOMotor(pecas, { passo, raio, giro }) {
  return pecas.flatMap((peca, indice) => {
    const { cols, rows } = gradeDaPeca(peca, passo);
    const poligono = peca.contorno.map((p) => [p.x / (cols * passo), p.y / (rows * passo)]);
    const mascaras = mascarasDeSilhueta({ bits: rasterizarPoligono(poligono, cols, rows), modo: "alfa" },
      cols, rows, passo, raio, { largura: peca.largura, altura: peca.altura });
    // A área é a do polígono, e não a das células: é ela que dá o
    // aproveitamento de verdade.
    mascaras.areaReal = areaDoContorno(peca.contorno);
    return Array.from({ length: peca.copias }, (_, i) => ({
      indice, copia: i + 1, nome: `${peca.nome} ${peca.tamanho}`, qtd: peca.copias, giro,
      largura: peca.largura, altura: peca.altura, mascaras, ocupacao: mascaras.ocupacao, grupo: null,
    }));
  });
}

/** Leva um ponto da peça ao tecido, pela posição (canto e giro de 0° ou 180°). */
export function pontoNoTecido(p, peca, posicao) {
  return posicao.rot === 180
    ? { x: posicao.x + peca.largura - p.x, y: posicao.y + peca.altura - p.y }
    : { x: posicao.x + p.x, y: posicao.y + p.y };
}

export const contornoNoTecido = (peca, posicao) => peca.contorno.map((p) => pontoNoTecido(p, peca, posicao));

/**
 * O que se guarda do resultado: índice da peça, canto e giro — e o risco
 * começando no zero do comprimento, para a medida ser a das peças.
 */
export function posicoesDoResultado(resultado) {
  const cruas = resultado.posicoes.map((p) => ({ peca: p.item.indice, x: p.x, y: p.y, rot: p.rot || 0 }));
  return encostarNoInicio(cruas);
}

export function encostarNoInicio(posicoes) {
  // O contorno mora encostado no canto da caixa, então o canto É a peça.
  const topo = posicoes.reduce((m, p) => Math.min(m, p.y), Infinity);
  return posicoes.map((p) => ({ ...p, x: arredondar4(p.x), y: arredondar4(p.y - topo) }));
}

// ==================== A CONFERÊNCIA NOS POLÍGONOS ====================

function dentroDoPoligono(p, pol) {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}

/** Um ponto com certeza de dentro: o meio do trecho mais largo na altura do meio. */
function pontoInterno(pol) {
  const c = caixaDosPontos(pol);
  let melhor = null;
  for (const f of [0.5, 0.31, 0.73]) {
    const y = c.y0 + (c.y1 - c.y0) * f + 1.7e-5;
    const xs = [];
    for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
      const a = pol[i], b = pol[j];
      if ((a.y > y) !== (b.y > y)) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const l = xs[k + 1] - xs[k];
      if (!melhor || l > melhor.l) melhor = { l, p: { x: (xs[k] + xs[k + 1]) / 2, y } };
    }
  }
  return melhor ? melhor.p : pol[0];
}

function distanciaAoSegmento(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const t = d2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function cruzam(a, b, c, d) {
  const lado = (p, q, r) => {
    const v = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    // Encostar não é cruzar: a tolerância é em distância, e não em área.
    const n = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return Math.abs(v / n) < 1e-4 ? 0 : v;
  };
  return lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0;
}

/** A menor distância entre dois polígonos; −1 quando um entra no outro. */
export function distanciaEntre(P, Q, ateOnde = Infinity) {
  if (dentroDoPoligono(pontoInterno(P), Q) || dentroDoPoligono(pontoInterno(Q), P)) return -1;
  const cq = caixaDosPontos(Q);
  let menor = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    if (Math.max(a.x, b.x) < cq.x0 - ateOnde || Math.min(a.x, b.x) > cq.x1 + ateOnde
      || Math.max(a.y, b.y) < cq.y0 - ateOnde || Math.min(a.y, b.y) > cq.y1 + ateOnde) continue;
    for (let j = 0; j < Q.length; j++) {
      const c = Q[j], d = Q[(j + 1) % Q.length];
      if (cruzam(a, b, c, d)) return -1;
      const m = Math.min(distanciaAoSegmento(a, c, d), distanciaAoSegmento(b, c, d),
        distanciaAoSegmento(c, a, b), distanciaAoSegmento(d, a, b));
      if (m < menor) menor = m;
    }
  }
  return menor;
}

/**
 * O risco conferido peça por peça, no contorno exato. Não depende do motor: é
 * a mesma conta para o risco calculado e para o mexido à mão.
 *
 * `{ valido, erros: [{ tipo, a, b? }], comprimento, areaPecas, aproveitamento,
 * menorDistancia }`. `a` e `b` são posições na lista. `aproveitamento` é sobre
 * a largura útil, de 0 a 1.
 */
export function conferirRisco({ pecas, posicoes, larguraUtil, folga = 0, giro = "180", comprimentoMaximo = null }) {
  const erros = [];
  const contagem = pecas.map(() => 0);
  const postas = posicoes.map((p, i) => {
    const peca = pecas[p.peca];
    if (!peca) { erros.push({ tipo: "peca-desconhecida", a: i }); return null; }
    contagem[p.peca]++;
    if (p.rot !== 0 && !(p.rot === 180 && giro === "180")) erros.push({ tipo: "giro-proibido", a: i });
    const contorno = contornoNoTecido(peca, p);
    const caixa = caixaDosPontos(contorno);
    if (caixa.x0 < -1e-3 || caixa.x1 > larguraUtil + 1e-3 || caixa.y0 < -1e-3) erros.push({ tipo: "fora-do-tecido", a: i });
    return { contorno, caixa, area: areaDoContorno(peca.contorno) };
  });
  pecas.forEach((p, i) => {
    if (contagem[i] !== p.copias) erros.push({ tipo: "quantidade", a: i, esperada: p.copias, achada: contagem[i] });
  });

  const ordem = postas.map((_, i) => i).filter((i) => postas[i]).sort((a, b) => postas[a].caixa.y0 - postas[b].caixa.y0);
  let menorDistancia = Infinity;
  for (let i = 0; i < ordem.length; i++) {
    const A = postas[ordem[i]];
    for (let j = i + 1; j < ordem.length; j++) {
      const B = postas[ordem[j]];
      if (B.caixa.y0 > A.caixa.y1 + folga + EPS) break;
      if (B.caixa.x0 > A.caixa.x1 + folga + EPS || A.caixa.x0 > B.caixa.x1 + folga + EPS) continue;
      const d = distanciaEntre(A.contorno, B.contorno, folga + 1);
      menorDistancia = Math.min(menorDistancia, Math.max(0, d));
      if (d < 0) erros.push({ tipo: "sobreposicao", a: ordem[i], b: ordem[j] });
      // Um centésimo de milímetro: o arredondamento de quatro casas.
      else if (d < folga - 1e-3) erros.push({ tipo: "folga", a: ordem[i], b: ordem[j], distancia: d });
    }
  }

  const uteis = postas.filter(Boolean);
  const comprimento = uteis.reduce((m, p) => Math.max(m, p.caixa.y1), 0);
  const areaPecas = uteis.reduce((s, p) => s + p.area, 0);
  if (comprimentoMaximo && comprimento > comprimentoMaximo + 1e-3) erros.push({ tipo: "maior-que-a-mesa" });
  return {
    valido: erros.length === 0,
    erros,
    comprimento: arredondar4(comprimento),
    areaPecas,
    aproveitamento: comprimento > 0 ? areaPecas / (comprimento * larguraUtil) : 0,
    menorDistancia: Number.isFinite(menorDistancia) ? menorDistancia : null,
  };
}
