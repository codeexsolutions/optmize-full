/**
 * ===========================================================================
 * O QUE CADA ENCAIXE ENSINA — as modelagens e o tempo de procura
 * ===========================================================================
 *
 * Duas coisas que o histórico não guardava:
 *
 *   AS MODELAGENS   cada arquivo do trabalho vira UMA linha em
 *                   `encaixe_modelagens`, por mais cópias que tenha: nome,
 *                   tamanho, medidas e contorno. "MANGA P" de novo, com outra
 *                   estampa, é a mesma modelagem — quem decide é a medida e o
 *                   contorno, não o nome. "MANGA M" e "MANGA RAGLAN P" são
 *                   outras. `encaixe_historico_modelagens` diz quais entraram
 *                   em cada encaixe, e quantas cópias.
 *
 *   O TEMPO         a curva da busca (em que instante cada melhora apareceu),
 *                   de onde sai quanto tempo aquele trabalho precisava.
 *
 * FICA TUDO NESTA MÁQUINA. O nome do arquivo costuma trazer nome de cliente, e
 * a memória coletiva (`encaixe-coletivo.js`) promete só números: nada daqui
 * entra no que ela manda.
 */

const db = require("./db");

db.exec(`
  CREATE TABLE IF NOT EXISTS encaixe_modelagens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    tamanho TEXT,
    largura REAL NOT NULL,
    altura REAL NOT NULL,
    ocupacao REAL,
    contorno TEXT NOT NULL,
    encaixes INTEGER NOT NULL DEFAULT 0,
    criado_em TEXT NOT NULL,
    visto_em TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_encaixe_modelagens_medida ON encaixe_modelagens(largura, altura);

  CREATE TABLE IF NOT EXISTS encaixe_historico_modelagens (
    historico_id INTEGER NOT NULL REFERENCES encaixe_historico(id) ON DELETE CASCADE,
    modelagem_id INTEGER NOT NULL REFERENCES encaixe_modelagens(id) ON DELETE CASCADE,
    copias INTEGER NOT NULL,
    PRIMARY KEY (historico_id, modelagem_id)
  );

  CREATE TABLE IF NOT EXISTS encaixe_tempos (
    historico_id INTEGER PRIMARY KEY REFERENCES encaixe_historico(id) ON DELETE CASCADE,
    pecas INTEGER NOT NULL,
    formatos INTEGER NOT NULL,
    largura_tecido REAL NOT NULL,
    pedido_ms INTEGER NOT NULL,
    decorrido_ms INTEGER NOT NULL,
    bom_ms INTEGER NOT NULL,
    ainda_rendia INTEGER NOT NULL,
    interrompido INTEGER NOT NULL,
    com_partida INTEGER NOT NULL,
    nucleos INTEGER,
    curva TEXT NOT NULL
  );
`);

// ==================== AS MODELAGENS ====================

/** Colunas em que o contorno é amostrado (ver `contornoDaPeca`, na tela). */
const COLUNAS_DO_CONTORNO = 24;
/** Até quanto a medida pode diferir e ainda ser a mesma peça, em cm. */
const FOLGA_DA_MEDIDA_CM = 0.3;
/** Diferença média do contorno, em fração da altura. */
const FOLGA_DO_CONTORNO = 0.02;

const TAMANHO = "(?:PP|P|M|G{1,4}|\\d{0,2}X{1,3}[GL]|\\d{1,2}G|G\\d{1,2}|EG|EGG|EXG|XS|S|L|\\d{2})";
const COM_TAM = new RegExp(`\\bTAM(?:ANHO)?[\\s._:-]*(${TAMANHO})(?![A-Z0-9])`, "i");
const NO_FIM = new RegExp(`(?:^|[\\s._-])(${TAMANHO})[\\s._=-]*$`, "i");

/** O nome sem extensão e sem a quantidade ("5x"), e o tamanho lido dele. */
function lerNome(bruto) {
  const nome = String(bruto || "")
    .replace(/\.(png|jpe?g|tiff?|pdf|svg|plt|webp|bmp)$/i, "")
    // A medida ("30x40") fica: o X da quantidade não tem número dos dois lados.
    .replace(/(^|[\s._-])\d{1,4}\s*x+(?=$|[\s._=-])/gi, "$1")
    .replace(/[\s=]+/g, " ").trim().slice(0, 200) || "sem nome";
  const achado = nome.match(COM_TAM) || nome.match(NO_FIM);
  return { nome, tamanho: achado ? achado[1].toUpperCase() : null };
}

function contornoValido(c) {
  return Array.isArray(c) && c.length === COLUNAS_DO_CONTORNO * 2
    && c.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
}

const distancia = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;

/** Acha a modelagem igual, ou cria. Devolve o id, ou `null` se o dado não serve. */
function guardarModelagem(peca, quando) {
  const largura = Number(peca && peca.largura), altura = Number(peca && peca.altura);
  if (!(largura > 0) || !(altura > 0) || !contornoValido(peca.contorno)) return null;

  const f = FOLGA_DA_MEDIDA_CM;
  let igual = null, menor = FOLGA_DO_CONTORNO;
  db.prepare(`SELECT id, contorno FROM encaixe_modelagens
               WHERE largura BETWEEN ? AND ? AND altura BETWEEN ? AND ?`)
    .all(largura - f, largura + f, altura - f, altura + f)
    .forEach((linha) => {
      const d = distancia(JSON.parse(linha.contorno), peca.contorno);
      if (d <= menor) { menor = d; igual = linha.id; }
    });
  if (igual != null) return igual;

  const { nome, tamanho } = lerNome(peca.nome);
  return Number(db.prepare(`
    INSERT INTO encaixe_modelagens (nome, tamanho, largura, altura, ocupacao, contorno, criado_em, visto_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(nome, tamanho, largura, altura, Number(peca.ocupacao) || null,
    JSON.stringify(peca.contorno), quando, quando).lastInsertRowid);
}

function guardarModelagens(historicoId, pecas, quando) {
  const copias = new Map();
  for (const peca of pecas.slice(0, 2000)) {
    const qtd = Math.round(Number(peca && peca.qtd));
    if (!(qtd > 0)) continue;
    const id = guardarModelagem(peca, quando);
    if (id != null) copias.set(id, (copias.get(id) || 0) + qtd);
  }
  const ligar = db.prepare(
    "INSERT INTO encaixe_historico_modelagens (historico_id, modelagem_id, copias) VALUES (?, ?, ?)");
  const ver = db.prepare("UPDATE encaixe_modelagens SET encaixes = encaixes + 1, visto_em = ? WHERE id = ?");
  copias.forEach((qtd, id) => { ligar.run(historicoId, id, qtd); ver.run(quando, id); });
}

// ==================== O TEMPO ====================

/** "Bom" é estar a no máximo isto do resultado final: 0,5% do tecido. */
const PERTO_DO_FINAL = 1.005;
/** Chegou ao bom só no fim do tempo: a busca ainda rendia quando acabou. */
const FIM_DO_TEMPO = 0.9;

/** O instante em que a busca chegou a 0,5% do que entregou. */
function instanteBom(curva, decorridoMs) {
  const final = curva[curva.length - 1][1];
  const ponto = curva.find(([, consumo]) => consumo <= final * PERTO_DO_FINAL);
  return Math.min(decorridoMs, ponto[0]);
}

function guardarTempo(historicoId, t, { pecas, larguraTecido }) {
  const curva = (Array.isArray(t.curva) ? t.curva : []).slice(0, 500)
    .filter((p) => Array.isArray(p) && p[0] >= 0 && p[1] > 0)
    .map(([ms, consumo]) => [Math.round(ms), Math.round(consumo * 100) / 100]);
  const pedido = Math.round(Number(t.pedidoMs)), decorrido = Math.round(Number(t.decorridoMs));
  const formatos = Math.round(Number(t.formatos));
  if (curva.length === 0 || !(pedido > 0) || !(decorrido > 0) || !(formatos > 0)
    || !(pecas > 0) || !(larguraTecido > 0)) return;
  const bom = instanteBom(curva, decorrido);
  db.prepare(`
    INSERT INTO encaixe_tempos (historico_id, pecas, formatos, largura_tecido, pedido_ms, decorrido_ms,
      bom_ms, ainda_rendia, interrompido, com_partida, nucleos, curva)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(historicoId, pecas, formatos, larguraTecido, pedido, decorrido, bom,
    bom >= decorrido * FIM_DO_TEMPO ? 1 : 0, t.interrompido ? 1 : 0, t.comPartida ? 1 : 0,
    Number(t.nucleos) || null, JSON.stringify(curva));
}

const TEMPO_PADRAO_S = 300;
const MINIMO_DE_EXEMPLOS = 3;
const MAXIMO_DE_EXEMPLOS = 20;
/** Trabalho mais diferente que isto não serve de exemplo (1 = o dobro das peças). */
const DISTANCIA_MAXIMA = 1.5;

/**
 * Quanto tempo procurar neste trabalho, pelos parecidos já feitos aqui.
 *
 * TEMPO CURTO NÃO ENSINA QUE MENOS BASTA. Numa busca de 1 min, o melhor sempre
 * aparece antes de 1 min; se ela contasse, cada recomendação encurtaria a
 * seguinte até o piso. Então só busca com o tempo padrão ou mais serve para
 * BAIXAR; a curta só entra quando acabou ainda rendendo, que é prova de que
 * faltou tempo. Busca parada na mão ou que partiu de um encaixe guardado não
 * mede nada e fica de fora.
 *
 * Fica com o percentil 80, e não a média: sobrar um minuto custa menos que
 * perder tecido.
 */
function recomendarTempo({ pecas, formatos, larguraTecido }) {
  const perto = db.prepare(`
    SELECT pecas, formatos, largura_tecido, pedido_ms, bom_ms, ainda_rendia FROM encaixe_tempos
     WHERE interrompido = 0 AND com_partida = 0 AND (pedido_ms >= ? OR ainda_rendia = 1)
     ORDER BY historico_id DESC LIMIT 2000
  `).all(TEMPO_PADRAO_S * 1000).map((l) => ({
    d: Math.abs(Math.log2(l.pecas / pecas)) + 0.7 * Math.abs(Math.log2(l.formatos / formatos))
      + Math.abs(Math.log2(l.largura_tecido / larguraTecido)),
    precisou: l.ainda_rendia ? l.pedido_ms * 1.25 : l.bom_ms * 1.15,
  })).filter((l) => l.d <= DISTANCIA_MAXIMA)
    .sort((a, b) => a.d - b.d).slice(0, MAXIMO_DE_EXEMPLOS);

  if (perto.length < MINIMO_DE_EXEMPLOS) {
    return { segundos: TEMPO_PADRAO_S, exemplos: perto.length, faltam: MINIMO_DE_EXEMPLOS - perto.length };
  }
  const tempos = perto.map((l) => l.precisou).sort((a, b) => a - b);
  const ms = tempos[Math.ceil(tempos.length * 0.8) - 1];
  // De meio em meio minuto, que é o passo do campo; o teto é o dele também.
  const segundos = Math.min(900, Math.max(30, Math.ceil(ms / 30000) * 30));
  return { segundos, exemplos: perto.length, faltam: 0 };
}

// ==================== AS PORTAS ====================

/** Guarda o que um encaixe ensinou. Chamado depois de ele entrar no histórico. */
const aprender = db.transaction((historicoId, { modelagens, tempo, pecas, larguraTecido }) => {
  if (Array.isArray(modelagens)) guardarModelagens(historicoId, modelagens, new Date().toISOString());
  if (tempo && typeof tempo === "object") {
    guardarTempo(historicoId, tempo, { pecas: Number(pecas), larguraTecido: Number(larguraTecido) });
  }
});

function esquecer() {
  db.prepare("DELETE FROM encaixe_historico_modelagens").run();
  db.prepare("DELETE FROM encaixe_tempos").run();
  db.prepare("DELETE FROM encaixe_modelagens").run();
}

module.exports = { aprender, esquecer, recomendarTempo, lerNome, COLUNAS_DO_CONTORNO };
