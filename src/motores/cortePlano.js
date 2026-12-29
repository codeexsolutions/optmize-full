/**
 * ===========================================================================
 * O PLANO DE ENFESTO — a grade da ordem repartida em riscos e camadas
 * ===========================================================================
 *
 * A ordem pede quantidades por COR e TAMANHO. Um enfesto é um risco (quantas
 * unidades de cada tamanho estão desenhadas nele) e uma pilha de camadas de
 * tecido (quantas de cada cor). Cada camada sai com o risco inteiro:
 *
 *     cortado[cor][tamanho] = soma, nos enfestos, de camadas[cor] × risco[tamanho]
 *
 * O plano escolhe os enfestos para cobrir o pedido gastando menos. Quem pesa:
 *
 *   as PONTAS    cada camada perde um tanto nas duas pontas, então risco
 *                comprido com poucas camadas perde menos por peça;
 *   o PREPARO    cada enfesto custa montar mesa, riscar e cortar. Entra como
 *                centímetros de tecido (`preparoCm`), que é o botão entre
 *                "menos tecido" e "menos enfestos";
 *   a SOBRA      peça cortada além do pedido, só até `sobraMaxima` por
 *                cor/tamanho.
 *
 * É busca em feixe com limite de tempo, e não prova de ótimo: a cada passo
 * experimenta os riscos que cabem na mesa e guarda os melhores começos. O comprimento aqui é
 * ESTIMADO (área ÷ largura ÷ aproveitamento suposto). O de verdade vem do
 * encaixe de cada risco, e o consumo é refeito com ele (`consumoDoEnfesto`).
 */

const FEIXE = 24;
/** Só uma trava contra ordem absurda: cada passo corta alguma coisa, então a busca acaba. */
const MAXIMO_DE_ENFESTOS = 400;
/** Quantas composições diferentes de risco são experimentadas, no máximo. */
const MAXIMO_DE_RISCOS = 6000;

/** As composições possíveis: vetores com soma de 1 a `unidades`. */
function composicoes(quantos, unidades, tetos) {
  const saida = [];
  const atual = new Array(quantos).fill(0);
  const descer = (i, resta) => {
    if (saida.length >= MAXIMO_DE_RISCOS) return;
    if (i === quantos) {
      if (resta < unidades) saida.push(atual.slice());
      return;
    }
    for (let v = 0; v <= Math.min(resta, tetos[i]); v++) {
      atual[i] = v;
      descer(i + 1, resta - v);
    }
    atual[i] = 0;
  };
  descer(0, unidades);
  return saida;
}

/** O maior número de unidades por risco cuja lista de composições cabe no teto. */
function unidadesQueCabem(tamanhos, pedido) {
  let u = 1, conta = tamanhos;
  while (u < pedido) {
    const proxima = (conta + 1) * (tamanhos + u + 1) / (u + 1) - 1;
    if (proxima > MAXIMO_DE_RISCOS) break;
    conta = proxima;
    u++;
  }
  return u;
}

/** Corta a pilha até `teto`, tirando primeiro da cor com mais camadas. */
function baixarPara(camadas, teto) {
  const saida = camadas.slice();
  let total = saida.reduce((a, b) => a + b, 0);
  while (total > teto) {
    let maior = 0;
    for (let c = 1; c < saida.length; c++) if (saida[c] > saida[maior]) maior = c;
    const tira = Math.min(total - teto, Math.max(1, Math.ceil(saida[maior] / 4)));
    saida[maior] -= tira;
    total -= tira;
  }
  return { camadas: saida, total };
}

/**
 * As pilhas que vale experimentar com este risco, dado o que falta. A mais alta
 * que cabe quase sempre é a boa, mas não sempre: 14 camadas numa mesa de 8 saem
 * melhor como 7 + 7 (o mesmo risco duas vezes) do que 8 + 6, e às vezes parar
 * antes deixa um resto que fecha sozinho no risco seguinte. Medido contra a
 * força bruta: só a mais alta ficava até 14% acima do ótimo.
 *
 * Nenhuma passa do que ainda é preciso, nem do pedido mais a sobra permitida.
 */
function pilhasPossiveis(risco, falta, sobraMaxima, maxCamadas, soAMaisAlta) {
  const camadas = falta.map((linha) => {
    let pode = Infinity, precisa = 0;
    for (let t = 0; t < risco.length; t++) {
      if (!risco[t]) continue;
      pode = Math.min(pode, Math.floor((linha[t] + sobraMaxima) / risco[t]));
      precisa = Math.max(precisa, Math.ceil(linha[t] / risco[t]));
    }
    return Math.max(0, Math.min(pode, precisa));
  });
  const inteira = camadas.reduce((a, b) => a + b, 0);
  if (inteira === 0) return [];
  const alta = Math.min(inteira, maxCamadas);
  if (soAMaisAlta) return [baixarPara(camadas, alta)];
  const alturas = new Set([alta]);
  const partes = Math.ceil(inteira / maxCamadas);
  for (const n of [partes, partes + 1]) if (n > 1) alturas.add(Math.min(alta, Math.ceil(inteira / n)));
  // Pilha baixa: vale tentar todas. Alta: as próximas do topo bastam.
  for (let n = alta - 1; n >= 1 && n >= (alta <= 12 ? 1 : alta - 3); n--) alturas.add(n);
  return [...alturas].map((n) => baixarPara(camadas, n));
}

/**
 * `pedido`: `{ cores: [nome], tamanhos: [nome], quantidades: { [cor]: { [tamanho]: n } } }`.
 * `areaPorTamanho`: cm² de uma unidade, `{ [tamanho]: area }`.
 *
 * `naoCabem`: as composições que quem chama já mediu e passaram da mesa; elas, e
 * tudo que as contém, ficam de fora. Com a lista (mesmo vazia), quem chama está
 * medindo: a unidade sozinha não é recusada só pela estimativa.
 *
 * Devolve `{ enfestos: [{ composicao, camadas, comprimentoEstimado }], ... }`
 * ou `{ erro }`.
 */
export function planejarEnfestos(pedido, areaPorTamanho, opcoes) {
  const {
    larguraUtil, maxCamadas, maxUnidades = 6, comprimentoDaMesa = null,
    perdaDePonta = 2, preparoCm = 300, sobraMaxima = 0, aproveitamentoSuposto = 0.8, limiteMs = 4000, naoCabem = null,
  } = opcoes;
  if (!(larguraUtil > 0)) return { erro: "A largura útil do tecido precisa ser maior que zero." };
  if (!(maxCamadas >= 1)) return { erro: "O enfesto precisa de pelo menos uma camada." };

  const tamanhos = pedido.tamanhos.filter((t) => pedido.cores.some((c) => (pedido.quantidades[c]?.[t] || 0) > 0));
  const cores = pedido.cores.filter((c) => tamanhos.some((t) => (pedido.quantidades[c]?.[t] || 0) > 0));
  if (tamanhos.length === 0) return { erro: "A ordem não tem nenhuma quantidade." };
  const semArea = tamanhos.filter((t) => !(areaPorTamanho[t] > 0));
  if (semArea.length) return { erro: `O molde não tem peças no tamanho ${semArea.join(", ")}.` };

  const comprimentoDe = (risco) =>
    risco.reduce((s, n, i) => s + n * areaPorTamanho[tamanhos[i]], 0) / (larguraUtil * aproveitamentoSuposto);
  const mesaUtil = comprimentoDaMesa ? comprimentoDaMesa - 2 * perdaDePonta : Infinity;
  const inicial = cores.map((c) => tamanhos.map((t) => Math.max(0, Math.floor(pedido.quantidades[c]?.[t] || 0))));
  const tetos = tamanhos.map((_, t) => Math.max(...inicial.map((l) => l[t])) + sobraMaxima);

  const unidades = unidadesQueCabem(tamanhos.length, Math.max(1, Math.floor(maxUnidades)));
  const riscos = composicoes(tamanhos.length, unidades, tetos)
    .map((r) => ({ r, comprimento: comprimentoDe(r), unidades: r.reduce((a, b) => a + b, 0) }))
    .filter((x) => x.comprimento <= mesaUtil || (naoCabem && x.unidades === 1 && x.comprimento * aproveitamentoSuposto <= mesaUtil))
    .filter((x) => !naoCabem?.some((c) => tamanhos.every((t, i) => x.r[i] >= (c[t] || 0))));
  const cabeSozinho = tamanhos.filter((_, t) => !riscos.some((x) => x.r[t] === 1 && x.unidades === 1));
  if (cabeSozinho.length) return { erro: `Uma unidade do tamanho ${cabeSozinho.join(", ")} não cabe no comprimento da mesa.` };

  const cmPorUnidade = tamanhos.map((t) => areaPorTamanho[t] / (larguraUtil * aproveitamentoSuposto));
  const maisUnidades = Math.max(...riscos.map((x) => x.unidades));
  const resto = (falta) => {
    let cm = 0, pecas = 0, buracos = 0;
    for (const linha of falta) for (let t = 0; t < linha.length; t++) if (linha[t] > 0) { cm += linha[t] * cmPorUnidade[t]; pecas += linha[t]; buracos++; }
    return { cm, pecas, buracos };
  };
  const pedidas = resto(inicial).pecas;
  /** O que falta custa PELO MENOS isto: o tecido, as pontas e os preparos com tudo cheio. */
  const pisoDoQueFalta = (r) => (r.pecas === 0 ? 0
    : r.cm + Math.ceil(r.pecas / maisUnidades) * 2 * perdaDePonta + Math.ceil(r.pecas / (maisUnidades * maxCamadas)) * preparoCm);
  /**
   * A ordem do feixe. O piso sozinho engana: prefere quem cortou POUCO, porque
   * ainda gastou pouca ponta. Aqui o gasto além do tecido (pontas e preparos) é
   * projetado por peça já cortada; e resto espalhado em muitas combinações de
   * cor e tamanho pesa, porque é ele que vira enfesto pequeno no fim.
   */
  const notaDoComeco = (tecido, extra, r) => {
    const cortadas = pedidas - r.pecas;
    return tecido + r.cm + extra * (pedidas / Math.max(1, cortadas)) + r.buracos * preparoCm * 0.15;
  };

  let melhor = null;
  let interrompido = false;
  /** Uma descida: `largura` começos guardados por passo. */
  const descer = (largura, soAMaisAlta, prazo) => {
    let feixe = [{ falta: inicial, enfestos: [], custo: 0, tecido: 0, nota: 0 }];
    for (let passo = 0; passo < MAXIMO_DE_ENFESTOS && feixe.length; passo++) {
      const proximos = new Map();
      for (const estado of feixe) {
        for (const x of riscos) {
          if (Date.now() > prazo) { interrompido = true; return; }
          for (const { camadas, total } of pilhasPossiveis(x.r, estado.falta, sobraMaxima, maxCamadas, soAMaisAlta)) {
            const falta = estado.falta.map((linha, c) => linha.map((v, t) => v - camadas[c] * x.r[t]));
            const custo = estado.custo + preparoCm + total * (x.comprimento + 2 * perdaDePonta);
            const r = resto(falta);
            if (melhor && custo + pisoDoQueFalta(r) >= melhor.custo) continue;
            const tecido = estado.tecido + total * x.comprimento;
            const nota = notaDoComeco(tecido, custo - tecido, r);
            const enfestos = [...estado.enfestos, { risco: x, camadas }];
            if (r.pecas === 0) { melhor = { custo, enfestos }; continue; }
            const chave = falta.map((l) => l.join(",")).join(";");
            const ja = proximos.get(chave);
            if (!ja || nota < ja.nota) proximos.set(chave, { falta, enfestos, custo, tecido, nota });
          }
        }
      }
      feixe = [...proximos.values()].sort((a, b) => a.nota - b.nota).slice(0, largura);
    }
  };
  // Primeiro uma descida gulosa: dá uma resposta logo e um custo para podar.
  // O refino usa o tempo que sobrar e só troca se for melhor.
  descer(1, true, Infinity);
  const prazo = Date.now() + limiteMs;
  for (const largura of [4, FEIXE]) if (!interrompido) descer(largura, false, prazo);
  if (!melhor) return { erro: `Não consegui cobrir a ordem em até ${MAXIMO_DE_ENFESTOS} enfestos. Aumente as camadas ou o comprimento da mesa.` };

  const enfestos = melhor.enfestos.map(({ risco, camadas }) => ({
    composicao: Object.fromEntries(tamanhos.map((t, i) => [t, risco.r[i]]).filter(([, n]) => n > 0)),
    camadas: Object.fromEntries(cores.map((c, i) => [c, camadas[i]]).filter(([, n]) => n > 0)),
    comprimentoEstimado: risco.comprimento,
  }));
  return { enfestos, unidadesPorRisco: unidades, interrompido, ...conferirPlano(pedido, enfestos) };
}

/**
 * Em quantas partes iguais a lista de cada tamanho se divide: 5 frentes e 10
 * mangas são 5 partes de 1 frente e 2 mangas.
 */
export function partesDaLista(pecas) {
  const mdc = (a, b) => (b ? mdc(b, a % b) : a);
  const partes = {};
  for (const p of pecas) if (p.qtd > 0) partes[p.tamanho] = mdc(p.qtd, partes[p.tamanho] || 0);
  return partes;
}

/**
 * Quantas cópias da peça vão no risco do enfesto.
 * @param {number} qtd
 * @param {string} tamanho
 * @param {{ composicao: Record<string, number>, partes?: Record<string, number> }} enfesto
 */
export const copiasNoEnfesto = (qtd, tamanho, { composicao, partes }) => (qtd / (partes?.[tamanho] || 1)) * (composicao[tamanho] || 0);

/** O que o plano corta, contra o que a ordem pediu. `diferenca` > 0 é sobra. */
export function conferirPlano(pedido, enfestos) {
  const linhas = [];
  for (const cor of pedido.cores) {
    for (const tamanho of pedido.tamanhos) {
      const pedida = Math.floor(pedido.quantidades[cor]?.[tamanho] || 0);
      const cortada = enfestos.reduce((s, e) => s + (e.camadas[cor] || 0) * (e.composicao[tamanho] || 0), 0);
      if (pedida || cortada) linhas.push({ cor, tamanho, pedida, cortada, diferenca: cortada - pedida });
    }
  }
  return {
    linhas,
    completo: linhas.every((l) => l.diferenca >= 0),
    sobra: linhas.reduce((s, l) => s + Math.max(0, l.diferenca), 0),
    falta: linhas.reduce((s, l) => s + Math.max(0, -l.diferenca), 0),
  };
}

export const totalDeCamadas = (e) => Object.values(e.camadas).reduce((s, n) => s + n, 0);
export const unidadesDoRisco = (composicao) => Object.values(composicao).reduce((s, n) => s + n, 0);

/**
 * O tecido de um enfesto, com o comprimento do risco em cm:
 * camadas × (risco + duas pontas). O peso usa a largura TOTAL, que é o que se
 * compra, e não a útil.
 */
export function consumoDoEnfesto(comprimento, camadas, { perdaDePonta = 0, larguraTotal, gramatura = 0, precoMetro = 0 }) {
  const metros = (camadas * (comprimento + 2 * perdaDePonta)) / 100;
  return {
    metros,
    quilos: gramatura > 0 ? (metros * (larguraTotal / 100) * gramatura) / 1000 : null,
    custo: precoMetro > 0 ? metros * precoMetro : null,
  };
}
