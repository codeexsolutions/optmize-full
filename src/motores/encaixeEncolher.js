/**
 * ===========================================================================
 * ENCOLHER O ROLO — a ponte entre o motor e o sparrow
 * ===========================================================================
 *
 * O motor monta o encaixe peça por peça e sacode a ordem da fila. Esse jeito
 * de encaixar chegou num platô: em 2026-09-21 o pedido de produção
 * (`producao-avulsa`, 175 peças, 179 cm, 4 mm) deu 32,300 m com 3 s por fatia
 * e os MESMOS 32,300 m com 300 s. A varredura de 17/09 já dizia que ajuste de
 * busca não rendia mais; faltava saber se havia tecido para ganhar de OUTRO
 * jeito.
 *
 * Havia. O sparrow (github.com/JeroenGar/sparrow, licença MIT) parte de um
 * encaixe pronto, encurta o rolo, deixa as peças que ficaram de fora entrarem
 * por cima das outras e vai empurrando e virando peça até a sobreposição
 * sumir; conseguindo, encurta de novo. Medido no mesmo pedido, 5 minutos de
 * cada lado:
 *
 *   nosso motor                                   32,300 m
 *   sparrow nas NOSSAS máscaras (esta ponte)      31,394 m   -2,8%
 *   sparrow nos contornos exatos                  31,154 m   -3,6%
 *
 * A linha do meio é a que interessa: as peças exatamente como o motor as
 * enxerga, e o resultado passou pela trava da produção sem um par sobreposto.
 * (Os 0,8% da última linha pedem que a trava confira contorno em vez de
 * célula — fica para depois.)
 *
 * O sparrow roda em WebAssembly (`wasm-encolher/`, compilado por
 * `npm run build:encolher`). Aqui mora só a tradução, em funções puras:
 *
 *   máscara → polígono     o contorno em escada do topo/base por coluna
 *   peças → tipos          um tipo do sparrow por silhueta (e giro)
 *   encaixe → partida      o nosso encaixe no formato dele
 *   solução → encaixe      a volta, VALIDADA antes de valer
 *
 * ---------------------------------------------------------------------------
 * OS DOIS QUADROS
 * ---------------------------------------------------------------------------
 *
 * No motor, a coluna atravessa o rolo e a linha corre ao longo dele. No
 * sparrow, a altura da faixa é fixa e a largura é o que ele encolhe. Então o
 * quadro dele é o nosso TRANSPOSTO: (xs, ys) = (linha, coluna), e a altura da
 * faixa é a largura do rolo em células. A unidade é a célula da grade
 * (`passo`), e a folga já está dentro da máscara — a peça já chega engordada.
 *
 * A transposição espelha, e espelho inverte o sentido do giro: o nosso 90° é
 * o -90° dele, e o nosso 270° é o 90° dele. O 180° não tem sentido e passa
 * igual. `bancada/conferir-encolher.js` prova isto célula por célula.
 *
 * ---------------------------------------------------------------------------
 * POR QUE A VOLTA É CONFERIDA, E NÃO CONFIADA
 * ---------------------------------------------------------------------------
 *
 * O sparrow trabalha em ponto flutuante e a peça do motor mora em célula
 * inteira. Arredondar a origem de cada peça para a célula mais próxima não
 * cria sobreposição quando há folga positiva entre as peças (num eixo em que
 * elas estão separadas, a folga continua >= 0 depois do arredondamento) — e é
 * para isso que o sparrow roda com uma separação mínima de 0,01 célula. Mesmo
 * assim, TODO encaixe que volta passa pelo `acharSobreposicao`, a trava que
 * segura a produção, e por uma contagem de peças. O que falhar é ignorado e
 * vale o último que passou; se nenhum passar, vale o da busca. Nunca sai pior
 * que hoje.
 */

import { agruparPorSilhueta, colunasDoTecido, consumoDoFundo } from "./encaixeMotor";
import { rotacoesDe } from "./encaixeGiro";
import { acharSobreposicao } from "./encaixeSobreposicao";
import iniciarCola, {
  initSync, encolher as encolherNoWasm, estatisticas as estatisticasDoWasm,
} from "./encolher/encolher.js";

// ==================== OS AJUSTES ====================

/** Distância mínima entre peças no sparrow, em células: a margem do arredondamento. */
export const ENCOLHER_SEPARACAO = 0.01;
/** A fração do relógio do sparrow que vai para a compressão final (o padrão dele). */
export const ENCOLHER_FRACAO_COMPRESSAO = 0.2;
/** Os "workers" do separador do sparrow. Em wasm32 eles se revezam numa thread. */
export const ENCOLHER_TRABALHADORES = 3;
/** Abaixo disto a segunda fase nem começa: o sparrow não chega a andar. */
export const ENCOLHER_MINIMO_MS = 3000;
/**
 * O que o worker gasta FORA do relógio do sparrow: montar as formas em
 * JavaScript (`tiposDoEncaixe`, ~0,1–0,2 s) e conferir a última volta. Sai do
 * tempo dado a ele, senão a segunda fase passaria do tempo que a pessoa pediu.
 *
 * Era 1,5 s, quando a importação do sparrow levava ~4 s e o relógio dele não
 * parava dentro de uma separação. Desde 2026-11-18 a importação custa ~0,75 s
 * e JÁ ESTÁ dentro do relógio do WASM, que agora para no prazo (ver
 * "O DESLOCAMENTO EM QUINA", em wasm-encolher/src/lib.rs, e o `[Optmize]` do
 * separator.rs), e o prazo do sparrow é contado de quando ele começa, depois
 * que os workers recebem as peças (`encolherEmParalelo`).
 */
export const ENCOLHER_RESERVA_MS = 500;

/**
 * Quanto do tempo de procura fica com a busca de hoje. O resto é do sparrow.
 *
 * A busca satura cedo: 3 s por fatia já davam os mesmos 32,300 m que 300 s
 * davam no pedido de produção. Então ela fica com pouco — 15% do tempo, entre
 * 3 e 20 segundos —, e o sparrow com o que sobra, que é onde está o tecido.
 */
export function tempoDaBusca(tempoTotalMs) {
  return Math.min(tempoTotalMs, Math.max(3000, Math.min(20000, tempoTotalMs * 0.15)));
}

// ==================== O GIRO ====================

/** Nosso giro → o do sparrow. A transposição inverte o sentido (ver o cabeçalho). */
export const GIRO_PARA_O_SPARROW = { 0: 0, 90: -90, 180: 180, 270: 90 };

/** O giro do sparrow (qualquer volta, qualquer sinal) → o nosso. */
export function giroDoSparrow(graus) {
  const g = ((Math.round(graus) % 360) + 360) % 360;
  if (g === 0) return 0;
  if (g === 180) return 180;
  return g === 270 ? 90 : 270;
}

// ==================== QUEM PODE ENCOLHER ====================

/**
 * Por que este encaixe NÃO vai para o sparrow — ou `null`, se vai.
 *
 * O que fica de fora nesta primeira versão, e por quê:
 *
 *   bancada   a peça não pode cruzar a linha entre duas mesas, e o sparrow não
 *             conhece linha proibida.
 *   grupos    a pessoa marcou peças para saírem perto umas das outras; o
 *             sparrow põe cada peça onde couber e espalharia o grupo.
 *   sobrou    peça que não coube nem na busca não cabe no sparrow.
 */
export function motivoParaNaoEncolher(itens, resultado, config) {
  const doTrabalho = motivoDoTrabalho(itens, config);
  if (doTrabalho) return doTrabalho;
  if (!resultado || !Array.isArray(resultado.posicoes) || resultado.posicoes.length === 0) {
    return "sem encaixe para encolher";
  }
  if (resultado.naoEncaixadas && resultado.naoEncaixadas.length > 0) return "peça que não coube";
  return null;
}

/**
 * A parte do motivo que não depende do encaixe — só do trabalho. É o que a
 * busca em paralelo pergunta ANTES de começar: sem segunda fase, a busca fica
 * com o tempo inteiro, em vez de parar em 15% dele para nada.
 */
export function motivoDoTrabalho(itens, config) {
  if ((Number(config && config.comprimentoBancada) || 0) > 0) return "bancada ligada";
  if (itens.some((item) => item.grupo)) return "grupos marcados";
  if (itens.some((item) => !item.mascaras || !item.mascaras.rotacoes || !item.mascaras.rotacoes[0])) {
    return "peça sem silhueta";
  }
  return null;
}

// ==================== A FORMA ====================

/**
 * O contorno em escada de uma máscara, no quadro do sparrow.
 *
 * No motor, a coluna `c` da peça ocupa as células de `topo[c]` a `base[c]`:
 * como polígono, é o retângulo [c, c+1] x [topo, base+1]. O contorno é a borda
 * de cima, da esquerda para a direita, e a de baixo, de volta.
 *
 * Esse polígono só é simples se toda coluna ENCOSTAR na vizinha. Silhueta de
 * uma peça só já é assim (a folga engorda em cruz, e cruz liga até o que se
 * tocava na diagonal). A arte partida não: ela tem coluna vazia no meio. A
 * coluna vazia ganha uma ponte de uma célula, e a coluna que não encosta na
 * vizinha é esticada até encostar. As duas coisas só ENGORDAM a peça — e peça
 * mais gorda no sparrow nunca vira sobreposição no motor, que confere com a
 * máscara de verdade.
 */
export function contornoEmEscada(m) {
  const topo = new Array(m.cols);
  const base = new Array(m.cols);
  for (let c = 0; c < m.cols; c++) {
    if (m.topo[c] >= 0) {
      topo[c] = m.topo[c];
      base[c] = m.base[c];
    } else if (c > 0) {
      // Ponte: uma célula na altura do topo da coluna anterior.
      topo[c] = topo[c - 1];
      base[c] = topo[c - 1];
    } else {
      // A máscara é recortada no que tem tecido, então a primeira coluna nunca
      // é vazia; se um dia for, a ponte nasce no topo.
      topo[c] = 0;
      base[c] = 0;
    }
    if (c > 0) {
      // Encostar na vizinha: os dois intervalos têm de dividir uma linha.
      if (topo[c] > base[c - 1]) topo[c] = base[c - 1];
      if (base[c] < topo[c - 1]) base[c] = topo[c - 1];
    }
  }

  const pontos = [];
  for (let c = 0; c < m.cols; c++) pontos.push([c, topo[c]], [c + 1, topo[c]]);
  for (let c = m.cols - 1; c >= 0; c--) pontos.push([c + 1, base[c] + 1], [c, base[c] + 1]);

  // Sem ponto repetido e sem ponto no meio de reta: o sparrow simplifica de
  // qualquer jeito, mas polígono enxuto custa menos para importar.
  const unicos = [];
  pontos.forEach((p) => {
    const u = unicos[unicos.length - 1];
    if (!u || u[0] !== p[0] || u[1] !== p[1]) unicos.push(p);
  });
  if (unicos.length > 1) {
    const a = unicos[0];
    const z = unicos[unicos.length - 1];
    if (a[0] === z[0] && a[1] === z[1]) unicos.pop();
  }
  const enxutos = unicos.filter((b, i) => {
    const a = unicos[(i - 1 + unicos.length) % unicos.length];
    const c = unicos[(i + 1) % unicos.length];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0;
  });

  // Transposto para o quadro do sparrow, no sentido anti-horário.
  let t = enxutos.map(([x, y]) => [y, x]);
  let area = 0;
  for (let i = 0; i < t.length; i++) {
    const [x1, y1] = t[i];
    const [x2, y2] = t[(i + 1) % t.length];
    area += x1 * y2 - x2 * y1;
  }
  if (area < 0) t = t.reverse();
  return t;
}

// ==================== O CONTORNO EXATO (P7) ====================

/**
 * Quantos vértices o contorno exato pode ter antes de ser engrossado. O
 * sparrow paga por vértice em cada teste de colisão; o contorno em escada de
 * uma peça grande em grade fina passa de milhares.
 */
export const CONTORNO_VERTICES_MAXIMO = 300;
/** Os blocos tentados para engrossar, em células: o menor que cabe no limite vence. */
const CONTORNO_BLOCOS = [1, 2, 3, 4, 6, 8, 12, 16];

/**
 * O CONTORNO EXATO DA PEÇA — a forma que o sparrow encaixa desde a P7.
 *
 * O `contornoEmEscada` dá ao sparrow o casco coluna por coluna: a cava de uma
 * camiseta vira área cheia (+8,6% de área na camiseta, +7,9% na regata). Aqui
 * vai a peça de verdade — a silhueta engordada pela folga, célula por célula
 * (`trechos` de cada coluna) —, e a volta é conferida contra a mesma coisa
 * (`acharSobreposicao` lê os trechos). Medido em 2026-09-21: o sparrow no
 * contorno exato rendia 0,8% a mais que nas máscaras.
 *
 * E OS GIROS DEITADOS VOLTAM. O casco de 90° não é o casco de 0° girado (ver
 * `giroConsistente`), mas a peça exata é: a máscara de cada giro sai de girar
 * a MESMA silhueta. Então o contorno de 0°, girado pelo sparrow, cobre a peça
 * exata de qualquer giro, e a peça com cava pode deitar na segunda fase.
 *
 * O polígono só pode ser MAIOR que a peça, nunca menor (peça mais gorda no
 * sparrow nunca vira sobreposição na trava):
 *
 *   - com os degraus mais baratos preenchidos quando passa do limite de
 *     vértices (ver `contornoPorFora`), ou, se isso não bastar, engrossado em
 *     blocos de `k` células (bloco com qualquer pedaço de peça é peça);
 *   - os buracos de dentro são preenchidos (ninguém encaixa dentro deles);
 *   - dois blocos que só se tocam pela quina ganham os outros dois — senão o
 *     contorno passaria duas vezes pelo mesmo ponto e não seria um polígono
 *     simples.
 *
 * Devolve `null` quando a peça tem partes soltas (letras de uma arte, por
 * exemplo): um polígono só não as descreve, e fica o contorno em escada.
 */
export function contornoExato(m, { pontes = true, maxVertices = CONTORNO_VERTICES_MAXIMO, porFora = true, info = null } = {}) {
  const C = m.cols;
  const R = m.rows;
  const fino = new Uint8Array(C * R);
  for (let c = 0; c < C; c++) {
    for (const [de, ate] of trechosDe(m, c)) {
      for (let y = de; y <= ate; y++) fino[y * C + c] = 1;
    }
  }
  // As partes soltas viram uma peça só, ligadas por pontes finas (ver `ligarPartes`).
  if (pontes) {
    const postas = ligarPartes(fino, C, R);
    if (info) info.partesSoltas = postas > 0;
  }
  if (porFora) {
    const justo = contornoPorFora(fino, C, R, maxVertices);
    if (justo) return noQuadroDoSparrow(justo);
  }
  for (const k of CONTORNO_BLOCOS) {
    const pontos = contornoEmBlocos(fino, C, R, k);
    if (pontos === null) return null;
    if (pontos.length <= maxVertices || k === CONTORNO_BLOCOS[CONTORNO_BLOCOS.length - 1]) {
      return noQuadroDoSparrow(pontos);
    }
  }
  return null;
}

/**
 * O CONTORNO SIMPLIFICADO POR FORA (2026-12-09).
 *
 * Com mais vértices que o teto, o contorno era refeito em blocos de 2, 3, 4...
 * células: a peça INTEIRA engrossa, até nos lados retos, para gastar menos
 * vértices nos trechos recortados. Aqui só engorda onde compensa: cada aresta
 * que tem um degrau do lado pode andar para fora até o degrau sumir, e isso
 * custa a área do retângulo varrido. Enchem-se primeiro os retângulos mais
 * baratos, até o contorno caber no teto.
 *
 * Só se ACRESCENTA célula, então a forma continua cobrindo a peça, e continua
 * retilínea (o `deslocar_em_quina` do WASM depende disso). Quem traça é o
 * `contornoEmBlocos` com bloco de 1: buraco e quina que aparecerem no caminho
 * são fechados por ele, e o polígono sai simples.
 *
 * Devolve `null` quando não dá para traçar, ou não chega ao teto.
 */
function contornoPorFora(fino, C, R, maxVertices) {
  const g = Uint8Array.from(fino);
  for (let volta = 0; volta < 200; volta++) {
    const p = contornoEmBlocos(g, C, R, 1);
    if (p === null) return null;
    const n = p.length;
    if (n <= maxVertices) return p;
    preencherBuracos(g, C, R);

    const candidatos = [];
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n];
      const b = p[i];
      const c = p[(i + 1) % n];
      const d = p[(i + 2) % n];
      // O contorno corre com a peça à direita (y para baixo): fora é a esquerda.
      const dx = Math.sign(c[0] - b[0]);
      const dy = Math.sign(c[1] - b[1]);
      const nx = dy;
      const ny = -dx;
      const antes = (a[0] - b[0]) * nx + (a[1] - b[1]) * ny;
      const depois = (d[0] - c[0]) * nx + (d[1] - c[1]) * ny;
      if (antes <= 0 && depois <= 0) continue;
      const anda = antes > 0 && depois > 0 ? Math.min(antes, depois) : Math.max(antes, depois);
      candidatos.push({
        i,
        custo: anda * (Math.abs(c[0] - b[0]) + Math.abs(c[1] - b[1])),
        x1: Math.min(b[0], c[0], b[0] + nx * anda), x2: Math.max(b[0], c[0], b[0] + nx * anda),
        y1: Math.min(b[1], c[1], b[1] + ny * anda), y2: Math.max(b[1], c[1], b[1] + ny * anda),
      });
    }
    candidatos.sort((q, w) => q.custo - w.custo);

    // Cada retângulo tira dois vértices. Um terço do que falta por volta: os
    // custos mudam conforme os vizinhos somem.
    let faltam = Math.max(1, Math.ceil((n - maxVertices) / 2 / 3));
    const mexidas = new Uint8Array(n);
    let encheu = false;
    for (const r of candidatos) {
      if (faltam === 0) break;
      if (mexidas[r.i] || mexidas[(r.i + 1) % n] || mexidas[(r.i + n - 1) % n]) continue;
      let vazio = true;
      for (let y = r.y1; y < r.y2 && vazio; y++) {
        for (let x = r.x1; x < r.x2; x++) if (g[y * C + x]) { vazio = false; break; }
      }
      if (!vazio) continue;
      for (let y = r.y1; y < r.y2; y++) g.fill(1, y * C + r.x1, y * C + r.x2);
      mexidas[r.i] = 1;
      encheu = true;
      faltam--;
    }
    if (!encheu) return null;
  }
  return null;
}

/**
 * AS PARTES SOLTAS LIGADAS POR PONTES (2026-11-18).
 *
 * Arte com partes soltas (letras, elementos separados — quase toda arte de
 * DTF) não tinha contorno exato: um polígono simples não descreve várias
 * partes, e ela ia para o sparrow com o casco em escada, que enche coluna por
 * coluna todo o vazio entre a primeira e a última parte. Medido no DTF do
 * dono: o casco da maior arte tinha 39% de vazio (a segunda, 24%), e as formas
 * do sparrow somavam 11,3% de área a mais que as peças.
 *
 * Aqui as partes são ligadas por PONTES de uma célula, pelo caminho mais curto
 * entre elas: uma busca em largura que sai de todas as partes ao mesmo tempo
 * pelas células vazias, onde duas frentes se encontram há um candidato a
 * ponte, e as pontes escolhidas formam a árvore geradora mínima entre as
 * partes (Kruskal). A peça vira uma só, quase do tamanho da arte. A ponte só
 * ENGORDA a peça — e peça mais gorda no sparrow nunca vira sobreposição na
 * trava, que confere a silhueta exata de cada giro, trecho a trecho.
 *
 * Mexe em `fino` (células da peça, linha a linha) e devolve quantas pontes pôs.
 */
export function ligarPartes(fino, C, R) {
  const N = C * R;
  const rotulo = new Int32Array(N).fill(-1);
  const pilha = [];
  let partes = 0;
  for (let i = 0; i < N; i++) {
    if (!fino[i] || rotulo[i] >= 0) continue;
    rotulo[i] = partes;
    pilha.push(i);
    while (pilha.length) {
      const j = pilha.pop();
      const x = j % C;
      if (x > 0 && fino[j - 1] && rotulo[j - 1] < 0) { rotulo[j - 1] = partes; pilha.push(j - 1); }
      if (x + 1 < C && fino[j + 1] && rotulo[j + 1] < 0) { rotulo[j + 1] = partes; pilha.push(j + 1); }
      if (j >= C && fino[j - C] && rotulo[j - C] < 0) { rotulo[j - C] = partes; pilha.push(j - C); }
      if (j + C < N && fino[j + C] && rotulo[j + C] < 0) { rotulo[j + C] = partes; pilha.push(j + C); }
    }
    partes++;
  }
  if (partes <= 1) return 0;

  // A busca em largura de todas as partes de uma vez, pelos vazios.
  const dono = new Int32Array(N).fill(-1);
  const pai = new Int32Array(N).fill(-1);
  const dist = new Int32Array(N);
  const fila = new Int32Array(N);
  let ini = 0;
  let fim = 0;
  for (let i = 0; i < N; i++) if (fino[i]) { dono[i] = rotulo[i]; fila[fim++] = i; }
  const candidatos = new Map();
  const visitar = (i, j) => {
    if (dono[j] < 0) {
      dono[j] = dono[i]; pai[j] = i; dist[j] = dist[i] + 1; fila[fim++] = j;
    } else if (dono[j] !== dono[i]) {
      const a = Math.min(dono[i], dono[j]);
      const b = Math.max(dono[i], dono[j]);
      const d = dist[i] + dist[j];
      const chave = a * partes + b;
      const atual = candidatos.get(chave);
      if (!atual || d < atual.d) candidatos.set(chave, { a, b, d, i, j });
    }
  };
  while (ini < fim) {
    const i = fila[ini++];
    const x = i % C;
    if (x > 0) visitar(i, i - 1);
    if (x + 1 < C) visitar(i, i + 1);
    if (i >= C) visitar(i, i - C);
    if (i + C < N) visitar(i, i + C);
  }

  // A árvore geradora mínima entre as partes, e as pontes dela.
  const raiz = Array.from({ length: partes }, (_, k) => k);
  const achar = (k) => { while (raiz[k] !== k) { raiz[k] = raiz[raiz[k]]; k = raiz[k]; } return k; };
  const tracar = (i) => { while (i >= 0 && !fino[i]) { fino[i] = 1; i = pai[i]; } };
  let pontes = 0;
  for (const c of [...candidatos.values()].sort((p, q) => p.d - q.d)) {
    const ra = achar(c.a);
    const rb = achar(c.b);
    if (ra === rb) continue;
    raiz[ra] = rb;
    tracar(c.i);
    tracar(c.j);
    pontes++;
    if (pontes === partes - 1) break;
  }
  return pontes;
}

/** Os trechos [de, ate] da coluna `c`: os guardados, ou o do topo/base. */
function trechosDe(m, c) {
  if (!m.faixas) return m.topo[c] < 0 ? [] : [[m.topo[c], m.base[c]]];
  const lista = [];
  for (let k = m.faixas.ini[c]; k < m.faixas.ini[c + 1]; k++) lista.push([m.faixas.de[k], m.faixas.ate[k]]);
  return lista;
}

/** O contorno da peça em blocos de `k` células, em células do quadro do motor, ou `null`. */
function contornoEmBlocos(fino, C, R, k) {
  const W = Math.ceil(C / k);
  const H = Math.ceil(R / k);
  const g = new Uint8Array(W * H);
  for (let y = 0; y < R; y++) {
    for (let x = 0; x < C; x++) if (fino[y * C + x]) g[Math.floor(y / k) * W + Math.floor(x / k)] = 1;
  }
  const em = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g[y * W + x] === 1;

  // Preencher os buracos e fechar as quinas, até nada mudar.
  for (let volta = 0; volta < W * H + 2; volta++) {
    preencherBuracos(g, W, H);
    let mudou = false;
    for (let y = 0; y + 1 < H; y++) {
      for (let x = 0; x + 1 < W; x++) {
        const a = g[y * W + x], b = g[y * W + x + 1], c = g[(y + 1) * W + x], d = g[(y + 1) * W + x + 1];
        if ((a && d && !b && !c) || (b && c && !a && !d)) {
          g[y * W + x] = 1; g[y * W + x + 1] = 1; g[(y + 1) * W + x] = 1; g[(y + 1) * W + x + 1] = 1;
          mudou = true;
        }
      }
    }
    if (!mudou) break;
  }

  // Uma peça só? (vizinhança de 4)
  let inicio = -1;
  let cheios = 0;
  for (let i = 0; i < g.length; i++) if (g[i]) { cheios++; if (inicio < 0) inicio = i; }
  if (inicio < 0) return null;
  const visto = new Uint8Array(g.length);
  const pilha = [inicio];
  visto[inicio] = 1;
  let alcancados = 0;
  while (pilha.length) {
    const i = pilha.pop();
    alcancados++;
    const x = i % W, y = (i - x) / W;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (!em(nx, ny)) continue;
      const j = ny * W + nx;
      if (!visto[j]) { visto[j] = 1; pilha.push(j); }
    }
  }
  if (alcancados !== cheios) return null;

  // As arestas da borda, todas no mesmo sentido; sem buraco e sem quina, cada
  // vértice tem exatamente uma aresta saindo, e elas formam um ciclo só.
  const saida = new Map();
  const chave = (x, y) => y * (W + 1) + x;
  const ligar = (x1, y1, x2, y2) => saida.set(chave(x1, y1), [x2, y2]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!g[y * W + x]) continue;
      if (!em(x, y - 1)) ligar(x, y, x + 1, y);
      if (!em(x + 1, y)) ligar(x + 1, y, x + 1, y + 1);
      if (!em(x, y + 1)) ligar(x + 1, y + 1, x, y + 1);
      if (!em(x - 1, y)) ligar(x, y + 1, x, y);
    }
  }
  const x0 = inicio % W;
  const y0 = (inicio - x0) / W;
  const ciclo = [];
  let atual = [x0, y0];
  for (let passos = 0; passos <= saida.size; passos++) {
    ciclo.push(atual);
    const prox = saida.get(chave(atual[0], atual[1]));
    if (!prox) return null;
    atual = prox;
    if (atual[0] === x0 && atual[1] === y0) break;
  }
  if (ciclo.length !== saida.size) return null;

  // Dos blocos para as células, sem passar da caixa da máscara, e sem ponto no
  // meio de reta.
  const pontos = ciclo.map(([x, y]) => [Math.min(x * k, C), Math.min(y * k, R)]);
  return pontos.filter((b, i) => {
    const a = pontos[(i - 1 + pontos.length) % pontos.length];
    const c = pontos[(i + 1) % pontos.length];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0;
  });
}

/** Marca como peça todo vazio que a borda não alcança. */
function preencherBuracos(g, W, H) {
  const fora = new Uint8Array(W * H);
  const pilha = [];
  const tentar = (x, y) => {
    const i = y * W + x;
    if (!g[i] && !fora[i]) { fora[i] = 1; pilha.push(i); }
  };
  for (let x = 0; x < W; x++) { tentar(x, 0); tentar(x, H - 1); }
  for (let y = 0; y < H; y++) { tentar(0, y); tentar(W - 1, y); }
  while (pilha.length) {
    const i = pilha.pop();
    const x = i % W, y = (i - x) / W;
    if (x > 0) tentar(x - 1, y);
    if (x + 1 < W) tentar(x + 1, y);
    if (y > 0) tentar(x, y - 1);
    if (y + 1 < H) tentar(x, y + 1);
  }
  for (let i = 0; i < g.length; i++) if (!g[i] && !fora[i]) g[i] = 1;
}

/** Do quadro do motor (coluna, linha) para o do sparrow (linha, coluna), anti-horário. */
function noQuadroDoSparrow(pontos) {
  let t = pontos.map(([x, y]) => [y, x]);
  let area = 0;
  for (let i = 0; i < t.length; i++) {
    const [x1, y1] = t[i];
    const [x2, y2] = t[(i + 1) % t.length];
    area += x1 * y2 - x2 * y1;
  }
  if (area < 0) t = t.reverse();
  return t;
}

// ==================== O GIRO QUE O SPARROW PODE USAR ====================

/**
 * O giro `rot` da peça é o giro RÍGIDO da máscara de 0°?
 *
 * O motor não guarda a silhueta: guarda o topo e a base de cada coluna — o
 * casco da peça coluna por coluna —, e guarda um casco POR GIRO, cada um
 * calculado na silhueta já girada. O sparrow, não: ele tem uma forma só e a
 * gira inteira.
 *
 * No 180° dá no mesmo, porque coluna continua coluna. No 90° e no 270°, a
 * coluna vira LINHA, e o casco de uma não é o casco da outra: a coluna que
 * atravessa a cava de uma regata enche a cava; a linha, não. Medido na prova
 * (`bancada/conferir-encolher.js`): a regata deitada errava 2.710 de 57.080
 * células — o sparrow poria uma peça onde a máscara do motor acusa outra.
 *
 * Então o giro deitado só vai para o sparrow quando os dois cascos coincidem,
 * e isso acontece exatamente quando a peça de 0° é convexa também por linha:
 * manga, gola, punho, retângulo. A peça "livre" com cava ou decote fica com 0°
 * e 180° na segunda fase, e segue com os quatro giros na busca. Nas peças de
 * malha (giro 180°), que são o pedido da produção, nada muda.
 */
export function giroConsistente(m0, m, rot) {
  if (!m0 || !m) return false;
  if (rot === 0 || rot === 180) return true;
  if (m.cols !== m0.rows || m.rows !== m0.cols) return false;
  for (let y = 0; y < m0.rows; y++) {
    // As colunas da máscara de 0° que cobrem a linha `y` têm de ser um
    // intervalo só — senão o casco girado não é casco de nada.
    let de = -1;
    let ate = -1;
    for (let x = 0; x < m0.cols; x++) {
      if (!(m0.topo[x] >= 0 && m0.topo[x] <= y && y <= m0.base[x])) continue;
      if (de < 0) de = x;
      else if (ate !== x - 1) return false;
      ate = x;
    }
    // Girada 90°, a linha `y` vira a coluna `rows-1-y` e as colunas viram as
    // linhas; girada 270°, vira a coluna `y`, com as linhas de trás para a frente.
    const coluna = rot === 90 ? m0.rows - 1 - y : y;
    if (de < 0) {
      if (m.topo[coluna] >= 0) return false;
      continue;
    }
    const topo = rot === 90 ? de : m0.cols - 1 - ate;
    const base = rot === 90 ? ate : m0.cols - 1 - de;
    if (m.topo[coluna] !== topo || m.base[coluna] !== base) return false;
  }
  return true;
}

// ==================== OS TIPOS DE PEÇA ====================

/**
 * Um tipo do sparrow por silhueta — e não por arquivo.
 *
 * É a mesma regra do agrupamento do motor (`agruparPorSilhueta`): mesmas
 * medidas, mesmo contorno coluna por coluna e mesmo giro. No pedido de
 * produção, 155 arquivos viram cinco tipos; o sparrow prepara cinco formas em
 * vez de 155, e as cópias de um tipo trocam de lugar entre si à vontade.
 *
 * `R` e `C` são as linhas e colunas da máscara de 0°: é em volta dela que o
 * sparrow gira a peça, e a tradução da posição precisa delas.
 *
 * Os giros são os permitidos (e não só os "úteis": a busca pode ter assentado
 * a peça num giro que tem a mesma pegada de outro, e a partida precisa dele),
 * menos os deitados que o sparrow não tem como representar — ver
 * `giroConsistente`.
 */
/*
 * OS GIROS DO CASCO EM ESCADA, NO MODO EXATO (2026-11-18).
 *
 * A peça com partes soltas (letras, elementos separados — quase toda arte de
 * DTF) não tem contorno exato e vai com o casco em escada. Até aqui ela ia SÓ
 * com os giros em que o casco é coerente (`giroConsistente`): 0° e 180°, na
 * prática. Isso vinha de quando a trava conferia o casco de cada giro; desde a
 * P7 ela confere a silhueta EXATA de cada giro, trecho a trecho, e a silhueta
 * de cada giro sai de girar a MESMA silhueta (ver `prepararMascara` e
 * `faixasDaColuna`, em encaixeMascara.js). O casco de 0° contém a silhueta de
 * 0°; girado rígido, contém a silhueta girada. Então qualquer giro permitido é
 * seguro no sparrow, e a volta continua passando pela trava.
 *
 * Medido no DTF do dono (58,5 cm, folga 0,2, giro livre, 35 peças): a busca
 * deita de 9 a 10 peças — inclusive as duas maiores — e, com o sparrow sem
 * esses giros, a partida era DESCARTADA (o sparrow montava a dele do zero e
 * perdia ~4 s só para voltar ao ponto da busca) e as peças grandes ficavam
 * presas em pé o tempo todo.
 *
 * `girosDaEscada: "consistentes"` volta ao de antes (para medir os dois).
 * No modo não exato (`exato = false`, o caminho de antes da P7) nada muda.
 */
export function tiposDoEncaixe(itens, exato = true, { girosDaEscada = "todos", pontes = true, maxVertices, porFora = true } = {}) {
  const tipos = [];
  agruparPorSilhueta(itens).forEach((balde) => {
    const primeira = balde.itens[0];
    const rotacoes = primeira.mascaras.rotacoes;
    const m0 = rotacoes[0];
    // P7: o contorno exato, que vale para os quatro giros (ver `contornoExato`).
    // Sem ele (peça com partes soltas, ou desligado), o casco em escada e só
    // os giros em que ele é consistente — o caminho de antes.
    //
    // Peça sem cava (nenhuma coluna com dois trechos) cujo casco gira junto em
    // todos os giros permitidos: o casco em escada JÁ É a peça exata, e não
    // passa pelo engrosso de vértices. Fica com ele.
    //
    // E SÓ QUANDO LIBERA GIRO (medido em 2026-11-10, bancada/conferir-exato.js,
    // 60 s, 3 sementes, portfólio da produção): no giro livre o contorno exato
    // deixa a peça com cava deitar e rendeu −2,9%, −1,3% e −2,2%; na malha
    // (só 180°) ficou no ruído (+0,49%, −0,22%, +0,26%), porque o polígono
    // com mais vértices dá menos voltas ao sparrow no mesmo relógio. Então,
    // quando o casco já pode todos os giros pedidos, fica o casco — e o motor
    // faz exatamente o de antes. Contorno com menos vértices (simplificar por
    // fora) é o próximo passo para a cava render também na malha.
    const permitidos = rotacoesDe(primeira).filter((rot) => !!rotacoes[rot]);
    const cascoBasta = permitidos.every((rot) => giroConsistente(m0, rotacoes[rot], rot));
    const info = {};
    const forma = exato && !cascoBasta ? contornoExato(m0, { pontes, maxVertices, porFora, info }) : null;
    // Ver "OS GIROS DO CASCO EM ESCADA, NO MODO EXATO", logo acima.
    const todosOsGiros = forma || (exato && girosDaEscada !== "consistentes");
    tipos.push({
      id: tipos.length,
      itens: balde.itens,
      rotacoes: todosOsGiros
        ? permitidos
        : rotacoesDe(primeira).filter((rot) => giroConsistente(m0, rotacoes[rot], rot)),
      R: m0.rows,
      C: m0.cols,
      forma: forma || contornoEmEscada(m0),
      exato: !!forma,
      // A arte tem partes soltas, ligadas por pontes (ver `ligarPartes`).
      partesSoltas: !!info.partesSoltas,
    });
  });
  return tipos;
}

/** A instância do sparrow (o `ExtSPInstance` do jagua-rs). */
export function instanciaDoSparrow(tipos, colsTecido) {
  return {
    name: "encaixe",
    items: tipos.map((tipo) => ({
      id: tipo.id,
      demand: tipo.itens.length,
      allowed_orientations: tipo.rotacoes.map((rot) => GIRO_PARA_O_SPARROW[rot]),
      shape: { type: "simple_polygon", data: tipo.forma },
    })),
    strip_height: colsTecido,
  };
}

// ==================== A POSIÇÃO ====================

/**
 * Nossa peça — giro e canto da máscara em células — no jeito do sparrow.
 *
 * O sparrow gira o contorno de 0° em volta da origem e depois translada. A
 * máscara girada do motor ocupa colunas [col, col+largura) e linhas
 * [lin, lin+altura); a translação é a que põe o contorno girado exatamente
 * ali. As quatro contas saem de girar a caixa [0, R] x [0, C] do quadro dele.
 */
export function transformacaoDoSparrow(rot, col, lin, R, C) {
  let translation;
  if (rot === 0) translation = [lin, col];
  else if (rot === 180) translation = [lin + R, col + C];
  else if (rot === 90) translation = [lin, col + R];
  else translation = [lin + C, col];
  return { rotation: GIRO_PARA_O_SPARROW[rot], translation };
}

/** A volta: a transformação do sparrow → nosso giro e canto, em células inteiras. */
export function colocacaoDoSparrow(transformacao, R, C) {
  const rot = giroDoSparrow(transformacao.rotation);
  const [tx, ty] = transformacao.translation;
  let lin;
  let col;
  if (rot === 0) { lin = tx; col = ty; }
  else if (rot === 180) { lin = tx - R; col = ty - C; }
  else if (rot === 90) { lin = tx; col = ty - R; }
  else { lin = tx - C; col = ty; }
  return { rot, col: Math.round(col), lin: Math.round(lin) };
}

// ==================== O ENCAIXE DE PARTIDA ====================

/**
 * O encaixe da busca no formato do sparrow (o `ExtSPSolution` do jagua-rs).
 *
 * A posição sai do canto da arte: o motor escreve `x = col * passo - offX`,
 * então `col = (x + offX) / passo`. O encaixe por caixa não é de máscara — ele
 * reserva a folga só à direita e embaixo —, e ali a conta pode dar uma coluna
 * fora do rolo; a peça é trazida para dentro, e a sobreposição que isso criar
 * o sparrow desfaz na primeira separação.
 *
 * O rolo da partida é o do encaixe mais um pouco (meio por cento, pelo menos
 * uma célula). As peças da busca se encostam, e para o sparrow, que exige
 * 0,01 célula entre elas, encostar é sobrepor: ele precisa de onde afastá-las
 * antes de começar a encolher.
 */
export function partidaDoSparrow(resultado, tipos, passo, colsTecido) {
  const tipoDaPeca = new Map();
  tipos.forEach((tipo) => tipo.itens.forEach((item) => tipoDaPeca.set(item, tipo)));

  let fundo = 0;
  const colocadas = [];
  for (const pos of resultado.posicoes) {
    const tipo = tipoDaPeca.get(pos.item);
    const rot = pos.rot || 0;
    const m = pos.item && pos.item.mascaras && pos.item.mascaras.rotacoes[rot];
    if (!tipo || !m || !tipo.rotacoes.includes(rot)) return null;
    const col = Math.min(Math.max(0, Math.round((pos.x + m.offX) / passo)), colsTecido - m.cols);
    const lin = Math.max(0, Math.round((pos.y + m.offY) / passo));
    if (col < 0) return null; // peça mais larga que o rolo
    fundo = Math.max(fundo, lin + m.rows);
    colocadas.push({ item_id: tipo.id, transformation: transformacaoDoSparrow(rot, col, lin, tipo.R, tipo.C) });
  }
  const folga = Math.max(1, Math.ceil(fundo * 0.005));
  return {
    strip_width: fundo + folga,
    layout: { container_id: 0, placed_items: colocadas, density: 0 },
    density: 0,
    run_time_sec: 0,
  };
}

// ==================== DE ONDE O SPARROW COMEÇA ====================

/*
 * DE ONDE O SPARROW COMEÇA (2026-11-18).
 *
 * O sparrow parte do encaixe da busca ou monta o dele (a construção própria).
 * A busca encaixa pelo CASCO de cada giro (topo/base coluna por coluna); o
 * sparrow gira a forma de 0°. Na arte de partes soltas deitada (90°/270°) as
 * duas coisas não batem: o casco deitado da busca não é a forma girada, a
 * partida chega cheia de sobreposição e o sparrow gasta o começo desfazendo.
 *
 * Até aqui isso nem acontecia: o sparrow não aceitava o giro deitado dessas
 * artes, a partida era descartada e ele montava a dele — por acaso. Com as
 * pontes (ver `ligarPartes`) a partida passou a caber, e partir dela saiu PIOR
 * no DTF do dono (+0,6% contra a construção própria, melhor de 8, 25 s).
 * Então a regra é a de sempre, agora explícita: a busca deitou arte de partes
 * soltas → construção própria. Peça inteira deitada (a confecção com giro
 * livre) continua partindo da busca, como antes (−0,45% no giro-livre com as
 * formas novas).
 *
 * Quem decide se a regra pode valer é o orquestrador (`opcoes.partidaPropria`):
 * só no rolo curto, e só quando a partida é a da busca.
 */
/**
 * A peça tem partes soltas? Pelos trechos de cada coluna da máscara (já com a
 * folga): dois trechos de colunas vizinhas se tocam se dividem alguma linha.
 * Barato — não pinta célula nenhuma —, e por isso pode rodar na thread da tela.
 */
const partesSoltasPorMascara = new WeakMap();
export function temPartesSoltas(m) {
  if (!m) return false;
  if (partesSoltasPorMascara.has(m)) return partesSoltasPorMascara.get(m);
  const pai = [];
  const achar = (k) => { while (pai[k] !== k) { pai[k] = pai[pai[k]]; k = pai[k]; } return k; };
  let anteriores = [];
  for (let c = 0; c < m.cols; c++) {
    const atuais = trechosDe(m, c).map(([de, ate]) => {
      const id = pai.length;
      pai.push(id);
      return { de, ate, id };
    });
    for (const a of atuais) {
      for (const b of anteriores) {
        if (a.de <= b.ate && b.de <= a.ate) pai[achar(a.id)] = achar(b.id);
      }
    }
    anteriores = atuais;
  }
  const raizes = new Set();
  for (let k = 0; k < pai.length; k++) raizes.add(achar(k));
  const soltas = raizes.size > 1;
  partesSoltasPorMascara.set(m, soltas);
  return soltas;
}

/*
 * A BUSCA CURTA (2026-11-18). Quando o sparrow vai partir da construção
 * própria (ver "DE ONDE O SPARROW COMEÇA"), o encaixe da busca não vira a
 * partida: serve de reserva e de primeiro desenho na tela. Mesmo assim ela
 * ficava com 15% do tempo (`tempoDaBusca`) — ~4 s de 30 s, medidos no
 * programa, com o sparrow esperando. Dá para saber ANTES da busca: rolo curto
 * e alguma arte de partes soltas que pode deitar. Aí a busca fica com
 * `BUSCA_CURTA_MS`, e o resto vai para o sparrow.
 */
export const BUSCA_CURTA_MS = 1500;

export function previstaConstrucaoPropria(itens, config) {
  if (!itens.length || itens.length >= 500) return false;
  const largura = Number(config && config.larguraTecido) || 0;
  if (!(largura > 0)) return false;
  // O rolo, por baixo: a área das caixas sobre a largura. Pela metade do
  // limiar do rolo longo, para não errar para o lado do plano.
  const area = itens.reduce((soma, it) => soma + (Number(it.largura) || 0) * (Number(it.altura) || 0), 0);
  if (!(area / largura / largura < ROLO_LONGO_PROPORCAO / 2)) return false;
  return itens.some((it) => {
    const giros = rotacoesDe(it);
    if (!giros.includes(90) && !giros.includes(270)) return false;
    const m0 = it.mascaras && it.mascaras.rotacoes && it.mascaras.rotacoes[0];
    return temPartesSoltas(m0);
  });
}

function deitouPartesSoltas(resultado, tipos) {
  const soltas = new Set();
  tipos.forEach((tipo) => { if (tipo.partesSoltas) tipo.itens.forEach((item) => soltas.add(item)); });
  if (soltas.size === 0) return false;
  return resultado.posicoes.some((p) => (p.rot === 90 || p.rot === 270) && soltas.has(p.item));
}

// ==================== A VOLTA ====================

/**
 * A solução do sparrow como encaixe do motor — ou `null`, se ela não vale.
 *
 * As colocações de um tipo são distribuídas pelas peças dele, na ordem: todas
 * têm a mesma silhueta, então qualquer uma cabe em qualquer lugar do tipo. Cada
 * peça usa a PRÓPRIA máscara (a arte dela pode ter outro recorte), e a posição
 * sai no mesmo formato do `posicoesDasColocacoes`.
 *
 * Não vale, e volta `null`: peça faltando ou sobrando, peça fora do rolo, e
 * qualquer par que a trava da produção acuse.
 */
export function resultadoDoSparrow(solucao, tipos, passo, colsTecido, config = {}) {
  if (!solucao || !solucao.layout || !Array.isArray(solucao.layout.placed_items)) return null;
  const usadas = tipos.map(() => 0);
  const posicoes = [];
  let fundo = 0;
  for (const colocada of solucao.layout.placed_items) {
    const tipo = tipos[colocada.item_id];
    if (!tipo || usadas[tipo.id] >= tipo.itens.length) return null;
    const item = tipo.itens[usadas[tipo.id]++];
    const { rot, col, lin } = colocacaoDoSparrow(colocada.transformation, tipo.R, tipo.C);
    const m = item.mascaras.rotacoes[rot];
    if (!m || col < 0 || lin < 0 || col + m.cols > colsTecido) return null;
    fundo = Math.max(fundo, lin + m.rows);
    const deitada = rot === 90 || rot === 270;
    posicoes.push({
      item,
      x: col * passo - m.offX,
      y: lin * passo - m.offY,
      largura: deitada ? item.altura : item.largura,
      altura: deitada ? item.largura : item.altura,
      rot,
      girado: deitada,
      mascara: m,
      passo,
      bancada: 0,
    });
  }
  if (usadas.some((n, i) => n !== tipos[i].itens.length)) return null;

  const guarda = acharSobreposicao(posicoes);
  if (guarda.pares > 0 || guarda.conferidas !== posicoes.length) return null;

  return {
    posicoes,
    naoEncaixadas: [],
    // Sem o engorde de cima e de baixo, como no motor (ver `consumoDoFundo`).
    consumo: consumoDoFundo(fundo, passo, config, posicoes),
    areaReal: posicoes.reduce((soma, p) => soma + (p.item.mascaras.areaReal || 0), 0),
  };
}

// ==================== O WASM ====================

let encolhedor = null;

/**
 * Sobe o sparrow. `fonte` são os bytes do `.wasm` (a bancada lê do disco) ou
 * nada — aí a cola acha o arquivo pelo endereço que o Vite empacotou.
 *
 * Falhar aqui NÃO é silencioso: o motivo vai para o console e, depois, para o
 * resultado (`encolhimento.motivo`). Queda calada para o caminho de sempre já
 * escondeu defeito neste motor (ver o cabeçalho de encaixeWasm.js).
 */
export async function carregarEncolhedor(fonte) {
  try {
    if (fonte) initSync({ module: fonte });
    else await iniciarCola();
    encolhedor = encolherNoWasm;
    return true;
  } catch (erro) {
    console.warn("[encaixe] o encolhedor (sparrow) não carregou:", erro);
    encolhedor = null;
    return false;
  }
}

export const temEncolhedor = () => encolhedor !== null;

/*
 * ---------------------------------------------------------------------------
 * O PLANO DO SPARROW — os ajustes que cada perfil de trabalho pede (2026-11-12)
 * ---------------------------------------------------------------------------
 *
 * Medido no laboratório (docs/optimize/vnext/RELATORIO.md, E2/E3/E6/E7/E8):
 * tudo o que barateia a avaliação do sparrow — polígono mais simples, quadtree
 * mais funda, corte onde a faixa está vazia — compra tecido no ROLO LONGO
 * (o sparrow está longe de convergir no tempo que tem) e fica neutro ou piora
 * no curto (ele já convergiu, e só sobra o custo da forma mais gorda).
 *
 * Então o plano só existe para o rolo longo com avaliação cara (contorno de
 * muitos vértices), e é "do grosso para o fino": a
 * primeira metade com o polígono simplificado a 1% (muitas avaliações
 * baratas), a segunda com a forma de sempre e a compressão fina — o que a
 * etapa grossa acha continua válido na fina, porque a forma simplificada
 * CONTÉM a exata. Fora disso, `null`: o sparrow roda exatamente como antes.
 */
/** A partir de quantas larguras de comprimento o rolo é "longo". */
export const ROLO_LONGO_PROPORCAO = 8;
/**
 * A partir de quantos vértices (média por peça, do contorno em escada) a
 * avaliação do sparrow é "cara". Medido (E7B): o lote-grande tem rolo longo,
 * mas grade de 5 mm e ~84 vértices por peça — a avaliação já é barata e o
 * plano só piora; os pedidos de produção (grade de 2 mm) têm ~250.
 */
export const VERTICES_CAROS = 150;
/** As etapas do rolo longo e caro: metade grossa, metade fina (E7B/E7C). */
export const ETAPAS_DO_ROLO_LONGO = [
  { fracao: 0.5, fracaoCompressao: 0,
    ajustes: { poly_simpl_tolerance: 0.01, quadtree_depth: 6, expl: { split_guiado: [0.9, 2] } } },
  { ajustes: { quadtree_depth: 6, expl: { split_guiado: [0.9, 2] }, cmpr: { split_guiado: [0.7, 2] } } },
];

/**
 * A carga de vértices de um trabalho: a média, por peça, dos vértices do
 * contorno em escada da silhueta dela — o custo de mover uma peça no
 * sparrow cresce com isso.
 */
export function cargaDeVertices(itens) {
  let soma = 0;
  let n = 0;
  agruparPorSilhueta(itens).forEach((balde) => {
    const m0 = balde.mascaras && balde.mascaras.rotacoes && balde.mascaras.rotacoes[0];
    if (!m0) return;
    soma += contornoEmEscada(m0).length * balde.itens.length;
    n += balde.itens.length;
  });
  return n > 0 ? soma / n : 0;
}

/**
 * O plano de um trabalho: `{ etapas }` para o rolo longo com avaliação cara,
 * ou `null` (o sparrow roda exatamente como antes). `comprimento` e
 * `larguraTecido` em cm (o comprimento é o do encaixe da busca); `vertices`
 * é a `cargaDeVertices`.
 */
export function planoDoSparrow({ comprimento, larguraTecido, vertices }) {
  const proporcao = Number(comprimento) / Number(larguraTecido);
  if (!(proporcao >= ROLO_LONGO_PROPORCAO)) return null;
  if (!(Number(vertices) >= VERTICES_CAROS)) return null;
  return { etapas: ETAPAS_DO_ROLO_LONGO };
}

/** Os ajustes como o WASM os lê: JSON, ou nada para o padrão. */
function ajustesDoSparrow(ajustes) {
  if (!ajustes || typeof ajustes !== "object" || Object.keys(ajustes).length === 0) return undefined;
  return JSON.stringify(ajustes);
}

/**
 * O que a última chamada do sparrow fez de verdade (separações, avaliações,
 * movimentos, tempo de cada fase) — ver "AS ESTATÍSTICAS", em
 * wasm-encolher/src/lib.rs. `null` com um `.wasm` antigo, sem a função.
 */
function lerEstatisticas() {
  try {
    return typeof estatisticasDoWasm === "function" ? JSON.parse(estatisticasDoWasm()) : null;
  } catch {
    return null;
  }
}

/**
 * Encolhe o rolo de um encaixe pronto. É SÍNCRONO e dura `tempoMs` inteiro —
 * quem chama é um worker (ou a bancada), nunca a thread da tela.
 *
 * Todo encaixe que o sparrow relata no caminho é convertido e conferido na
 * hora, e o que for válido e mais curto que o melhor até ali vai para
 * `aoMelhorar`: é por ali que a tela vê a metragem cair e que o trabalho se
 * salva se o worker for encerrado de fora.
 *
 * Devolve `{ resultado, motivo, relatos, rejeitados, partiu }`: `resultado` é
 * o melhor encaixe válido mais curto que o de partida, ou `null` com o
 * `motivo`. `partiu` diz se o sparrow começou do encaixe da busca ou montou o
 * dele — ele monta quando a busca usou um giro que não vai para o sparrow
 * (ver `giroConsistente`), ou quando pedem (`partir: false`).
 */
export function encolherEncaixe(itens, resultado, config, opcoes = {}) {
  const motivo = motivoParaNaoEncolher(itens, resultado, config);
  if (motivo) return { resultado: null, motivo, relatos: 0, rejeitados: 0, partiu: false };
  if (!encolhedor) {
    return { resultado: null, motivo: "encolhedor indisponível", relatos: 0, rejeitados: 0, partiu: false };
  }

  const passo = config.passo;
  const colsTecido = colunasDoTecido(config);
  // `sparrowExato: false` volta ao casco em escada (para medir os dois lados).
  const tipos = tiposDoEncaixe(itens, config.sparrowExato !== false && opcoes.exato !== false, {
    girosDaEscada: opcoes.girosDaEscada || config.sparrowGirosDaEscada,
    // `pontes: false` volta ao casco em escada para a arte com partes soltas
    // (ver `ligarPartes`); `maxVertices` muda o teto do contorno exato.
    pontes: (opcoes.pontes ?? config.sparrowPontes) !== false,
    maxVertices: opcoes.maxVertices || config.sparrowMaxVertices || undefined,
    // `porFora: false` volta a engrossar em blocos (ver `contornoPorFora`).
    porFora: (opcoes.porFora ?? config.sparrowPorFora) !== false,
  });
  const instancia = JSON.stringify(instanciaDoSparrow(tipos, colsTecido));
  const partir = opcoes.partir !== false;
  /*
   * A PARTIDA EXATA (2026-11-12). Quem já tem um encaixe do PRÓPRIO sparrow
   * (o JSON que ele relatou, com as posições em ponto flutuante e a separação
   * mínima respeitada) pode recomeçar dele sem passar pela grade: arredondar
   * para a célula encosta as peças, e o sparrow gastaria a primeira separação
   * só para afastá-las de novo. É o que os workers que cooperam trocam entre
   * si (ver "OS WORKERS QUE COOPERAM", em encaixeParalelo.js). A instância
   * tem de ser a mesma — os tipos saem das mesmas peças, na mesma ordem.
   */
  const partidaExata = typeof opcoes.partidaDoSparrow === "string" ? opcoes.partidaDoSparrow : null;
  const propria = partir && !partidaExata && opcoes.partidaPropria === true && deitouPartesSoltas(resultado, tipos);
  const partida = partidaExata || propria ? null : (partir ? partidaDoSparrow(resultado, tipos, passo, colsTecido) : null);

  let melhor = null;
  let melhorJson = null;
  let relatos = 0;
  let rejeitados = 0;
  const ORIGENS = { 1: "sparrow · exploração", 2: "sparrow · compressão", 3: "sparrow · final" };
  const avaliar = (json, origem) => {
    relatos++;
    // Para a bancada: todo relato do sparrow (largura da faixa e a hora).
    if (opcoes.aoRelatar) opcoes.aoRelatar(json, origem);
    let solucao;
    try { solucao = JSON.parse(json); } catch { rejeitados++; return; }
    const novo = resultadoDoSparrow(solucao, tipos, passo, colsTecido, config);
    if (!novo) { rejeitados++; return; }
    const alvo = melhor ? melhor.consumo : resultado.consumo;
    if (novo.consumo < alvo - 1e-9) {
      melhor = novo;
      melhorJson = json;
      if (opcoes.aoMelhorar) opcoes.aoMelhorar(novo, json, ORIGENS[origem] || "sparrow");
    }
  };

  /*
   * AS ETAPAS (2026-11-12, `opcoes.etapas`). Sem elas, uma chamada só do
   * sparrow, como sempre. Com elas, o relógio é repartido: cada etapa roda
   * com os SEUS ajustes e recomeça do melhor encaixe até ali pela partida
   * exata. É o "do grosso para o fino": formas simplificadas e a quadtree
   * funda primeiro (muitas avaliações baratas), a forma de verdade no fim (o
   * que a etapa grossa acha continua válido na fina — a forma simplificada
   * CONTÉM a exata). Cada etapa: `{ fracao, ajustes, fracaoCompressao }`; a
   * última fica com o que sobrar do relógio. Ver docs/optimize/vnext.
   */
  const etapas = Array.isArray(opcoes.etapas) && opcoes.etapas.length > 0 ? opcoes.etapas : [null];
  const total = Math.max(0, opcoes.tempoMs || 0);
  const semente = opcoes.semente != null ? opcoes.semente : 1;
  let estatisticas = null;
  let voltasAntes = 0;
  let avaliacoesAntes = 0;
  let gasto = 0;
  let jsonAtual = partidaExata;
  const somarEstatisticas = () => {
    const e = lerEstatisticas();
    if (!e) return;
    if (!estatisticas) { estatisticas = { ...e }; return; }
    for (const campo of ["avaliacoes", "separacoes", "separacoesResolvidas", "movimentos", "iteracoes",
      "segundosSeparando", "encolhidasNaExploracao", "encolhidasNaCompressao", "msTotal"]) {
      estatisticas[campo] = (estatisticas[campo] || 0) + (e[campo] || 0);
    }
  };

  try {
    for (let i = 0; i < etapas.length; i++) {
      const etapa = etapas[i];
      const ultima = i === etapas.length - 1;
      const tempo = ultima ? Math.max(0, total - gasto) : Math.round(total * Math.max(0, Math.min(1, etapa.fracao || 0)));
      let voltasDaEtapa = 0;
      const final = encolhedor(
        instancia,
        jsonAtual || (partida ? JSON.stringify(partida) : undefined),
        tempo,
        etapa && etapa.fracaoCompressao != null ? etapa.fracaoCompressao
          : opcoes.fracaoCompressao != null ? opcoes.fracaoCompressao : ENCOLHER_FRACAO_COMPRESSAO,
        semente + i * 7,
        opcoes.separacao != null ? opcoes.separacao : ENCOLHER_SEPARACAO,
        opcoes.trabalhadores || ENCOLHER_TRABALHADORES,
        (json, _largura, origem) => avaliar(json, origem),
        // Quantas voltas o sparrow já deu, umas quatro vezes por segundo: é o
        // contador de tentativas desta fase (ver `Terminador`, em wasm-encolher).
        // O segundo número são as avaliações geométricas até ali — somadas
        // entre as etapas, para o contador não voltar a zero.
        (voltas, avaliacoes) => {
          voltasDaEtapa = voltas;
          if (opcoes.aoAndar) opcoes.aoAndar(voltasAntes + voltas, avaliacoesAntes + (avaliacoes || 0));
        },
        // Os ajustes do sparrow (ver "OS AJUSTES", em wasm-encolher/src/lib.rs):
        // os da etapa, ou os gerais; sem nenhum, vale o padrão.
        ajustesDoSparrow(etapa && etapa.ajustes ? etapa.ajustes : opcoes.ajustes),
      );
      avaliar(final, 3);
      somarEstatisticas();
      voltasAntes += voltasDaEtapa;
      avaliacoesAntes = estatisticas ? estatisticas.avaliacoes || 0 : avaliacoesAntes;
      gasto += tempo;
      // A próxima etapa continua do melhor até aqui (se houve melhor).
      if (melhorJson) jsonAtual = melhorJson;
    }
  } catch (erro) {
    return {
      resultado: melhor, melhorJson, motivo: `sparrow falhou: ${erro && erro.message ? erro.message : erro}`,
      relatos, rejeitados, partiu: partida !== null || !!partidaExata, estatisticas: estatisticas || lerEstatisticas(),
    };
  }
  return {
    resultado: melhor, melhorJson, motivo: melhor ? null : "não encurtou", relatos, rejeitados,
    partiu: partida !== null || !!partidaExata, estatisticas,
  };
}
