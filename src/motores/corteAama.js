/**
 * ===========================================================================
 * O DXF-AAMA / ASTM — o molde graduado que a Audaces e os outros CAD exportam
 * ===========================================================================
 *
 * É um DXF comum com combinado: cada BLOCO é uma peça num tamanho, a camada
 * diz o que cada traço é, e o nome, o tamanho e a quantidade vêm em textos
 * ("Piece Name: FRENTE", "Size: M", "Quantity: 1,1"). As camadas usadas aqui:
 *
 *     1  contorno de corte        7  fio
 *     4  piques                   11 recorte de dentro
 *     6  linha de espelho (dobra) 13 furo
 *
 * O leitor geral (`lerMoldesDXF`) não olha camada: daria a linha de costura, a
 * peça de cada tamanho e o fio como contornos soltos. Este só aceita o arquivo
 * que segue o combinado; o que não segue volta com `naoEhAama` e a tela cai no
 * leitor geral, dizendo isso.
 *
 * NÃO LÊ a tabela de regras de graduação (`.rul`): o arquivo que só traz o
 * tamanho base e as regras entra só com o base, com aviso.
 *
 * Conferido com arquivos montados na bancada (`bancada:corte-modulo`). Nenhum
 * arquivo real da Audaces neste formato passou por aqui ainda.
 */
import {
  paresDXF, estruturaDXF, amarrarVertices, linhasDaEntidade, montarLacos, valorDe, DXF_UNIDADES, chutarUnidadeDXF,
} from "./moldes";
import { areaDoContorno, caixaDosPontos } from "./corteGeometria";
import { moldeGraduado } from "./pltGraduado";

const textoDe = (e) => valorDe(e, 1, "").replace(/\\[A-Za-z][^;]*;/g, "").trim();
const ehTexto = (e) => e.tipo === "TEXT" || e.tipo === "MTEXT" || e.tipo === "ATTRIB";

/** `Piece Name: FRENTE` → ["piece name", "FRENTE"]. */
function campos(entidades) {
  const saida = {};
  for (const e of entidades) {
    if (!ehTexto(e)) continue;
    const m = textoDe(e).match(/^\s*([A-Za-z][A-Za-z ]*?)\s*:\s*(.*)$/);
    if (m && !(m[1].toLowerCase() in saida)) saida[m[1].toLowerCase()] = m[2].trim();
  }
  return saida;
}

/** "2" → 2 iguais; "1,1" → um par, a segunda espelhada. */
function quantidadeDe(texto) {
  const n = String(texto || "").split(/[,;/]/).map((v) => parseInt(v, 10)).filter((v) => v > 0);
  if (n.length === 0) return { quantidade: 1, espelhar: false };
  return { quantidade: n.reduce((a, b) => a + b, 0), espelhar: n.length > 1 };
}

/**
 * A peça na dobra: quando a linha de espelho está na BEIRA do contorno, o
 * arquivo traz meia peça e ela precisa ser aberta. Passando pelo meio, a peça
 * já veio inteira e a linha é só marca.
 */
function abrirNaDobra(pontos, dobra) {
  const [a, b] = [dobra[0], dobra[dobra.length - 1]];
  const n = Math.hypot(b.x - a.x, b.y - a.y);
  if (n < 1e-9) return null;
  const lado = (p) => ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / n;
  const c = caixaDosPontos(pontos);
  const perto = Math.max(c.x1 - c.x0, c.y1 - c.y0) * 1e-3;
  const lados = pontos.map(lado);
  if (Math.min(...lados) < -perto && Math.max(...lados) > perto) return null;
  // Começa logo depois do trecho que está em cima da dobra.
  const naLinha = lados.map((d) => Math.abs(d) <= perto);
  const total = pontos.length;
  const inicio = naLinha.findIndex((v, i) => v && !naLinha[(i + 1) % total]);
  if (inicio < 0) return null;
  const volta = Array.from({ length: total }, (_, i) => (inicio + i) % total);
  const fim = volta.findIndex((i, k) => k > 0 && naLinha[i]);
  if (fim < 0) return null;
  const meia = volta.slice(0, fim + 1).map((i) => pontos[i]);
  const u = { x: (b.x - a.x) / n, y: (b.y - a.y) / n };
  const espelho = (p) => {
    const t = (p.x - a.x) * u.x + (p.y - a.y) * u.y;
    return { x: 2 * (a.x + t * u.x) - p.x, y: 2 * (a.y + t * u.y) - p.y };
  };
  return [...meia, ...meia.slice(1, -1).reverse().map(espelho)];
}

const ORDEM = ["RN", "PPP", "PP", "P", "M", "G", "GG", "XG", "XGG", "EG", "EGG", "EXG", "XXG", "XXXG", "XS", "S", "L", "XL", "XXL", "XXXL"];
export function ordenarTamanhos(nomes) {
  const peso = (t) => {
    const n = parseFloat(t);
    if (/^\d/.test(t) && Number.isFinite(n)) return n;
    const i = ORDEM.indexOf(t.toUpperCase());
    return i >= 0 ? 1000 + i : 5000;
  };
  return nomes.map((t, i) => ({ t, i })).sort((a, b) => peso(a.t) - peso(b.t) || a.i - b.i).map((x) => x.t);
}

/**
 * `{ nome, tamanhos, base, pecas: [{ nome, quantidade, espelhar, porTamanho, faltam }], avisos }`
 * no mesmo desenho de `casarComOGabarito` (pltGraduado.js); cada laço já com o
 * fio na vertical. Ou `{ erro }`, ou `{ naoEhAama: true }`.
 */
export function lerAama(texto) {
  const pares = paresDXF(texto);
  if (!pares || pares.length === 0) return { erro: "Não consegui ler esse DXF. Ele precisa estar em formato ASCII." };
  const { cabecalho, entidades, blocos } = estruturaDXF(pares);
  amarrarVertices(entidades);
  Object.values(blocos).forEach((b) => amarrarVertices(b.entidades));

  const candidatos = Object.values(blocos).map((b) => ({ b, c: campos(b.entidades) }))
    .filter(({ b, c }) => (c["piece name"] || c.size) && b.entidades.some((e) => valorDe(e, 8) === "1" && !ehTexto(e)));
  if (candidatos.length === 0) return { naoEhAama: true };

  const geral = campos(entidades);
  const avisos = [];
  const tracos = (b, camada) => b.entidades.filter((e) => valorDe(e, 8) === camada && !ehTexto(e))
    .flatMap((e) => linhasDaEntidade(e, blocos));
  const unidadeEscrita = (geral.units || candidatos.map((x) => x.c.units).find(Boolean) || "").toUpperCase();
  let unidade = /METRIC|MM/.test(unidadeEscrita) ? DXF_UNIDADES[4]
    : /ENGLISH|INCH/.test(unidadeEscrita) ? DXF_UNIDADES[1] : DXF_UNIDADES[Number(cabecalho.$INSUNITS)];
  if (!unidade) {
    const c = caixaDosPontos(candidatos.flatMap(({ b }) => tracos(b, "1").flatMap((l) => l.pontos)));
    unidade = chutarUnidadeDXF({ largura: c.x1 - c.x0, altura: c.y1 - c.y0 });
    avisos.push(`O arquivo não diz a unidade; usei ${unidade.nome} pelo tamanho das peças. Confira as medidas.`);
  }
  const f = unidade.fator;
  // DXF cresce para cima e a tela para baixo.
  const emCm = (p) => ({ x: p.x * f, y: -p.y * f });

  const porNome = new Map();
  const ordemDosTamanhos = [];
  let semFio = 0;
  for (const { b, c } of candidatos) {
    const nome = c["piece name"] || b.nome;
    const tamanho = c.size || "único";
    const lacos = montarLacos(tracos(b, "1").map((l) => ({ ...l, pontos: l.pontos.map(emCm) })), 0.02)
      .map((p) => (Math.hypot(p[0].x - p.at(-1).x, p[0].y - p.at(-1).y) < 0.02 ? p.slice(0, -1) : p))
      .sort((p, q) => areaDoContorno(q) - areaDoContorno(p));
    if (!lacos[0] || areaDoContorno(lacos[0]) < 1) { avisos.push(`${nome} ${tamanho}: o contorno não fecha; ficou de fora.`); continue; }
    let contorno = lacos[0];
    const dobra = tracos(b, "6")[0];
    if (dobra) {
      const aberta = abrirNaDobra(contorno, dobra.pontos.map(emCm));
      if (aberta) { contorno = aberta; avisos.push(`${nome} ${tamanho}: veio na dobra e foi aberta pela linha de espelho.`); }
    }
    let furos = montarLacos(tracos(b, "11").map((l) => ({ ...l, pontos: l.pontos.map(emCm) })), 0.02);

    const fio = tracos(b, "7").map((l) => [emCm(l.pontos[0]), emCm(l.pontos.at(-1))])
      .sort((p, q) => Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y) - Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y))[0];
    if (fio) {
      let dx = fio[1].x - fio[0].x, dy = fio[1].y - fio[0].y;
      const n = Math.hypot(dx, dy);
      if (n > 1e-6) {
        dx /= n; dy /= n;
        // O fio não tem ponta de cima: escolhe o sentido que gira menos.
        if (dy < -1e-9 || (Math.abs(dy) <= 1e-9 && dx < 0)) { dx = -dx; dy = -dy; }
        const girar = (p) => ({ x: p.x * dy - p.y * dx, y: p.x * dx + p.y * dy });
        contorno = contorno.map(girar);
        furos = furos.map((l) => l.map(girar));
      }
    } else semFio++;

    const caixa = caixaDosPontos(contorno);
    if (!porNome.has(nome)) porNome.set(nome, { nome, ...quantidadeDe(c.quantity), porTamanho: {} });
    porNome.get(nome).porTamanho[tamanho] = {
      pontos: contorno, furos, caixa, largura: caixa.x1 - caixa.x0, altura: caixa.y1 - caixa.y0, area: areaDoContorno(contorno),
    };
    if (!ordemDosTamanhos.includes(tamanho)) ordemDosTamanhos.push(tamanho);
  }
  if (porNome.size === 0) return { erro: "Nenhuma peça desse DXF-AAMA tem o contorno fechado.", avisos };

  const tamanhos = ordenarTamanhos(ordemDosTamanhos);
  const pecas = [...porNome.values()].map((p) => ({ ...p, faltam: tamanhos.filter((t) => !p.porTamanho[t]) }));
  pecas.filter((p) => p.faltam.length).forEach((p) => avisos.push(`${p.nome}: sem o tamanho ${p.faltam.join(", ")}.`));
  if (semFio) avisos.push(`${semFio} contorno(s) sem a linha do fio: confira o sentido antes de gravar.`);
  if (tamanhos.length === 1) avisos.push("Veio um tamanho só. Se a graduação está num .rul, exporte os tamanhos já graduados.");
  const pedida = geral["sample size"];
  return {
    nome: geral["style name"] || "", tamanhos, pecas, avisos, unidade: unidade.nome,
    base: tamanhos.includes(pedida) ? pedida : tamanhos[Math.floor((tamanhos.length - 1) / 2)],
  };
}

/** O laço girado 90°: a peça cujo fio veio deitado no arquivo. */
export function deitarLaco(l) {
  const girar = (p) => ({ x: -p.y, y: p.x });
  const pontos = l.pontos.map(girar);
  const caixa = caixaDosPontos(pontos);
  return { ...l, pontos, furos: (l.furos || []).map((f) => f.map(girar)), caixa, largura: l.altura, altura: l.largura };
}

/**
 * O molde conferido, pronto para `POST /api/moldes`. É o `moldeGraduado` de
 * sempre mais o que o corte precisa: o par espelhado, os recortes de dentro e
 * a peça deitada de volta ao fio. Nasce pronto, e não rascunho: quem conferiu
 * foi a pessoa, na tela.
 */
export function moldeDoCorte({ nome, tamanhos, base, pecas, origem, papelDe }) {
  const prontas = pecas.map((p) => (!p.deitar ? p : {
    ...p, porTamanho: Object.fromEntries(Object.entries(p.porTamanho).map(([t, l]) => [t, deitarLaco(l)])),
  }));
  const molde = moldeGraduado({ nome, tamanhos: tamanhos.map((t) => ({ nome: t, base: t === base })), pecas: prontas, papelDe });
  return {
    ...molde,
    situacao: "pronto",
    observacoes: `Importado no Corte (${origem}).`,
    pecas: molde.pecas.map((linha) => {
      const peca = prontas[linha.grupo];
      const l = peca.porTamanho[linha.tamanho];
      return {
        ...linha,
        origem,
        furos: (l.furos || []).map((f) => f.map((q) => ({ x: q.x - l.caixa.x0, y: q.y - l.caixa.y0 }))),
        marcacoes: { ...linha.marcacoes, espelhar: !!peca.espelhar && peca.quantidade >= 2 },
      };
    }),
  };
}
