/**
 * ===========================================================================
 * BANCADA — o módulo de Corte: plano de enfesto, risco, leitores e arquivos
 * ===========================================================================
 *
 *     npm run bancada:corte-modulo
 *
 * O plano é conferido por conta própria (soma camada × risco) e contra o ótimo
 * achado por força bruta em ordens pequenas. O risco passa pelo motor de
 * verdade e é medido nos polígonos. O PLT e o DXF que saem são lidos de volta
 * pelos leitores do programa e comparados com o risco.
 */
const assert = require("node:assert/strict");
const { carregarDosMotores } = require("./motores");
const { carregarMotor } = require("./motor");

globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }) };
let casos = 0;
const caso = async (nome, fn) => { await fn(); casos++; console.log(`  ok  ${nome}`); };
const perto = (a, b, tol, oque) => assert.ok(Math.abs(a - b) <= tol, `${oque}: ${a} x ${b}`);

function sorteio(semente) {
  let s = semente >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** Frente com cava e decote, manga torta (não simétrica) e gola, por tamanho. */
function molde(fator, tamanho) {
  const e = (pts) => pts.map(([x, y]) => ({ x: x * fator, y: y * fator }));
  const peca = (nome, quantidade, pts, espelhar = false) => {
    const contorno = e(pts);
    return {
      tamanho, papel: "outro", nome, quantidade, contorno, furos: [],
      largura: Math.max(...contorno.map((p) => p.x)), altura: Math.max(...contorno.map((p) => p.y)),
      nos: null, marcacoes: {
        margem: 0, espelhar, piques: [], pontos: [],
        fio: { x: 5, y: 5, angulo: 0, comprimento: 6 },
      },
    };
  };
  return [
    peca("frente", 2, [[0, 22], [6, 18], [5, 3], [17, 0], [20, 7], [26, 10], [32, 7], [35, 0], [47, 3], [46, 18], [52, 22], [51, 70], [1, 70]]),
    peca("manga", 2, [[0, 14], [10, 4], [20, 0], [34, 5], [42, 16], [37, 25], [4, 22]], true),
    peca("gola", 1, [[0, 0], [44, 0], [44, 4], [0, 4]]),
  ];
}

function dxfAama(blocos, unidade = "METRIC") {
  const s = [];
  const par = (c, v) => s.push(String(c), String(v));
  const texto = (t) => { par(0, "TEXT"); par(8, "1"); par(10, 0); par(20, 0); par(40, 5); par(1, t); };
  const poli = (pts, camada, fechada) => {
    par(0, "POLYLINE"); par(8, camada); par(66, 1); par(70, fechada ? 1 : 0);
    pts.forEach(([x, y]) => { par(0, "VERTEX"); par(8, camada); par(10, x); par(20, y); });
    par(0, "SEQEND");
  };
  par(0, "SECTION"); par(2, "BLOCKS");
  blocos.forEach((b, i) => {
    par(0, "BLOCK"); par(8, "1"); par(2, `B${i}`); par(10, 0); par(20, 0);
    poli(b.corte, "1", true);
    if (b.costura) poli(b.costura, "14", true);
    if (b.fio) poli(b.fio, "7", false);
    if (b.dobra) poli(b.dobra, "6", false);
    texto(`Piece Name: ${b.nome}`); texto(`Size: ${b.tamanho}`); if (b.qtd) texto(`Quantity: ${b.qtd}`);
    par(0, "ENDBLK");
  });
  par(0, "ENDSEC"); par(0, "SECTION"); par(2, "ENTITIES");
  texto("Style Name: CAMISETA 01"); if (unidade) texto(`Units: ${unidade}`); texto("Sample Size: M");
  par(0, "ENDSEC"); par(0, "EOF");
  return s.join("\n");
}

(async () => {
  const c = await carregarDosMotores(["motores/corteGeometria.js", "motores/cortePlano.js", "motores/corteAama.js", "motores/corteExportar.js"]);
  const leitor = await carregarDosMotores(["motores/moldes.js"]);
  const motor = await carregarMotor();

  // ------------------------------------------------------------- o plano
  await caso("plano: cobre exatamente o pedido, respeita camadas e mesa (60 ordens sorteadas)", () => {
    const r = sorteio(11);
    for (let k = 0; k < 60; k++) {
      const tamanhos = ["P", "M", "G", "GG", "XG"].slice(0, 1 + Math.floor(r() * 5));
      const cores = ["preto", "branco", "azul"].slice(0, 1 + Math.floor(r() * 3));
      const quantidades = Object.fromEntries(cores.map((cor) => [cor, Object.fromEntries(tamanhos.map((t) => [t, Math.floor(r() * 90)]))]));
      if (cores.every((cor) => tamanhos.every((t) => !quantidades[cor][t]))) continue;
      const areas = Object.fromEntries(tamanhos.map((t, i) => [t, 9000 + i * 700]));
      const op = { larguraUtil: 170, maxCamadas: 5 + Math.floor(r() * 60), maxUnidades: 6, comprimentoDaMesa: 400, perdaDePonta: 2, sobraMaxima: 0 };
      const p = c.planejarEnfestos({ cores, tamanhos, quantidades }, areas, op);
      assert.ok(!p.erro, p.erro);
      for (const cor of cores) for (const t of tamanhos) {
        const cortada = p.enfestos.reduce((s, e) => s + (e.camadas[cor] || 0) * (e.composicao[t] || 0), 0);
        assert.equal(cortada, quantidades[cor][t], `ordem ${k}: ${cor} ${t}`);
      }
      for (const e of p.enfestos) {
        assert.ok(c.totalDeCamadas(e) <= op.maxCamadas);
        assert.ok(e.comprimentoEstimado + 4 <= 400 + 1e-9);
      }
    }
  });

  await caso("plano: proporção limpa vira um enfesto só", () => {
    const p = c.planejarEnfestos({ cores: ["preto"], tamanhos: ["P", "M", "G"], quantidades: { preto: { P: 40, M: 80, G: 40 } } },
      { P: 9000, M: 10000, G: 11000 }, { larguraUtil: 170, maxCamadas: 60, maxUnidades: 4 });
    assert.equal(p.enfestos.length, 1);
    assert.deepEqual(p.enfestos[0].composicao, { P: 1, M: 2, G: 1 });
    assert.deepEqual(p.enfestos[0].camadas, { preto: 40 });
  });

  await caso("plano: contra a força bruta em ordens pequenas (até 3% do ótimo)", () => {
    const r = sorteio(5);
    let pior = 0;
    for (let k = 0; k < 25; k++) {
      const pedido = { cores: ["x"], tamanhos: ["P", "M"], quantidades: { x: { P: 1 + Math.floor(r() * 14), M: 1 + Math.floor(r() * 14) } } };
      const areas = { P: 9000, M: 11000 };
      const op = { larguraUtil: 170, maxCamadas: 8, maxUnidades: 3, perdaDePonta: 2, preparoCm: 300, aproveitamentoSuposto: 0.8 };
      const cm = (a, b) => (a * 9000 + b * 11000) / (170 * 0.8);
      const memo = new Map();
      const otimo = (a, b) => {
        if (!a && !b) return 0;
        const chave = `${a},${b}`;
        if (memo.has(chave)) return memo.get(chave);
        let m = Infinity;
        for (let i = 0; i <= 3; i++) for (let j = 0; i + j <= 3; j++) if (i + j) for (let n = 1; n <= 8; n++) {
          if (i * n > a || j * n > b) break;
          m = Math.min(m, 300 + n * (cm(i, j) + 4) + otimo(a - i * n, b - j * n));
        }
        memo.set(chave, m);
        return m;
      };
      const p = c.planejarEnfestos(pedido, areas, op);
      const custo = p.enfestos.reduce((s, e) => s + 300 + c.totalDeCamadas(e) * (e.comprimentoEstimado + 4), 0);
      const melhor = otimo(pedido.quantidades.x.P, pedido.quantidades.x.M);
      assert.ok(custo >= melhor - 1e-6);
      pior = Math.max(pior, custo / melhor - 1);
    }
    console.log(`      pior distância do ótimo: ${(pior * 100).toFixed(2)}%`);
    assert.ok(pior <= 0.03);
  });

  await caso("plano: o risco medido que passou da mesa sai do plano, e tudo que o contém também", () => {
    const pedido = { cores: ["x"], tamanhos: ["P", "M"], quantidades: { x: { P: 40, M: 40 } } };
    const areas = { P: 9000, M: 10000 };
    const op = { larguraUtil: 160, maxCamadas: 50, comprimentoDaMesa: 368, perdaDePonta: 2, aproveitamentoSuposto: 0.75 };
    const naoCabem = [{ P: 2, M: 1 }, { P: 1, M: 2 }];
    const p = c.planejarEnfestos(pedido, areas, { ...op, naoCabem });
    assert.ok(!p.erro, p.erro);
    for (const e of p.enfestos) {
      assert.ok(e.comprimentoEstimado + 4 <= 368 + 1e-9);
      assert.ok(!naoCabem.some((n) => (e.composicao.P || 0) >= n.P && (e.composicao.M || 0) >= n.M));
    }
    for (const t of ["P", "M"]) assert.equal(p.enfestos.reduce((s, e) => s + (e.camadas.x || 0) * (e.composicao[t] || 0), 0), 40);
    // Medindo, a unidade sozinha só é recusada depois de medida.
    const justa = { ...op, comprimentoDaMesa: 80 };
    assert.match(c.planejarEnfestos(pedido, areas, justa).erro, /mesa/);
    assert.ok(!c.planejarEnfestos(pedido, areas, { ...justa, naoCabem: [] }).erro);
    assert.match(c.planejarEnfestos(pedido, areas, { ...justa, naoCabem: [{ M: 1 }] }).erro, /tamanho M não cabe/);
  });

  await caso("lista repartida: partes iguais, e a soma dos enfestos devolve a lista", () => {
    const lista = [["P", 5], ["P", 10], ["M", 6], ["M", 9], ["G", 1]].map(([tamanho, qtd]) => ({ tamanho, qtd }));
    const partes = c.partesDaLista(lista);
    assert.deepEqual(partes, { P: 5, M: 3, G: 1 });
    const p = c.planejarEnfestos({ cores: ["x"], tamanhos: ["P", "M", "G"], quantidades: { x: partes } }, { P: 20000, M: 25000, G: 30000 },
      { larguraUtil: 160, maxCamadas: 1, maxUnidades: 9, comprimentoDaMesa: 700, perdaDePonta: 2, aproveitamentoSuposto: 0.75, naoCabem: [partes] });
    assert.ok(!p.erro && p.enfestos.length > 1, p.erro);
    for (const e of p.enfestos) assert.ok(e.comprimentoEstimado + 4 <= 700 + 1e-9);
    for (const { tamanho, qtd } of lista) {
      const vao = p.enfestos.map((e) => c.copiasNoEnfesto(qtd, tamanho, { ...e, partes }));
      assert.ok(vao.every(Number.isInteger));
      assert.equal(vao.reduce((a, b) => a + b, 0), qtd);
    }
    assert.equal(c.copiasNoEnfesto(2, "P", { composicao: { P: 3 } }), 6);
  });

  await caso("plano: diz o que não dá (mesa curta, tamanho sem molde, ordem vazia)", () => {
    const base = { cores: ["x"], tamanhos: ["P"], quantidades: { x: { P: 5 } } };
    assert.match(c.planejarEnfestos(base, { P: 9000 }, { larguraUtil: 100, maxCamadas: 5, comprimentoDaMesa: 50 }).erro, /mesa/);
    assert.match(c.planejarEnfestos(base, {}, { larguraUtil: 100, maxCamadas: 5 }).erro, /molde/);
    assert.match(c.planejarEnfestos({ ...base, quantidades: {} }, { P: 1 }, { larguraUtil: 100, maxCamadas: 5 }).erro, /quantidade/);
  });

  await caso("consumo: camadas × (risco + duas pontas), peso pela largura total", () => {
    const k = c.consumoDoEnfesto(296, 50, { perdaDePonta: 2, larguraTotal: 180, gramatura: 160, precoMetro: 20 });
    perto(k.metros, 150, 1e-9, "metros"); perto(k.quilos, 43.2, 1e-9, "quilos"); perto(k.custo, 3000, 1e-9, "custo");
  });

  // ------------------------------------------------------------- a peça
  await caso("peça: par espelhado, fio deitado volta ao comprimento, encolhimento aumenta", () => {
    const pecas = c.pecasDaUnidade(molde(1, "M"), "M");
    assert.equal(pecas.length, 4);
    const [m1, m2] = pecas.filter((p) => /manga/.test(p.nome));
    assert.equal(m1.quantidade + m2.quantidade, 2);
    m1.contorno.forEach((p) => assert.ok(m2.contorno.some((q) => Math.abs(q.x - (m1.largura - p.x)) < 1e-3 && Math.abs(q.y - p.y) < 1e-3)));
    const deitada = molde(1, "M").slice(2);
    deitada[0].marcacoes.fio.angulo = 90;
    const [g] = c.pecasDaUnidade(deitada, "M");
    perto(g.largura, 4, 1e-6, "largura"); perto(g.altura, 44, 1e-6, "altura");
    perto(g.fio[0].x, g.fio[1].x, 1e-6, "fio na vertical");
    const [enc] = c.pecasDaUnidade(molde(1, "M").slice(2), "M", { encolheComprimento: 20, encolheLargura: 12 });
    perto(enc.altura, 5, 1e-3, "altura"); perto(enc.largura, 50, 1e-3, "largura");
  });

  // ------------------------------------------------------------- o risco
  const porTamanho = { P: c.pecasDaUnidade(molde(0.94, "P"), "P"), M: c.pecasDaUnidade(molde(1, "M"), "M") };
  let guardado = null;
  for (const folga of [0, 0.4]) {
    await caso(`risco: motor de verdade com folga ${folga} cm, conferido nos polígonos`, async () => {
      const larguraUtil = 172;
      const pecas = c.pecasDoRisco({ P: 1, M: 2 }, porTamanho);
      const { passo, raio } = c.gradeDoCorte(larguraUtil, folga);
      const itens = c.itensParaOMotor(pecas, { passo, raio, giro: "180" });
      const r = await motor.buscarMelhorEncaixe(itens, {
        larguraTecido: larguraUtil, espaco: folga, passo, raio, alturaMax: 0, tempoMaximoMs: 4000, msSemGanho: 2000, comprimentoBancada: null,
      });
      assert.equal(r.naoEncaixadas.length, 0);
      const posicoes = c.posicoesDoResultado(r);
      const conf = c.conferirRisco({ pecas, posicoes, larguraUtil, folga });
      assert.deepEqual(conf.erros, []);
      console.log(`      ${conf.comprimento.toFixed(1)} cm, ${(conf.aproveitamento * 100).toFixed(1)}% (contorno exato), menor distância ${conf.menorDistancia.toFixed(3)} cm, célula ${passo} cm`);
      assert.ok(conf.aproveitamento > 0.6 && conf.aproveitamento < 1);
      guardado = { nome: "teste", larguraUtil, comprimento: conf.comprimento, pecas, posicoes };
    });
  }

  await caso("conferência: acusa peça em cima, fora do tecido, faltando, repetida, giro e folga", () => {
    const { pecas, posicoes, larguraUtil } = guardado;
    const tipos = (mexidas, extra = {}) => new Set(c.conferirRisco({ pecas, posicoes: mexidas, larguraUtil, folga: 0.4, ...extra }).erros.map((e) => e.tipo));
    const mexer = (i, m) => posicoes.map((p, k) => (k === i ? { ...p, ...m } : p));
    assert.ok(tipos(mexer(1, { x: posicoes[0].x + 3, y: posicoes[0].y + 3 })).has("sobreposicao"));
    assert.ok(tipos([...posicoes, posicoes[0]]).has("sobreposicao"), "a mesma peça no mesmo lugar");
    assert.ok(tipos(mexer(0, { x: larguraUtil - 1 })).has("fora-do-tecido"));
    assert.ok(tipos(posicoes.slice(1)).has("quantidade"));
    assert.ok(tipos(mexer(0, { rot: 90 })).has("giro-proibido"));
    assert.ok(tipos(posicoes, { folga: 5 }).has("folga"));
    assert.ok(tipos(posicoes, { comprimentoMaximo: 10 }).has("maior-que-a-mesa"));
  });

  // --------------------------------------------------------- os arquivos
  const comprimentoDasPecas = () => {
    // No arquivo: comprimento no X, largura no Y, para cima; o leitor devolve cada peça no canto dela.
    const { pecas, posicoes } = guardado;
    return posicoes.map((p) => ({ larg: pecas[p.peca].altura, alt: pecas[p.peca].largura, area: c.areaDoContorno(pecas[p.peca].contorno) }))
      .sort((a, b) => a.area - b.area);
  };
  for (const [nome, escrever, ler] of [["PLT", "riscoParaPLT", "lerMoldesPLT"], ["DXF", "riscoParaDXF", "lerMoldesDXF"]]) {
    await caso(`${nome}: lido de volta traz todas as peças na medida, sem espelhar`, () => {
      const lido = leitor[ler](c[escrever](guardado));
      assert.ok(!lido.erro, lido.erro);
      const esperado = comprimentoDasPecas();
      const achado = lido.moldes.map((m) => ({ larg: m.largura, alt: m.altura, area: c.areaDoContorno(m.contorno), m })).sort((a, b) => a.area - b.area);
      assert.equal(achado.length, esperado.length);
      achado.forEach((a, i) => {
        perto(a.larg, esperado[i].larg, 0.02, "comprimento"); perto(a.alt, esperado[i].alt, 0.02, "largura"); perto(a.area, esperado[i].area, 1, "área");
      });
      // Espelho: UMA manga torta sozinha. Deitar o risco é girar 90°, então o
      // ponto (x, y) da peça tem de voltar em (y, largura − x).
      const manga = guardado.pecas.find((p) => p.nome === "manga" && p.tamanho === "M");
      const so = leitor[ler](c[escrever]({ nome: "x", larguraUtil: 100, comprimento: 50, pecas: [{ ...manga, copias: 1 }], posicoes: [{ peca: 0, x: 0, y: 0, rot: 0 }] }));
      const volta = so.moldes[0].contorno;
      manga.contorno.forEach((p) => assert.ok(volta.some((q) => Math.hypot(q.x - p.y, q.y - (manga.largura - p.x)) < 0.02), "a peça voltou espelhada"));
    });
  }

  // ------------------------------------------------------------ o AAMA
  await caso("AAMA: nome, grade, par, fio deitado, milímetro; ignora a costura", () => {
    const ret = (l, a) => [[0, 0], [l, 0], [l, a], [0, a]];
    const d = c.lerAama(dxfAama([
      ...["G", "P", "M"].map((t, i) => ({ nome: "FRENTE", tamanho: t, qtd: "1", corte: ret([720, 680, 700][i], 500), costura: ret(600, 400), fio: [[100, 250], [600, 250]] })),
      ...["P", "M", "G"].map((t) => ({ nome: "MANGA", tamanho: t, qtd: "1,1", corte: ret(300, 200), fio: [[100, 20], [100, 180]] })),
    ]));
    assert.ok(!d.erro && !d.naoEhAama);
    assert.equal(d.nome, "CAMISETA 01"); assert.deepEqual(d.tamanhos, ["P", "M", "G"]); assert.equal(d.base, "M");
    const [frente, manga] = d.pecas;
    // O fio corria no comprimento da frente: ela fica em pé.
    perto(frente.porTamanho.M.altura, 70, 1e-6, "altura"); perto(frente.porTamanho.M.largura, 50, 1e-6, "largura");
    assert.deepEqual([manga.quantidade, manga.espelhar], [2, true]);
    const m = c.moldeDoCorte({ ...d, origem: "DXF-AAMA", papelDe: () => "outro" });
    assert.equal(m.pecas.length, 6);
    assert.equal(c.pecasDaUnidade(m.pecas, "M").length, 3);
  });

  await caso("AAMA: meia peça na dobra é aberta; inteira com marca no meio fica como está", () => {
    const meia = [[0, 0], [250, 0], [250, 500], [100, 700], [0, 650]];
    const d = c.lerAama(dxfAama([{ nome: "COSTAS", tamanho: "M", corte: meia, dobra: [[0, 0], [0, 650]], fio: [[50, 50], [50, 400]] }]));
    const l = d.pecas[0].porTamanho.M;
    perto(l.largura, 50, 1e-6, "largura aberta"); perto(l.altura, 70, 1e-6, "altura");
    perto(l.area, 2 * c.areaDoContorno(meia.map(([x, y]) => ({ x: x / 10, y: y / 10 }))), 1e-6, "área dobra");
    const inteira = c.lerAama(dxfAama([{ nome: "C", tamanho: "M", corte: [[0, 0], [500, 0], [500, 700], [0, 700]], dobra: [[250, 0], [250, 700]] }]));
    perto(inteira.pecas[0].porTamanho.M.largura, 50, 1e-6, "inteira");
  });

  await caso("AAMA: DXF comum é recusado como AAMA, e não adivinhado", () => {
    assert.equal(c.lerAama(c.riscoParaDXF(guardado)).naoEhAama, true);
  });

  console.log(`conferir-corte-modulo: ${casos} casos passaram.`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
