/**
 * ===========================================================================
 * O DESENHO DO RISCO — o rolo, as peças e as marcas de metro
 * ===========================================================================
 *
 * Um só desenho serve a três destinos: a tela, o PNG e o PDF. É de propósito —
 * o que a pessoa confere na tela tem que ser exatamente o que sai impresso, e
 * dois desenhadores dariam duas verdades sobre onde uma peça está.
 *
 * O QUE MUDA ENTRE OS TRÊS é só o enquadramento:
 *
 *   TELA   o rolo fica DEITADO (a largura do tecido na vertical, o
 *          comprimento correndo para a direita), porque é assim que o rolo sai
 *          da máquina e é onde a tela tem espaço — em pé, um rolo de 25 m
 *          desperdiça a largura toda e obriga a rolar.
 *   PNG e
 *   PDF    saem EM PÉ, com escala fixa: ali o rolo é físico, e quem imprime
 *          espera a largura na largura.
 *
 * O giro é feito no CANVAS, e não em CSS. Girar o elemento com `transform`
 * levaria o texto junto (sairia de lado) e desalinharia o clique da seleção.
 * Aqui a rotação vale só para o TECIDO: as peças, os contornos e a arte giram;
 * a régua e o nome de cada peça são desenhados depois, já no sentido da
 * leitura.
 *
 * ---------------------------------------------------------------------------
 * O QUE MUDOU AO SAIR DO CONTROLADOR
 * ---------------------------------------------------------------------------
 *
 * Nenhum traço. O que mudou foi de onde vêm as três coisas que este desenho
 * precisa saber e que eram variáveis de módulo lá: o zoom, a seleção e as
 * cores das peças agora CHEGAM COMO ARGUMENTO. E a "vista" — a escala com que
 * o risco foi desenhado na tela, que é o que traduz pixel do mouse em
 * centímetro de tecido — é DEVOLVIDA em vez de escrita numa variável de fora.
 *
 * Isso é o que permite a tela ser React: quem desenha não sabe mais quem está
 * olhando.
 */

import { corDaPeca } from "../utils/coresDePeca";
import { corDoPedido } from "../producao/pedidos";
import { CONTORNO_DA_LETRA_CM, tamanhoDaFonteCm } from "./siglaDoPedido";

/** Nada marcado. Uma só, para não criar um Set a cada desenho. */
const SEM_SELECAO = new Set();

/*
 * ===========================================================================
 * A PRÉVIA DA TELA
 * ===========================================================================
 *
 * A arte de trabalho tem milhares de pixels de lado (uma camiseta a 195 dpi
 * passa de 4.900), e na tela a peça ocupa umas centenas. Desenhá-la assim não
 * custa a redução — custa SUBIR o bitmap para a placa de vídeo na primeira vez
 * que ele é desenhado: medido, 570 a 620 ms para seis artes, com a tela
 * parada logo depois do encaixe, antes mesmo de a conferência começar.
 *
 * Então a tela desenha uma prévia de até `LADO_DA_PREVIA` px, feita uma vez por
 * arte. Seis prévias saem em ~60 ms, e o desenho com elas em ~7 ms.
 *
 * A redução é "low" (bilinear), e não "medium": a "medium" trava a tela 5
 * vezes mais (314 ms contra 60) e a diferença medida foi de 0,09 de média em
 * 255. O desenho de antes, direto da arte grande, já era bilinear.
 *
 * Só a TELA usa prévia, e só quando ela basta para o tamanho em que a peça
 * está sendo desenhada — com zoom grande, volta a arte de trabalho. O PNG, o
 * PDF e a conferência pela arte nunca passam por aqui.
 *
 * O `WeakMap` é pela arte: arte trocada (o fundo saiu, girou) é outra chave, e
 * a prévia da velha vai embora junto com ela.
 */
const LADO_DA_PREVIA = 1024;
// arte -> a prévia (ImageBitmap), ou `null` quando ela não tem ou não precisa de uma.
const previas = new WeakMap();
// arte -> a promessa da prévia que está sendo feita: quem chega no meio espera
// a mesma, em vez de cair na arte grande ou fazer outra.
const fazendo = new WeakMap();

function fazerPrevia(img) {
  const largura = img.naturalWidth || img.width;
  const altura = img.naturalHeight || img.height;
  const maior = Math.max(largura, altura);
  if (!maior || maior <= LADO_DA_PREVIA || typeof createImageBitmap !== "function") {
    previas.set(img, null);
    return Promise.resolve();
  }
  const fator = LADO_DA_PREVIA / maior;
  const promessa = createImageBitmap(img, {
    resizeWidth: Math.max(1, Math.round(largura * fator)),
    resizeHeight: Math.max(1, Math.round(altura * fator)),
    resizeQuality: "low",
  })
    .then((previa) => { previas.set(img, previa); })
    // Sem prévia a tela desenha a arte de trabalho, como sempre desenhou.
    .catch(() => { previas.set(img, null); })
    .finally(() => { fazendo.delete(img); });
  fazendo.set(img, promessa);
  return promessa;
}

/** Faz (uma vez) a prévia de cada arte. Devolve quando todas estão prontas. */
export async function prepararPrevias(imagens) {
  await Promise.all(imagens.map((img) => {
    if (!img || previas.has(img)) return null;
    return fazendo.get(img) || fazerPrevia(img);
  }));
}

/** A prévia de `img` já pronta, ou `null`. */
export function previaDaArte(img) {
  return (img && previas.get(img)) || null;
}

/** A prévia de `img`, se ela existe e basta para `lado` pixels de tela. */
function previaQueServe(img, lado) {
  if (!img) return null;
  const previa = previas.get(img);
  if (previa === undefined) {
    prepararPrevias([img]); // fica para o próximo desenho
    return null;
  }
  return previa && lado <= Math.max(previa.width, previa.height) ? previa : null;
}

/**
 * Desenha o rolo em pé (largura na horizontal, comprimento descendo), com a
 * arte de cada peça dentro do seu lugar — igual à prévia dos encaixadores.
 * `escala` em pixels por centímetro; quando vem nula, ajusta à largura da tela.
 */
/**
 * Desenha a arte já girada dentro da caixa (x, y, w, h) que ela ocupa no rolo.
 * Cada rotação tem sua própria origem porque o canvas gira em torno do ponto
 * transladado — errar isso joga a arte para fora do lugar.
 */
export function desenharArte(ctx, p, x, y, w, h, fonte = null) {
  // `fonte` é a mesma arte noutro tamanho (a prévia da tela); o giro e a caixa
  // são os de sempre, porque o `drawImage` estica a fonte até a caixa.
  const img = fonte || p.item.img;
  // O giro do encaixe mais o giro que a peça recebeu antes dele (ver "O GIRO
  // DA PEÇA ANTES DO ENCAIXE", em encaixeMascara.js). `w` e `h` já são a caixa
  // da peça no rolo, então só o giro da arte dentro dela muda.
  const rot = ((p.rot || (p.girado ? 90 : 0)) + (Number(p.item.rotacaoBase) || 0)) % 360;

  ctx.save();
  ctx.translate(x, y);
  if (rot === 90) {
    ctx.translate(w, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, 0, 0, h, w);
  } else if (rot === 180) {
    ctx.translate(w, h);
    ctx.rotate(Math.PI);
    ctx.drawImage(img, 0, 0, w, h);
  } else if (rot === 270) {
    ctx.translate(0, h);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(img, 0, 0, h, w);
  } else {
    ctx.drawImage(img, 0, 0, w, h);
  }
  ctx.restore();
}

/**
 * O contorno de uma máscara, guardado como faixas horizontais.
 *
 * Antes, desenhar o contorno significava varrer a grade inteira da peça a cada
 * redesenho — e a grade de uma camiseta a 0,25 cm tem uns 60 mil quadradinhos,
 * cada um com cinco consultas aos vizinhos para saber se estava na borda.
 * Vezes o número de peças no rolo, vezes toda vez que a janela muda de
 * tamanho. O desenho era mais caro que muita conta do encaixe.
 *
 * Só que o contorno **não muda**: ele depende da máscara, não do tamanho da
 * tela nem da posição da peça no tecido. Então a varredura é feita uma vez e o
 * resultado fica guardado na própria máscara. E como todas as cópias de uma
 * peça compartilham a mesma máscara, um rolo com 40 camisetas varre a grade
 * uma vez, não quarenta.
 *
 * As células vizinhas na mesma linha viram uma faixa só, guardada como três
 * números (coluna inicial, linha, quantas células) numa lista plana. Isso troca
 * um `fillRect` por célula por um `fillRect` por faixa.
 *
 * O desenho sai igual: as células de uma faixa são todas da mesma altura e
 * ficam encostadas (ou sobrepostas, quando a célula é menor que um pixel e o
 * traço é forçado a 1 px), então a união delas é exatamente o retângulo da
 * faixa — a mesma área pintada.
 *
 * Quando a célula cai num número inteiro de pixels (é o caso da exportação, em
 * que ela vale 1 px) o resultado é idêntico pixel a pixel, conferido. Em
 * escala quebrada, meio por cento dos pixels muda no fio da borda: é o
 * antialiasing, que num retângulo comprido não cai igual ao de vários
 * quadradinhos emendados. Ampliado quatro vezes os dois traços são
 * indistinguíveis.
 */
export function faixasDoContorno(m) {
  const { cols, rows, desenho } = m;
  const cheia = (cx, cy) =>
    cx >= 0 && cy >= 0 && cx < cols && cy < rows && desenho[cy * cols + cx];

  const faixas = [];
  for (let cy = 0; cy < rows; cy++) {
    let inicio = -1;
    for (let cx = 0; cx < cols; cx++) {
      // Na borda = célula cheia que faz divisa com célula vazia.
      const naBorda = cheia(cx, cy)
        && !(cheia(cx - 1, cy) && cheia(cx + 1, cy) && cheia(cx, cy - 1) && cheia(cx, cy + 1));
      if (naBorda) {
        if (inicio < 0) inicio = cx;
      } else if (inicio >= 0) {
        faixas.push(inicio, cy, cx - inicio);
        inicio = -1;
      }
    }
    if (inicio >= 0) faixas.push(inicio, cy, cols - inicio);
  }
  return Int32Array.from(faixas);
}

/**
 * Traça a silhueta usando a própria grade da máscara: marca as células cheias
 * que fazem divisa com célula vazia. Não é um contorno vetorial bonito, mas é
 * exatamente o contorno que o encaixe enxergou — que é o que interessa
 * conferir no desenho.
 */
export function contornar(ctx, p, REGUA, px, cor) {
  const m = p.mascara;
  const lado = p.passo * px;
  if (lado < 0.4) return; // no zoom de tela viraria borrão

  const faixas = m.faixas || (m.faixas = faixasDoContorno(m));
  // `offX`/`offY` já trazem o recuo da borda (ver `mascarasDeSilhueta`); o
  // desenho da máscara é na moldura dela, então o recuo sai de volta.
  const recuo = m.recuo || 0;
  const x0 = REGUA + (p.x + m.offX - recuo) * px;
  const y0 = (p.y + m.offY - recuo) * px;
  // Célula menor que um pixel ainda precisa deixar traço: o mínimo é 1 px.
  const grossura = Math.max(1, lado);

  ctx.fillStyle = cor;
  for (let i = 0; i < faixas.length; i += 3) {
    const cx = faixas[i], cy = faixas[i + 1], quantas = faixas[i + 2];
    ctx.fillRect(x0 + cx * lado, y0 + cy * lado, (quantas - 1) * lado + grossura, grossura);
  }
}

/**
 * As bancadas do resultado, na ordem, com o que cada uma ocupa no rolo.
 *
 * Quem decide a que bancada uma peça pertence é o MOTOR, que carimba o número
 * em cada posição (ver `posicoesDasColocacoes` em encaixe-motor.js). Aqui só se
 * mede o que cada grupo ocupa. Refazer a conta da geometria seria pedir para a
 * tela e o PDF discordarem do motor sobre onde uma bancada termina — e é
 * exatamente sobre esse ponto que o corte do tecido acontece.
 *
 * Os limites saem da caixa da ARTE, e não da silhueta: é a arte que vai
 * impressa, e é ela que a página do PDF precisa conter inteira.
 */
export function bancadasDoResultado(r) {
  const porNumero = new Map();
  (r.posicoes || []).forEach((p) => {
    const n = p.bancada || 0;
    const faixa = porNumero.get(n) || { numero: n, topo: Infinity, fundo: -Infinity, pecas: 0 };
    faixa.topo = Math.min(faixa.topo, p.y);
    faixa.fundo = Math.max(faixa.fundo, p.y + p.altura);
    faixa.pecas++;
    porNumero.set(n, faixa);
  });
  return [...porNumero.values()].sort((a, b) => a.numero - b.numero);
}

/**
 * Onde o tecido é cortado entre uma bancada e a seguinte.
 *
 * No meio do vão entre a última peça de uma e a primeira da outra: peça
 * nenhuma pode estar ali, então qualquer ponto do vão serve, e o meio é o que
 * dá a mesma folga para os dois lados na hora de cortar com a tesoura.
 */
export function cortesEntreBancadas(faixas) {
  const cortes = [];
  for (let i = 1; i < faixas.length; i++) {
    cortes.push((faixas[i - 1].fundo + faixas[i].topo) / 2);
  }
  return cortes;
}

/*
 * O TETO DO CANVAS.
 *
 * O Chrome (e o WebView2, que é o que o aplicativo usa no Windows) não pinta
 * canvas com mais de 65.535 px num lado nem com mais de 16.384² de área —
 * medido em 2026-09-25: passando disso, o canvas fica EM BRANCO, sem erro
 * nenhum. O risco deitado tem de largura `comprimento × escala × dpr`, e numa
 * produção de 127 m numa tela a 150% isso deu 68.922 px: a metragem aparecia e
 * o desenho não. Fica uma margem abaixo do teto medido.
 */
const CANVAS_LADO_MAXIMO = 64000;
const CANVAS_AREA_MAXIMA = 16000 * 16000;

/**
 * Quantos pixels do canvas por pixel de tela: o `dpr` pedido, ou menos quando
 * o desenho, nessa resolução, passaria do teto. O tamanho na TELA não muda —
 * o clique da seleção continua caindo no lugar certo —, só a nitidez de um rolo
 * muito longo.
 */
export function resolucaoQueCabe(largura, altura, dpr) {
  const peloLado = CANVAS_LADO_MAXIMO / Math.max(1, largura, altura);
  const pelaArea = Math.sqrt(CANVAS_AREA_MAXIMA / Math.max(1, largura * altura));
  return Math.min(dpr, peloLado, pelaArea);
}

/*
 * ===========================================================================
 * A JANELA DO RISCO (2026-11-09)
 * ===========================================================================
 *
 * O teto de cima resolveu o canvas em branco baixando a resolução do desenho
 * INTEIRO. Num rolo longo isso cobra caro, e cobra justamente de quem aproxima:
 * medido com `resolucaoQueCabe` na caixa de uma tela 1080p, uma linha de 1 px
 * vira 0,45 px de verdade num rolo de 60 m a 8x, 0,21 px num de 127 m a 8x e
 * 0,09 px num de 300 m a 8x. A linha some e o contorno se quebra em
 * pontilhado: quanto mais se aproxima, menos se vê. E o canvas chega ao teto
 * de área, 256 milhões de pixels (~1 GB de bitmap), a cada redesenho.
 *
 * Com `janela`, o canvas passa a ter só o tamanho da parte VISÍVEL da caixa,
 * na resolução cheia da tela, e o desenho é o mesmo de sempre deslocado para
 * onde a rolagem está. O rolo inteiro continua existindo para a rolagem: a
 * caixa vira uma grade de uma célula do tamanho do risco, e o canvas gruda
 * (`sticky`) dentro dela. É a célula da grade, e não a caixa, que contém o
 * canvas — por isso ele gruda também na horizontal, o que um filho comum de
 * uma caixa estreita não faz. Rolar é redesenhar a janela (quem escuta a
 * rolagem é o controlador).
 *
 * A geometria não muda em nada: as peças, a escala e a vista são as mesmas; a
 * vista só ganha `origem`, o canto da janela em pixels do risco inteiro, para
 * o clique continuar virando centímetro de tecido.
 */
function abrirJanela(canvas, pai, larguraTotal, alturaTotal) {
  const estilo = getComputedStyle(pai);
  const padE = parseFloat(estilo.paddingLeft) || 0;
  const padD = parseFloat(estilo.paddingRight) || 0;
  const padC = parseFloat(estilo.paddingTop) || 0;
  const padB = parseFloat(estilo.paddingBottom) || 0;
  pai.dataset.janelaDoRisco = "1";
  pai.style.display = "grid";
  pai.style.gridTemplateColumns = `${larguraTotal}px`;
  pai.style.gridTemplateRows = `${alturaTotal}px`;
  Object.assign(canvas.style, {
    position: "sticky", left: "0px", top: "0px", justifySelf: "start", alignSelf: "start",
  });
  // Encolhido antes de medir: o canvas do desenho anterior, maior que a caixa,
  // segurava uma barra de rolagem que não vai existir e roubava 10 px da medida.
  canvas.style.width = "1px";
  canvas.style.height = "1px";
  const larguraVista = Math.max(1, Math.min(larguraTotal, Math.floor(pai.clientWidth - padE - padD)));
  const alturaVista = Math.max(1, Math.min(alturaTotal, Math.floor(pai.clientHeight - padC - padB)));
  // O tamanho entra ANTES da medida: perto do fim do rolo o `sticky` para
  // encostado no fim da célula, e o quanto ele anda depende da largura dele.
  canvas.style.width = `${larguraVista}px`;
  canvas.style.height = `${alturaVista}px`;
  // Onde o canvas grudou, em pixels do risco inteiro. Pela posição medida, e
  // não pela conta da rolagem: assim vale qualquer que seja a regra do
  // navegador para o `sticky` dentro de uma caixa com padding.
  const caixa = pai.getBoundingClientRect();
  const tela = canvas.getBoundingClientRect();
  const origemX = caixa.left + pai.clientLeft + padE - pai.scrollLeft;
  const origemY = caixa.top + pai.clientTop + padC - pai.scrollTop;
  const jx = Math.min(Math.max(0, Math.round(tela.left - origemX)), Math.max(0, larguraTotal - larguraVista));
  const jy = Math.min(Math.max(0, Math.round(tela.top - origemY)), Math.max(0, alturaTotal - alturaVista));
  return { jx, jy, larguraVista, alturaVista };
}

/** Desfaz a janela: o canvas volta a ser o risco inteiro, num bloco comum. */
function soltarJanela(canvas, pai) {
  delete pai.dataset.janelaDoRisco;
  for (const p of ["display", "gridTemplateColumns", "gridTemplateRows"]) pai.style[p] = "";
  for (const p of ["position", "left", "top", "justifySelf", "alignSelf"]) canvas.style[p] = "";
}

/**
 * Desenha o risco.
 *
 * NA TELA o rolo fica DEITADO: a largura do tecido ocupa a altura da bancada e
 * o comprimento corre para a direita, que é como o rolo sai da máquina e como
 * a bancada tem espaço — um rolo em pé numa área larga e baixa desperdiça a
 * tela inteira e obriga a rolar para baixo por 25 metros.
 *
 * O giro é feito no CANVAS, não em CSS. Girar o elemento com `transform`
 * levaria junto o texto (que sairia de lado) e desalinharia o clique da
 * seleção. Aqui a rotação vale só para o TECIDO: as peças, os contornos e a
 * arte giram; a régua e o nome de cada peça são desenhados depois, já no
 * sentido da leitura.
 *
 * O que SAI do programa — PNG e PDF — continua em pé: lá o rolo é físico, e
 * quem imprime espera a largura na largura.
 */
/*
 * AS CORES DO TEMA, para o desenho da TELA.
 *
 * O canvas não lê `var(--bg)`: a cor tem de chegar pronta. A sonda é um
 * <span> que recebe o token e devolve a cor calculada — assim o escuro, o
 * claro e o de impressão desenham a mesa com as próprias cores. O PNG e o
 * PDF (`escala` fixa) não passam por aqui: o arquivo sai igual em qualquer
 * tema.
 */
function coresDaTela() {
  const sonda = document.createElement("span");
  sonda.style.display = "none";
  document.body.append(sonda);
  const ler = (token) => { sonda.style.color = `var(${token})`; return getComputedStyle(sonda).color; };
  const cores = {
    fundo: ler("--bg"),
    // Um tom fora do cartão: mais claro no tema escuro, mais escuro no claro.
    tecido: misturar(ler("--card-bg"), ler("--text"), 0.07),
    fora: misturar(ler("--card-bg"), ler("--text"), 0.02),
    linha: ler("--border"),
    texto: ler("--text-faint"),
    tinta: ler("--text"),
    acento: ler("--accent"),
  };
  sonda.remove();
  return cores;
}

/** A cor `a` puxada para `b`, na parte dada (0 a 1). */
function misturar(a, b, parte) {
  const [x, y] = [a, b].map((cor) => (cor.match(/[\d.]+/g) || []).slice(0, 3).map(Number));
  if (x.length < 3 || y.length < 3) return a;
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * parte)).join(", ")})`;
}

/** A mesma cor com outra opacidade: `rgb(1, 2, 3)` vira `rgba(1, 2, 3, a)`. */
function comAlfa(cor, alfa) {
  const m = cor.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  return m ? `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alfa})` : cor;
}

/*
 * ===========================================================================
 * AS RÉGUAS DA MESA (2026-12-27)
 * ===========================================================================
 *
 * O tecido encosta nas beiradas da mesa, sem folga em volta, e a medida fica em
 * duas réguas coladas nas beiras dele: a de cima é o comprimento do rolo, a da
 * esquerda é a largura do tecido. Elas são da MESA, e não da tela: quem arrasta
 * a mesa leva as réguas junto (pedido do dono, 2026-12-28). São canvas próprios,
 * por cima dela (`.mesa-com-regua`, em telas/Encaixe.tsx), e quem desenha a mesa
 * — vazia, rascunho ou risco pronto — manda a escala e o canto para elas.
 *
 * O PNG e o PDF não passam por aqui: lá a régua continua dentro do desenho.
 */
/** A espessura das réguas, em px. É também onde o canto do tecido descansa. */
export const REGUA_DA_MESA = 26;
const PASSOS_DA_REGUA = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
/** Canvas da régua -> o que está desenhado nele, para não repintar igual. */
const reguasProntas = new WeakMap();

/**
 * Uma régua. `inicio` é o pixel do desenho que está no começo dela, e `fimCm`
 * é onde a medida acaba (a largura do tecido; o comprimento não acaba).
 */
function desenharRegua(canvas, { deitada, px, inicio, fimCm, tema }) {
  const largura = canvas.clientWidth;
  const altura = canvas.clientHeight;
  if (!largura || !altura) return;
  const dpr = window.devicePixelRatio || 1;
  const papel = getComputedStyle(canvas).color;
  const chave = [largura, altura, dpr, px, inicio, fimCm, papel, tema.texto, tema.linha].join("|");
  if (reguasProntas.get(canvas) === chave) return;
  reguasProntas.set(canvas, chave);

  canvas.width = Math.round(largura * dpr);
  canvas.height = Math.round(altura * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  riscarRegua(ctx, { largura, altura, deitada, px, inicio, fimCm, papel, tema });
}

/** O desenho da régua, do canto (0, 0): a faixa vai só até onde a medida acaba. */
function riscarRegua(ctx, { largura, altura, deitada, px, inicio, fimCm, papel, tema }) {
  const comeco = Math.max(0, -inicio);
  const fim = Math.min(deitada ? largura : altura, fimCm * px - inicio);
  if (fim <= comeco) return;
  ctx.fillStyle = papel;
  if (deitada) ctx.fillRect(comeco, 0, fim - comeco, altura);
  else ctx.fillRect(0, comeco, largura, fim - comeco);
  ctx.font = '9.5px "Inter Variable", "Inter", "Segoe UI", sans-serif';
  ctx.lineWidth = 1;

  const comprida = deitada ? largura : altura;
  const grossa = deitada ? altura : largura;
  // O menor passo que não encosta: número a cada 56 px, traço a cada 5 px.
  const passoDoNumero = PASSOS_DA_REGUA.find((n) => n >= 5 && n * px >= 56) || 5000;
  const passoDoTraco = PASSOS_DA_REGUA.find((n) => n * px >= 5 && passoDoNumero % n === 0) || passoDoNumero;
  const de = Math.max(0, Math.floor(inicio / px / passoDoTraco));
  const ate = Math.min(fimCm, (inicio + comprida) / px);

  for (let i = de; i * passoDoTraco <= ate + 1e-6; i++) {
    const cm = i * passoDoTraco;
    const onde = Math.min(Math.round(cm * px - inicio), comprida - 1) + 0.5;
    const comNumero = cm % passoDoNumero === 0;
    const meio = !comNumero && passoDoNumero % 2 === 0 && cm % (passoDoNumero / 2) === 0;
    const traco = comNumero ? 9 : meio ? 7 : 4;
    ctx.strokeStyle = comNumero ? comAlfa(tema.texto, 0.55) : comAlfa(tema.texto, 0.4);
    ctx.beginPath();
    if (deitada) { ctx.moveTo(onde, grossa - traco); ctx.lineTo(onde, grossa); }
    else { ctx.moveTo(grossa - traco, onde); ctx.lineTo(grossa, onde); }
    ctx.stroke();
    if (!comNumero) continue;

    // O metro cheio sai na cor da marca: é o que o olho procura no rolo.
    const metro = deitada && cm > 0 && cm % 100 === 0;
    ctx.fillStyle = metro ? tema.acento : tema.texto;
    const texto = `${cm} cm`;
    if (deitada) {
      ctx.textBaseline = "top";
      ctx.fillText(texto, onde + 3.5, 4);
    } else {
      // De pé, lido de baixo para cima: a régua fica estreita como a de cima.
      const comprimento = ctx.measureText(texto).width;
      if (onde + comprimento + 4 > comprida) continue;
      ctx.save();
      ctx.translate(4, onde + 3.5 + comprimento);
      ctx.rotate(-Math.PI / 2);
      ctx.textBaseline = "top";
      ctx.fillText(texto, 0, 0);
      ctx.restore();
    }
  }
}

/** As duas réguas da mesa em que `canvas` está. Sem elas na tela, não faz nada. */
function desenharReguas(canvas, { px, x = -REGUA_DA_MESA, y = -REGUA_DA_MESA, larguraTecido, comprimento = Infinity, tema }) {
  const mesa = canvas.closest ? canvas.closest(".mesa-com-regua") : null;
  if (!mesa) return;
  const deCima = mesa.querySelector(".mesa-regua-comprimento");
  const doLado = mesa.querySelector(".mesa-regua-largura");
  // A de cima desce e sobe com a mesa, a do lado vai e volta: ficam sempre na beira.
  mesa.style.setProperty("--mesa-x", `${-x - REGUA_DA_MESA}px`);
  mesa.style.setProperty("--mesa-y", `${-y - REGUA_DA_MESA}px`);
  if (deCima) desenharRegua(deCima, { deitada: true, px, inicio: x, fimCm: comprimento, tema });
  if (doLado) desenharRegua(doLado, { deitada: false, px, inicio: y, fimCm: larguraTecido, tema });
}

/** O espaço de dentro da caixa, contando o que uma barra de rolagem ocuparia. */
function medidaDaCaixa(pai) {
  const e = getComputedStyle(pai);
  const soma = (...lados) => lados.reduce((t, l) => t + (parseFloat(e[l]) || 0), 0);
  return {
    largura: pai.offsetWidth - soma("paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"),
    altura: pai.offsetHeight - soma("paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"),
  };
}

let barraMedida = null;
/** A espessura da barra de rolagem do programa, medida uma vez. */
function espessuraDaBarra() {
  if (barraMedida === null) {
    const sonda = document.createElement("div");
    sonda.style.cssText = "position:absolute;visibility:hidden;width:60px;height:60px;overflow:scroll";
    document.body.append(sonda);
    barraMedida = sonda.offsetWidth - sonda.clientWidth;
    sonda.remove();
  }
  return barraMedida;
}

export function desenharEncaixe(canvas, r, {
  escala, comLegenda, deitado,
  /** O quanto o risco está ampliado na tela. 1 = o que cabe na caixa. */
  zoom = 1,
  /** Os índices das peças marcadas — só a tela pinta seleção. */
  selecao = SEM_SELECAO,
  /** O retorno de `marcasDoRisco` (src/producao/pedidos.js), ou null com um pedido só. */
  pedidos = null,
  /**
   * Desenhar só a parte visível da caixa, na resolução cheia (ver "A JANELA DO
   * RISCO", acima). Só vale para a tela: com `escala` o arquivo sai inteiro.
   */
  janela = false,
  /**
   * Onde o canto do rolo está na tela, em px: o canvas é a caixa inteira e a
   * mesa anda livre, para qualquer lado (ver `camera`, no controlador).
   */
  camera = null,
} = {}) {
  const pai = canvas.parentElement;

  // Deitado é o padrão da tela; o que tem escala fixa (PNG, PDF) sai em pé.
  const deitar = deitado === undefined ? !escala : deitado;
  // A faixa com as marcas de metro. Deitado na tela ela não existe: a medida
  // está nas réguas de fora (ver "AS RÉGUAS DA MESA").
  const reguaDeFora = deitar && !escala;
  const REGUA = reguaDeFora ? 0 : 34;

  /*
   * O TAMANHO DO DESENHO. O zoom multiplica a escala que caberia na tela: 100%
   * é exatamente o que cabe, e daí para cima o rolo cresce e a caixa rola.
   * Em pé, quem limita é a largura da caixa; deitado, é a altura dela.
   *
   * As barras de rolagem entram na conta ANTES de aparecer: o rolo mais comprido
   * que a caixa vai ter a barra de baixo, e é o que sobra acima dela que o
   * tecido ocupa. Medir a caixa depois faria uma barra chamar a outra.
   */
  const caixa = pai && !escala ? medidaDaCaixa(pai) : { largura: 900, altura: 500 };
  const barra = pai && !escala ? espessuraDaBarra() : 0;
  const escalaPara = (disponivel) => Math.max(0.6, ((disponivel - REGUA) / r.larguraTecido) * zoom);
  let px = escala || escalaPara(deitar ? caixa.altura - (camera ? REGUA_DA_MESA : 0) : caixa.largura);
  /*
   * Deitado na tela, o canvas vai até o fim da caixa mesmo quando o risco é
   * mais curto: a grade continua depois do corte, sumindo, como na mesa vazia.
   * As coordenadas não mudam — o comprimento sempre começa na esquerda.
   */
  let caixaDeComprido = 0;
  if (reguaDeFora && !camera) {
    const rolaDeLado = r.consumo * px > caixa.largura;
    const altura = caixa.altura - (rolaDeLado ? barra : 0);
    if (rolaDeLado) px = escalaPara(altura);
    caixaDeComprido = caixa.largura - (Math.round(r.larguraTecido * px) > altura ? barra : 0);
  }
  const larguraCanvas = deitar
    ? Math.max(Math.round(r.consumo * px), caixaDeComprido)
    : Math.round(r.larguraTecido * px) + REGUA;
  const alturaCanvas = deitar
    ? Math.round(r.larguraTecido * px) + REGUA
    : Math.round(r.consumo * px);
  // A parte do risco que este canvas mostra: o risco inteiro, ou só a janela
  // visível da caixa (ver "A JANELA DO RISCO", acima).
  const comJanela = Boolean((janela || camera) && !escala && pai);
  let jx = 0;
  let jy = 0;
  let larguraVista = larguraCanvas;
  let alturaVista = alturaCanvas;
  if (comJanela && camera) {
    jx = -camera.x;
    jy = -camera.y;
    larguraVista = Math.max(1, caixa.largura);
    alturaVista = Math.max(1, caixa.altura);
  } else if (comJanela) {
    ({ jx, jy, larguraVista, alturaVista } = abrirJanela(canvas, pai, larguraCanvas, alturaCanvas));
  } else if (pai && pai.dataset && pai.dataset.janelaDoRisco) {
    soltarJanela(canvas, pai);
  }
  const dpr = resolucaoQueCabe(larguraVista, alturaVista, escala ? 1 : (window.devicePixelRatio || 1));

  // A escala do desenho NA TELA é o que traduz pixel do mouse em centímetro de
  // tecido. Só vale para o desenho da tela: o PNG e o PDF vêm com `escala`
  // própria, e guardar a deles faria a seleção mirar no lugar errado. A
  // `origem` é o canto da janela no risco inteiro (zero sem janela).
  const vista = escala ? null
    : { px, regua: REGUA, deitado: deitar, larguraTecido: r.larguraTecido, origem: { x: jx, y: jy } };

  canvas.width = Math.floor(larguraVista * dpr);
  canvas.height = Math.floor(alturaVista * dpr);
  canvas.style.width = `${larguraVista}px`;
  canvas.style.height = `${alturaVista}px`;

  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  // Daqui para baixo tudo é desenhado em pixels do risco INTEIRO, como sempre;
  // com janela, o deslocamento leva o pedaço visível para dentro do canvas.
  if (comJanela) ctx.translate(-jx, -jy);
  ctx.textBaseline = "middle";

  /*
   * O que cai dentro da janela, na folha EM PÉ (antes do giro da tela), com
   * uma margem para o traço e a sigla. Sem janela, tudo cai. Deitado, o giro
   * leva (X, Y) da folha em pé para (Y, REGUA + largura × px − X) na tela.
   */
  const MARGEM_DA_JANELA = 12;
  const topoDaFolha = REGUA + r.larguraTecido * px;
  const visivel = !comJanela
    ? { x0: -Infinity, x1: Infinity, y0: -Infinity, y1: Infinity }
    : deitar
      ? {
        y0: jx - MARGEM_DA_JANELA, y1: jx + larguraVista + MARGEM_DA_JANELA,
        x0: topoDaFolha - (jy + alturaVista) - MARGEM_DA_JANELA, x1: topoDaFolha - jy + MARGEM_DA_JANELA,
      }
      : {
        x0: jx - MARGEM_DA_JANELA, x1: jx + larguraVista + MARGEM_DA_JANELA,
        y0: jy - MARGEM_DA_JANELA, y1: jy + alturaVista + MARGEM_DA_JANELA,
      };
  const naJanela = (x, y, w, h) => x < visivel.x1 && x + w > visivel.x0 && y < visivel.y1 && y + h > visivel.y0;
  /** Os centímetros do rolo (eixo do comprimento) que a janela mostra. */
  const cmVisiveis = {
    de: Math.max(0, Math.floor(Math.max(0, visivel.y0) / px / 10) * 10),
    ate: Math.min(r.consumo, Number.isFinite(visivel.y1) ? visivel.y1 / px : r.consumo),
  };

  // Na tela, as cores do tema; no arquivo (`escala`), as de sempre.
  const tema = escala ? null : coresDaTela();
  const cor = {
    risco: tema ? tema.linha : "#2b3438",
    numero: tema ? tema.texto : "#5e696d",
    borda: tema ? tema.linha : "#3a4448",
  };

  /*
   * SEM FUNDO: o canvas fica transparente, como um PNG recortado. O rolo era
   * um retângulo cheio — branco no tema claro, preto no escuro — e a arte
   * aparecia em cima dele, e não do jeito que ela é. Agora o que dá a forma do
   * tecido é só a borda (mais abaixo), e por trás das peças aparece a mesa da
   * tela.
   */
  ctx.clearRect(jx, jy, larguraVista, alturaVista);
  // Na tela, a mesma mesa com grade da mesa vazia, por baixo das peças (pedido
  // do dono, 2026-10-27). No arquivo (`escala`) o fundo continua transparente.
  if (camera && tema) {
    ctx.save();
    ctx.translate(jx, jy);
    pintarMesa(ctx, { largura: larguraVista, altura: alturaVista, px, larguraTecido: r.larguraTecido, tema, camera });
    ctx.restore();
  }

  /*
   * Daqui até o `restore` o desenho acontece no sentido DE PÉ — largura do
   * tecido no eixo X, comprimento descendo —, exatamente como sempre foi. O
   * que muda é a moldura: deitado, o desenho inteiro é girado um quarto de
   * volta no sentido anti-horário e encostado no canto.
   *
   * É por isso que nada no código das peças precisou mudar de eixo: quem gira
   * é a folha, não o que está escrito nela.
   */
  ctx.save();
  if (deitar) {
    ctx.translate(0, REGUA + r.larguraTecido * px);
    ctx.rotate(-Math.PI / 2);
  }

  // Régua do rolo em pé. Deitado, ela é desenhada depois, fora do giro, para o
  // número não sair de lado.
  if (!deitar) {
    ctx.strokeStyle = cor.risco;
    ctx.fillStyle = cor.numero;
    ctx.font = "10px system-ui, sans-serif";
    ctx.lineWidth = 1;
    for (let cm = cmVisiveis.de; cm <= cmVisiveis.ate; cm += 10) {
      const y = Math.round(cm * px) + 0.5;
      const metro = cm % 100 === 0;
      ctx.beginPath();
      ctx.moveTo(metro ? REGUA - 10 : REGUA - 5, y);
      ctx.lineTo(REGUA, y);
      ctx.stroke();
      if (metro && cm > 0) ctx.fillText(`${cm / 100}m`, 2, y + 6);
    }
  }

  // Peças
  r.posicoes.forEach((p, i) => {
    const x = REGUA + p.x * px;
    const y = p.y * px;
    const w = p.largura * px;
    const h = p.altura * px;
    // Peça fora da janela não é desenhada (sem janela, todas estão nela).
    if (!naJanela(x, y, w, h)) return;
    const pedido = pedidos ? pedidos.pedidos[i] : null;
    const cor = pedido ? corDoPedido(pedido) : corDaPeca(p.item.indice);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    desenharArte(ctx, p, x, y, w, h, escala ? null : previaQueServe(p.item.img, Math.max(w, h) * dpr));
    ctx.restore();

    // No contorno, o traço segue a silhueta; no retângulo, a caixa mesmo.
    if (p.mascara) {
      contornar(ctx, p, REGUA, px, cor);
    } else {
      ctx.strokeStyle = cor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    }

    // Com mais de um pedido no risco, a caixa ganha um segundo traço, grosso,
    // na cor do pedido.
    if (pedido) {
      ctx.strokeStyle = cor;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    }

    // Seleção: o laranja da marca por cima da peça, só na tela. O hex vem
    // escrito porque canvas não lê variável de CSS; o valor é o do
    // `--accent` (ver `estilo/tokens.css`) e precisa acompanhá-lo.
    if (!escala && selecao.has(p.item.indice)) {
      ctx.fillStyle = comAlfa(tema.acento, 0.22);
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = tema.acento;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }

    // A sigla fica no lugar do rolo em que vai ser impressa; na tela deitada
    // ela gira junto com o rolo, que é o mesmo desenho visto de lado.
    const marca = pedidos && pedidos.marcas[i];
    if (marca) desenharSigla(ctx, marca, REGUA, px, escala ? 9 : 0);

    // Deitado, o nome é escrito depois — dentro do giro ele sairia de lado.
    if (comLegenda && !deitar && w > 46 && h > 18) {
      escreverNome(ctx, p, x, y, w, h, pedido);
    }
  });

  // A linha de corte entre bancadas. Vai por cima das peças de propósito: ela
  // não cruza nenhuma, e é ela que a pessoa procura no desenho para saber onde
  // o rolo se separa. Só no PNG e no PDF: na tela saiu, a pedido do dono (2026-12-28).
  const faixasDeBancada = bancadasDoResultado(r);
  if (escala && faixasDeBancada.length > 1) {
    ctx.save();
    ctx.strokeStyle = "#ff531f";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    cortesEntreBancadas(faixasDeBancada).forEach((cm) => {
      const y = Math.round(cm * px) + 0.5;
      ctx.beginPath();
      ctx.moveTo(REGUA, y);
      ctx.lineTo(REGUA + r.larguraTecido * px, y);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Onde a conferência pela arte pegou peça em cima de peça ou folga curta
  // (ver `conferenciaDaArte.js`). Só na tela: o PNG e o PDF nem saem com isso.
  const conferencia = r.conferencia;
  if (!escala && conferencia && conferencia.estado === "falhou") {
    ctx.save();
    ctx.strokeStyle = "#ff3b3b";
    ctx.lineWidth = 2.5;
    [...(conferencia.sobrepostos || []), ...(conferencia.curtos || [])].forEach((c) => {
      ctx.beginPath();
      ctx.arc(REGUA + c.x * px, c.y * px, Math.max(8, 2.5 * px), 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Contorno do tecido
  ctx.strokeStyle = cor.borda;
  ctx.lineWidth = 1;
  ctx.strokeRect(REGUA + 0.5, 0.5, r.larguraTecido * px - 1, r.consumo * px - 1);

  ctx.restore(); // fim do giro: daqui para baixo é o sentido da leitura

  if (reguaDeFora) desenharReguas(canvas, { px, x: jx, y: jy, larguraTecido: r.larguraTecido, tema });

  if (deitar) {
    /*
     * A régua deitada, na faixa de baixo — só no arquivo; na tela ela é de fora. O comprimento agora corre para a
     * direita, então a marca de metro é vertical e o número fica embaixo dela.
     */
    const baseDaRegua = alturaCanvas - REGUA;
    ctx.strokeStyle = cor.risco;
    ctx.fillStyle = cor.numero;
    ctx.font = "10px system-ui, sans-serif";
    ctx.lineWidth = 1;
    for (let cm = cmVisiveis.de; REGUA && cm <= cmVisiveis.ate; cm += 10) {
      const x = Math.round(cm * px) + 0.5;
      const metro = cm % 100 === 0;
      ctx.beginPath();
      ctx.moveTo(x, baseDaRegua);
      ctx.lineTo(x, baseDaRegua + (metro ? 10 : 5));
      ctx.stroke();
      if (metro && cm > 0) ctx.fillText(`${cm / 100}m`, x + 3, baseDaRegua + 20);
    }

    /*
     * E os nomes das peças, cada um no lugar que a peça ocupa depois do giro:
     * o comprimento vira X, e a largura do tecido vira Y de baixo para cima.
     */
    if (comLegenda) {
      r.posicoes.forEach((p, i) => {
        const x = p.y * px;
        const y = (r.larguraTecido - p.x - p.largura) * px;
        const w = p.altura * px;
        const h = p.largura * px;
        // Já na tela deitada: fora da janela, o nome não aparece.
        if (comJanela && (x > jx + larguraVista || x + w < jx || y > jy + alturaVista || y + h < jy)) return;
        if (w > 46 && h > 18) escreverNome(ctx, p, x, y, w, h, pedidos ? pedidos.pedidos[i] : null);
      });
    }
  }

  /*
   * A vista é o contrato com a seleção por área: com ela, um clique em pixel
   * vira centímetro de tecido. Vale só para o desenho DA TELA — o PNG e o PDF
   * têm escala própria, e guardar a deles faria a seleção mirar no lugar
   * errado (por isso ela é `null` quando veio `escala`).
   */
  return vista;
}

/** O nome da peça, numa tarja escura para não sumir dentro da arte. */
export function escreverNome(ctx, p, x, y, w, h, pedido = null) {
  const nome = `${p.item.nome}${p.item.qtd > 1 ? ` ${p.item.copia}` : ""}`;
  const texto = pedido ? `${pedido} · ${nome}` : nome;
  ctx.font = "11px system-ui, sans-serif";
  const largTexto = ctx.measureText(texto).width + 8;
  ctx.fillStyle = "rgba(8, 12, 14, 0.78)";
  ctx.fillRect(x + 3, y + 3, Math.min(largTexto, w - 6), 16);
  ctx.fillStyle = "#edf2f3";
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 3, y + 3, Math.min(largTexto, w - 6), 16);
  ctx.clip();
  ctx.fillText(texto, x + 7, y + 12);
  ctx.restore();
}

/**
 * A sigla do pedido, onde e do tamanho que ela sai impressa: preta, com
 * contorno branco, de pé no sentido do rolo. Na tela deitada ela gira junto
 * com o rolo — é o mesmo desenho, visto de lado.
 */
export function desenharSigla(ctx, marca, REGUA, px, corpoMinimo = 0) {
  const corpoReal = tamanhoDaFonteCm(marca.altura) * px;
  // No PNG (escala fixa) a sigla é o que separa os pedidos na mesa de corte:
  // a 4 px/cm ela sairia com ~2 px, então ganha um corpo mínimo, um pouco
  // maior que o real. Na tela, abaixo de 4 px viraria borrão e a tarja do nome
  // já leva o pedido.
  const corpo = Math.max(corpoReal, corpoMinimo);
  if (corpo < 4) return;
  const proporcao = corpoReal > 0 ? corpo / corpoReal : 1;
  const x = REGUA + marca.x * px;
  const base = (marca.y + marca.altura) * px;
  ctx.save();
  ctx.font = `bold ${corpo}px "Liberation Sans", Arial, Helvetica, sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(1, 2 * CONTORNO_DA_LETRA_CM * px * proporcao);
  ctx.strokeStyle = "#ffffff";
  ctx.strokeText(marca.texto, x, base);
  ctx.fillStyle = "#000000";
  ctx.fillText(marca.texto, x, base);
  ctx.restore();
}


/*
 * ===========================================================================
 * A MÍDIA VAZIA — o rolo antes de existir trabalho
 * ===========================================================================
 *
 * A mesa vazia era um retângulo preto com um cartão no meio, e só. Quem abria
 * o Encaixe não via NADA do tecido que estava prestes a usar: nem a largura,
 * nem a escala, nem que aquilo é um rolo que corre para a direita. O primeiro
 * arquivo solto fazia tudo isso aparecer de uma vez, e até lá a tela não
 * ensinava nada.
 *
 * ---------------------------------------------------------------------------
 * O DESENHO VEM DO OPTMIZE LITE
 * ---------------------------------------------------------------------------
 *
 * O rolo do painel web (`components/NestingCanvas.tsx`, lá no outro projeto) resolve
 * isto há tempos, e resolve bem: superfície própria, grade dupla nos dois
 * eixos, régua de traços laranja e a borda da mídia em três lados. Não há
 * motivo para inventar outro — e há um bom motivo para não inventar: são dois
 * programas da mesma casa que encaixam a mesma coisa, e quem usa os dois não
 * deveria ter de reaprender a olhar.
 *
 * Do painel web vem a ESTRUTURA. As cores exatas, não:
 *
 *   - o laranja do painel web é `#f97316`, e o desta casa é `#ff531f` — o da MARCA,
 *     lido do arquivo do logo (ver `estilo/tokens.css`). O acento daqui era
 *     justamente `#f97316` e foi trocado de propósito, porque lado a lado com
 *     a marca eram duas laranjas diferentes na mesma tela. Copiar o hex do
 *     painel web desfaria aquilo;
 *
 *   - os cinzas do painel web são quentes (`#1a1817`, um marrom escuro) e os desta
 *     folha são frios (`#171d21`, um azul escuro). Aqui ficam os frios, pelo
 *     mesmo motivo: é a paleta em que o resto do programa está pintado, e é a
 *     do risco de verdade, que vai substituir este desenho no lugar exato em
 *     que ele está.
 *
 * ---------------------------------------------------------------------------
 * A BORDA ABERTA E O DEGRADÊ DIZEM A MESMA COISA
 * ---------------------------------------------------------------------------
 *
 * O painel web desenha a borda da mídia em TRÊS lados — começo, cima e baixo — e
 * deixa a direita aberta. O comentário de lá explica: "o comprimento não tem
 * fim; fechar o retângulo à direita desenhava uma parede onde a mídia
 * continua, e o operador lia aquilo como acabou o material".
 *
 * Um risco PRONTO tem comprimento, e ali o corte reto na ponta é a informação.
 * Um rolo vazio não tem: quanto dele vai ser gasto é justamente o que ninguém
 * sabe ainda. Por isso aqui vão as duas coisas — a borda aberta do painel web E o
 * degradê, que faz o desenho inteiro (grade, borda, régua) rarear até sumir em
 * vez de ser cortado pela beirada do canvas.
 *
 * O fundo do canvas fica TRANSPARENTE (o `desenharEncaixe` pinta o seu de
 * `#0d1113`): é o degradê que tem de revelar a mesa por baixo, e um fundo
 * opaco sob ele daria um retângulo acabando no nada — o corte reto que se quer
 * evitar.
 */
/** Quantos px tem 1 cm na mesa, para o tecido ocupar a altura dela. */
export const escalaDaMesa = (altura, larguraTecido) => Math.max(0.6, (altura - REGUA_DA_MESA) / larguraTecido);

/**
 * A mesa sem encaixe: tecido, grade e réguas, com o canto do rolo em `camera`.
 * `comprimento` é onde o tecido acaba, em cm; sem ele, não acaba.
 */
export function desenharMidiaVazia(canvas, { larguraTecido, comprimento = Infinity, zoom = 1, camera = { x: REGUA_DA_MESA, y: REGUA_DA_MESA } } = {}) {
  const pai = canvas.parentElement;
  const largura = pai ? pai.clientWidth : 900;
  const altura = pai ? pai.clientHeight : 500;

  // Sem largura de tecido não há rolo para desenhar: some, em vez de inventar
  // um. É o estado de quem apagou o campo da largura para digitar outro.
  if (!larguraTecido || larguraTecido <= 0 || largura < 40 || altura < 40) {
    canvas.width = 0;
    canvas.height = 0;
    return;
  }

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(largura * dpr);
  canvas.height = Math.round(altura * dpr);
  canvas.style.width = `${largura}px`;
  canvas.style.height = `${altura}px`;

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const px = escalaDaMesa(altura, larguraTecido) * zoom;
  const tema = coresDaTela();
  pintarMesa(ctx, { largura, altura, px, larguraTecido, comprimento, tema, camera });
  desenharReguas(canvas, { px, x: -camera.x, y: -camera.y, larguraTecido, comprimento, tema });

}

/**
 * A MESA: a grade fica só no tecido, uma faixa mais clara e sem fim para a
 * direita (a não ser que venha o `comprimento`); fora dele, a cor lisa. Serve à mesa vazia, ao
 * rascunho da busca e ao encaixe pronto (pedido do dono, 2026-12-28; antes o
 * tecido sumia num degradê e ficava preso no alto).
 *
 * A grade é o acento do tema em opacidade baixa, um quadrado a cada 20 cm, como
 * os números da régua. Acima de uns 15% ela disputa com as peças. O tecido não
 * leva contorno: quem mostra a beira dele é a cor (pedidos do dono, 2026-12-28).
 */
function pintarMesa(ctx, { largura, altura, px, larguraTecido, comprimento = Infinity, tema, camera = { x: 0, y: 0 } }) {
  ctx.fillStyle = tema.fora;
  ctx.fillRect(0, 0, largura, altura);

  // O pedaço do tecido que aparece.
  const x = Math.max(0, camera.x);
  const y = Math.max(0, camera.y);
  const fim = Math.min(altura, camera.y + larguraTecido * px);
  const ponta = camera.x + comprimento * px;
  const direita = Math.min(largura, ponta);
  if (x >= direita || fim <= y) return;
  ctx.fillStyle = tema.tecido;
  ctx.fillRect(x, y, direita - x, fim - y);

  const passo = 20 * px;
  const riscar = (canto, ate, linha) => {
    for (let i = Math.max(1, Math.ceil(-canto / passo)); canto + i * passo < ate; i++) linha(Math.round(canto + i * passo) + 0.5);
  };
  ctx.strokeStyle = comAlfa(tema.acento, 0.13);
  ctx.lineWidth = 1;
  ctx.beginPath();
  riscar(camera.x, direita, (em) => { ctx.moveTo(em, y); ctx.lineTo(em, fim); });
  riscar(camera.y, fim, (em) => { ctx.moveTo(x, em); ctx.lineTo(direita, em); });
  ctx.stroke();
}

/**
 * A MESA DE CORTE da janela do Risco: a mesma mesa, grade e réguas do Encaixe,
 * num canvas só. Em `zoom` 1 a largura do tecido ocupa a altura, como lá. `pintar` recebe o canvas
 * já no canto do tecido. Devolve a escala.
 */
export function desenharMesaDeCorte(canvas, { larguraTecido, zoom = 1, anda = { x: 0, y: 0 }, papel, pintar }) {
  const largura = canvas.clientWidth, altura = canvas.clientHeight;
  if (largura < 40 || altura < 40 || !(larguraTecido > 0)) return 0;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(largura * dpr);
  canvas.height = Math.round(altura * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const R = REGUA_DA_MESA;
  const px = escalaDaMesa(altura, larguraTecido) * zoom;
  const camera = { x: R + anda.x, y: R + anda.y };
  const tema = coresDaTela();
  pintarMesa(ctx, { largura, altura, px, larguraTecido, tema, camera });
  ctx.save();
  ctx.translate(camera.x, camera.y);
  pintar?.(ctx, px, tema);
  ctx.restore();
  const regua = (x, y, r) => { ctx.save(); ctx.translate(x, y); riscarRegua(ctx, { ...r, px, papel, tema }); ctx.restore(); };
  regua(0, camera.y - R, { largura, altura: R, deitada: true, inicio: -camera.x, fimCm: Infinity });
  regua(camera.x - R, 0, { largura: R, altura, deitada: false, inicio: -camera.y, fimCm: larguraTecido });
  return px;
}

/*
 * ===========================================================================
 * O RASCUNHO — o encaixe enquanto ele ainda está sendo procurado
 * ===========================================================================
 *
 * Enquanto a busca corre, a mesa mostra a tentativa da vez: cada peça no
 * lugar em que o motor a pôs, com a arte dela em miniatura.
 *
 * ISTO NÃO É O `desenharEncaixe`, e a diferença é o ponto:
 *
 *   `desenharEncaixe`   desenha o RESULTADO — arte de cada peça, nome, régua,
 *                       legenda, linha de corte entre bancadas, seleção. É
 *                       caro, e tem de ser: é o que a pessoa vai conferir
 *                       antes de mandar cortar tecido de verdade.
 *
 *   `desenharRascunho`  desenha a MINIATURA da arte e nada mais. Chega várias
 *                       vezes por segundo enquanto a busca corre, e desenhar a
 *                       arte de trabalho a esse ritmo roubaria o processador
 *                       que a busca está usando.
 *
 * O QUE CHEGA AQUI é o quadro compacto que o worker transferiu — um
 * `Float32Array` de sete números por peça (x, y, largura, altura, rotação,
 * girado, índice da peça). Sem máscara nem contorno: a arte vai esticada na
 * caixa, girada como no resultado. Peça cuja miniatura ainda não ficou pronta
 * sai como retângulo.
 */

/** Sete números por peça, na ordem que `quadroDoEncaixe` empacota. */
const POR_PECA = 7;

/*
  A MINIATURA DA ARTE — 160 px no lado maior.

  A prévia da tela (`LADO_DA_PREVIA`, lá em cima) tem 1024 px e é feita para o
  risco pronto, visto de perto. O rascunho desenha dezenas de peças várias
  vezes por segundo num rolo que cabe na mesa: cada peça tem poucos pixels, e
  reduzir 1024 px a isso a cada quadro é trabalho jogado fora.
*/
const LADO_DA_MINIATURA = 160;
const miniaturas = new WeakMap();

/**
 * Faz (uma vez, sem esperar) a miniatura de cada arte — reduzida da prévia de
 * 1024 px quando ela já existe, que é bem mais barato que partir da arte de
 * trabalho, e em qualidade baixa de propósito: é rascunho.
 */
export function prepararMiniaturas(imagens) {
  for (const img of imagens) {
    if (!img || miniaturas.has(img)) continue;
    const fonte = previas.get(img) || img;
    const largura = img.naturalWidth || img.width;
    const altura = img.naturalHeight || img.height;
    const maior = Math.max(largura, altura);
    if (!maior || typeof createImageBitmap !== "function") {
      miniaturas.set(img, null);
      continue;
    }
    const fator = Math.min(1, LADO_DA_MINIATURA / maior);
    // Marcada antes de ficar pronta: outro quadro não começa a mesma.
    miniaturas.set(img, null);
    createImageBitmap(fonte, {
      resizeWidth: Math.max(1, Math.round(largura * fator)),
      resizeHeight: Math.max(1, Math.round(altura * fator)),
      resizeQuality: "low",
    })
      .then((mini) => { miniaturas.set(img, mini); })
      .catch(() => {});
  }
}

/*
  A MESA DO RASCUNHO, pronta. A grade, a borda e a régua são as mesmas em todo
  quadro da busca; repintá-las trinta vezes por segundo seria trabalho jogado
  fora. Ela é pintada uma vez num canvas à parte e só COPIADA a cada quadro —
  e refeita quando o tamanho, a largura do tecido ou o tema mudam.
*/
let mesaDoRascunho = null;
// Tema trocado: a mesa pronta tem as cores do outro. A guarda é para a
// bancada, que carrega este módulo no Node, sem janela.
if (typeof window !== "undefined") {
  window.addEventListener("optmize:tema", () => { mesaDoRascunho = null; });
}

function mesaPronta(largura, altura, px, larguraTecido, dpr) {
  const m = mesaDoRascunho;
  if (m && m.largura === largura && m.altura === altura
      && m.larguraTecido === larguraTecido && m.dpr === dpr) return m;
  const tema = coresDaTela();
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(largura * dpr);
  canvas.height = Math.round(altura * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pintarMesa(ctx, { largura, altura, px, larguraTecido, tema, camera: { x: REGUA_DA_MESA, y: REGUA_DA_MESA } });
  mesaDoRascunho = { canvas, largura, altura, larguraTecido, dpr, tema };
  return mesaDoRascunho;
}

/**
 * Até onde do rolo a mesa mostra, em centímetros, na escala de 100%: o que
 * cabe na largura da caixa. Quem anima usa para não montar peça que ficaria
 * fora da tela.
 */
export function alcanceDoRascunho(canvas, larguraTecido) {
  const pai = canvas.parentElement;
  if (!pai || !(larguraTecido > 0)) return 0;
  const px = escalaDaMesa(pai.clientHeight, larguraTecido);
  return pai.clientWidth / px;
}

export function desenharRascunho(canvas, {
  larguraTecido, pecas,
  /** As peças do trabalho: o índice do quadro aponta para a arte daqui. */
  artes = [],
  /** Peça que começa depois disto no rolo não é desenhada. */
  ateCm = Infinity,
  /**
   * Para animar a montagem: recebe o número da peça e diz se ela já entrou
   * (`0`) ou ainda não (`null`). Sem isto, todas são desenhadas.
   */
  momento = null,
} = {}) {
  /*
    A MESMA MESA E A MESMA ESCALA DA MÍDIA VAZIA (`desenharMidiaVazia`): a
    largura do tecido ocupa a altura da caixa — o zoom de 100% —, a grade e a
    régua ficam atrás, e o rolo corre para a direita até a beirada. A busca
    acontece na mesa que a pessoa já estava olhando.
  */
  const pai = canvas.parentElement;
  // O rascunho é a caixa inteira: a janela do risco anterior não serve aqui.
  if (pai && pai.dataset.janelaDoRisco) soltarJanela(canvas, pai);
  const largura = pai ? pai.clientWidth : 900;
  const alturaDisponivel = pai ? pai.clientHeight : 500;
  if (!larguraTecido || larguraTecido <= 0 || largura < 40 || alturaDisponivel < 40) return;

  const px = escalaDaMesa(alturaDisponivel, larguraTecido);
  const alturaDoTecido = larguraTecido * px;
  const altura = alturaDisponivel;
  const dpr = window.devicePixelRatio || 1;

  // Só mexe no tamanho do canvas quando ele realmente mudou: atribuir
  // `canvas.width` LIMPA o bitmap e refaz o buffer.
  const larguraCrua = Math.round(largura * dpr);
  const alturaCrua = Math.round(altura * dpr);
  if (canvas.width !== larguraCrua || canvas.height !== alturaCrua) {
    canvas.width = larguraCrua;
    canvas.height = alturaCrua;
    canvas.style.width = `${largura}px`;
    canvas.style.height = `${altura}px`;
  }

  const ctx = canvas.getContext("2d");
  const mesa = mesaPronta(largura, altura, px, larguraTecido, dpr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(mesa.canvas, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingQuality = "low";
  desenharReguas(canvas, { px, larguraTecido, tema: mesa.tema });

  /*
    DEITADO COMO O RESULTADO: a mesma moldura do `desenharEncaixe` — o desenho
    é feito em pé e a folha gira um quarto de volta, a partir do
    canto das réguas. A peça aparece no mesmo canto em que vai estar no final.
  */
  ctx.save();
  ctx.beginPath();
  ctx.rect(REGUA_DA_MESA, REGUA_DA_MESA, largura, alturaDoTecido);
  ctx.clip();
  ctx.translate(REGUA_DA_MESA, REGUA_DA_MESA + alturaDoTecido);
  ctx.rotate(-Math.PI / 2);

  ctx.fillStyle = comAlfa(mesa.tema.acento, 0.22);
  ctx.strokeStyle = comAlfa(mesa.tema.acento, 0.5);
  ctx.lineWidth = 1;
  const n = pecas ? Math.floor(pecas.length / POR_PECA) : 0;
  for (let i = 0; i < n; i++) {
    const b = i * POR_PECA;
    if (pecas[b + 1] >= ateCm) continue;
    if (momento && momento(i) == null) continue;
    const x = pecas[b] * px;
    const y = pecas[b + 1] * px;
    const w = pecas[b + 2] * px;
    const h = pecas[b + 3] * px;
    // Peça menor que um pixel não vira desenho, vira ruído cinza no canvas.
    if (w < 0.7 || h < 0.7) continue;
    const peca = artes[pecas[b + 6]];
    const mini = peca && peca.img ? miniaturas.get(peca.img) : null;
    if (mini) {
      desenharArte(ctx, { rot: pecas[b + 4], girado: pecas[b + 5] === 1, item: peca }, x, y, w, h, mini);
    } else {
      ctx.fillRect(x, y, w, h);
      if (w > 3 && h > 3) ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }
  ctx.restore();
}
