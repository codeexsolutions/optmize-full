/**
 * ===========================================================================
 * A API DO CORTE — tecidos, ordens, planos de enfesto, riscos e apontamentos
 * ===========================================================================
 *
 * O encaixe e o plano são calculados na tela, em workers; aqui se confere e se
 * guarda. O que chega não é aceito de palavra: a quantidade cortada pelo plano,
 * as cópias do risco, a caixa de cada peça, o comprimento e o aproveitamento
 * são refeitos deste lado. A conferência de peça em cima de peça, no contorno,
 * é a da tela (`conferirRisco`, em `src/motores/corteGeometria.js`).
 */
const express = require("express");
const db = require("./db");
const { ARQUIVO_DO_BANCO } = require("./caminhos");
const { migrar } = require("./corte-migracoes");

const router = express.Router();

/*
 * Se a migração falhar (disco cheio na cópia, por exemplo), só o Corte fica
 * fora: o Encaixe não pode deixar de abrir por causa dele.
 */
let falhaDaMigracao = null;
try {
  migrar(db, ARQUIVO_DO_BANCO);
} catch (e) {
  falhaDaMigracao = e.message;
  console.error("corte: a migração do banco falhou —", e.message);
}
router.use((req, res, next) => (falhaDaMigracao
  ? res.status(503).json({ error: `O Corte não conseguiu preparar o banco de dados: ${falhaDaMigracao}` })
  : next()));

class Recusa extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}
const recusar = (mensagem, status = 400) => { throw new Recusa(status, mensagem); };
/** A rota devolve o objeto; a recusa vira a resposta com a mensagem dela. */
const rota = (fn) => (req, res) => {
  try {
    res.json(fn(req));
  } catch (e) {
    if (e instanceof Recusa) return res.status(e.status).json({ error: e.message });
    console.error("corte:", e);
    res.status(500).json({ error: "O Corte não conseguiu concluir. Tente de novo." });
  }
};

const agora = () => new Date().toISOString();
const texto = (v, teto = 200) => String(v ?? "").trim().slice(0, teto) || null;
function numero(v, nome, min, max, padrao) {
  if ((v === undefined || v === null || v === "") && padrao !== undefined) return padrao;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) recusar(`${nome}: informe um valor de ${min} a ${max}.`);
  return n;
}
const registrar = (ordemId, tipo, detalhe) =>
  db.prepare("INSERT INTO corte_eventos (ordem_id, tipo, detalhe, criado_em) VALUES (?, ?, ?, ?)").run(ordemId, tipo, detalhe || null, agora());

// ==================== TECIDOS ====================

const tecidoDoBanco = (t) => t && ({
  id: t.id, nome: t.nome, codigo: t.codigo, composicao: t.composicao,
  largura: t.largura_cm, ourela: t.ourela_cm, larguraUtil: t.largura_cm - 2 * t.ourela_cm,
  gramatura: t.gramatura, precoMetro: t.preco_metro,
  encolheComprimento: t.encolhe_comprimento, encolheLargura: t.encolhe_largura,
  giro: t.giro, ativo: !!t.ativo,
});

function lerTecido(b) {
  const nome = texto(b?.nome);
  if (!nome) recusar("O tecido precisa de um nome.");
  const t = {
    nome, codigo: texto(b.codigo, 60), composicao: texto(b.composicao),
    largura_cm: numero(b.largura, "Largura (cm)", 20, 400),
    ourela_cm: numero(b.ourela, "Ourela (cm)", 0, 20, 0),
    gramatura: numero(b.gramatura, "Gramatura (g/m²)", 0, 2000, 0),
    preco_metro: numero(b.precoMetro, "Preço por metro", 0, 100000, 0),
    encolhe_comprimento: numero(b.encolheComprimento, "Encolhimento no comprimento (%)", 0, 30, 0),
    encolhe_largura: numero(b.encolheLargura, "Encolhimento na largura (%)", 0, 30, 0),
    giro: b.giro === "fixa" ? "fixa" : "180",
  };
  return t;
}

const acharTecido = (id) => db.prepare("SELECT * FROM corte_tecidos WHERE id = ?").get(id) || recusar("Tecido não encontrado.", 404);

router.get("/tecidos", rota(() => db.prepare("SELECT * FROM corte_tecidos WHERE ativo = 1 ORDER BY nome").all().map(tecidoDoBanco)));

router.post("/tecidos", rota((req) => {
  const t = lerTecido(req.body);
  const colunas = Object.keys(t);
  const { lastInsertRowid } = db.prepare(`INSERT INTO corte_tecidos (${colunas.join(", ")}, criado_em)
    VALUES (${colunas.map((c) => `@${c}`).join(", ")}, @criado_em)`).run({ ...t, criado_em: agora() });
  return tecidoDoBanco(acharTecido(lastInsertRowid));
}));

router.put("/tecidos/:id", rota((req) => {
  acharTecido(req.params.id);
  const t = lerTecido(req.body);
  db.prepare(`UPDATE corte_tecidos SET ${Object.keys(t).map((c) => `${c} = @${c}`).join(", ")}, atualizado_em = @em WHERE id = @id`)
    .run({ ...t, em: agora(), id: req.params.id });
  return tecidoDoBanco(acharTecido(req.params.id));
}));

/** Tecido usado em ordem sai da lista, mas continua existindo para ela. */
router.delete("/tecidos/:id", rota((req) => {
  acharTecido(req.params.id);
  const usado = db.prepare("SELECT 1 FROM corte_ordens WHERE tecido_id = ? LIMIT 1").get(req.params.id);
  db.prepare(usado ? "UPDATE corte_tecidos SET ativo = 0 WHERE id = ?" : "DELETE FROM corte_tecidos WHERE id = ?").run(req.params.id);
  return { ok: true };
}));

// ==================== ORDENS ====================

const PADRAO = { maxCamadas: 50, comprimentoDaMesa: 600, maxUnidades: 6, perdaDePonta: 2, folga: 0.2, sobraMaxima: 0, prioridade: "equilibrio" };
function lerParametros(b = {}) {
  return {
    maxCamadas: Math.floor(numero(b.maxCamadas, "Camadas por enfesto", 1, 1000, PADRAO.maxCamadas)),
    comprimentoDaMesa: numero(b.comprimentoDaMesa, "Comprimento da mesa (cm)", 50, 10000, PADRAO.comprimentoDaMesa),
    maxUnidades: Math.floor(numero(b.maxUnidades, "Unidades por risco", 1, 30, PADRAO.maxUnidades)),
    perdaDePonta: numero(b.perdaDePonta, "Perda em cada ponta (cm)", 0, 50, PADRAO.perdaDePonta),
    folga: numero(b.folga, "Folga entre peças (cm)", 0, 5, PADRAO.folga),
    sobraMaxima: Math.floor(numero(b.sobraMaxima, "Sobra por cor e tamanho", 0, 100, PADRAO.sobraMaxima)),
    prioridade: ["tecido", "equilibrio", "enfestos"].includes(b.prioridade) ? b.prioridade : PADRAO.prioridade,
  };
}

function lerGrade(bruta) {
  const linhas = [];
  const vistas = new Set();
  const cores = [];
  for (const l of Array.isArray(bruta) ? bruta : []) {
    const cor = texto(l?.cor, 60), tamanho = texto(l?.tamanho, 20);
    const quantidade = Number(l?.quantidade);
    if (!cor || !tamanho) recusar("Toda linha da grade precisa de cor e tamanho.");
    if (!Number.isInteger(quantidade) || quantidade < 0 || quantidade > 100000) recusar(`Quantidade inválida em ${cor} ${tamanho}.`);
    const chave = `${cor}\u0000${tamanho}`;
    if (vistas.has(chave)) recusar(`${cor} ${tamanho} aparece duas vezes na grade.`);
    vistas.add(chave);
    if (!cores.includes(cor)) cores.push(cor);
    if (quantidade > 0) linhas.push({ cor, tamanho, quantidade, ordem_cor: cores.indexOf(cor) });
  }
  if (linhas.length === 0) recusar("A ordem precisa de pelo menos uma quantidade.");
  return linhas;
}

const acharOrdem = (id) => db.prepare("SELECT * FROM corte_ordens WHERE id = ?").get(id) || recusar("Ordem não encontrada.", 404);
const gradeDaOrdem = (id) => db.prepare("SELECT cor, tamanho, quantidade FROM corte_ordem_grade WHERE ordem_id = ? ORDER BY ordem_cor, rowid").all(id);
const temApontamento = (ordemId) => !!db.prepare(`SELECT 1 FROM corte_apontamentos a JOIN corte_enfestos e ON e.id = a.enfesto_id
  JOIN corte_planos p ON p.id = e.plano_id WHERE p.ordem_id = ? LIMIT 1`).get(ordemId);

function riscoDoBanco(r, completo) {
  if (!r) return null;
  const saida = {
    id: r.id, versao: r.versao, origem: r.origem, larguraUtil: r.largura_util, folga: r.folga, giro: r.giro,
    comprimento: r.comprimento, aproveitamento: r.aproveitamento, tempoMs: r.tempo_ms, criadoEm: r.criado_em,
  };
  return completo ? { ...saida, pecas: JSON.parse(r.pecas), posicoes: JSON.parse(r.posicoes) } : saida;
}

function planoAtivo(ordemId) {
  const p = db.prepare("SELECT * FROM corte_planos WHERE ordem_id = ? AND ativo = 1 ORDER BY numero DESC LIMIT 1").get(ordemId);
  if (!p) return null;
  const enfestos = db.prepare("SELECT * FROM corte_enfestos WHERE plano_id = ? ORDER BY numero").all(p.id).map((e) => {
    const riscos = db.prepare("SELECT * FROM corte_riscos WHERE enfesto_id = ? ORDER BY versao DESC").all(e.id);
    const a = db.prepare("SELECT * FROM corte_apontamentos WHERE enfesto_id = ?").get(e.id);
    // Cortado, vale o risco que foi para a mesa, e não o mais novo.
    const vale = a ? riscos.find((r) => r.id === a.risco_id) : riscos[0];
    return {
      id: e.id, numero: e.numero, composicao: JSON.parse(e.composicao), camadas: JSON.parse(e.camadas),
      comprimentoEstimado: e.comprimento_estimado,
      risco: riscoDoBanco(vale, true),
      versoes: riscos.map((r) => riscoDoBanco(r, false)),
      apontamento: a ? { riscoId: a.risco_id, camadas: JSON.parse(a.camadas), metros: a.metros, responsavel: a.responsavel, observacoes: a.observacoes, criadoEm: a.criado_em } : null,
    };
  });
  return { id: p.id, numero: p.numero, parametros: JSON.parse(p.parametros), tecido: JSON.parse(p.tecido), criadoEm: p.criado_em, enfestos };
}

function ordemCompleta(id) {
  const o = acharOrdem(id);
  return {
    id: o.id, numero: o.numero, referencia: o.referencia, cliente: o.cliente, situacao: o.situacao, prazo: o.prazo,
    observacoes: o.observacoes, parametros: JSON.parse(o.parametros), criadoEm: o.criado_em,
    molde: db.prepare("SELECT id, nome FROM moldes WHERE id = ?").get(o.molde_id),
    tecido: tecidoDoBanco(acharTecido(o.tecido_id)),
    grade: gradeDaOrdem(o.id),
    plano: planoAtivo(o.id),
    planosAnteriores: db.prepare("SELECT COUNT(*) AS n FROM corte_planos WHERE ordem_id = ? AND ativo = 0").get(o.id).n,
    eventos: db.prepare("SELECT tipo, detalhe, criado_em AS criadoEm FROM corte_eventos WHERE ordem_id = ? ORDER BY id DESC LIMIT 50").all(o.id),
  };
}

router.get("/ordens", rota(() => db.prepare(`
  SELECT o.id, o.numero, o.referencia, o.cliente, o.situacao, o.prazo, o.criado_em AS criadoEm, m.nome AS molde, t.nome AS tecido,
    (SELECT COALESCE(SUM(quantidade), 0) FROM corte_ordem_grade g WHERE g.ordem_id = o.id) AS unidades,
    (SELECT COUNT(*) FROM corte_enfestos e JOIN corte_planos p ON p.id = e.plano_id WHERE p.ordem_id = o.id AND p.ativo = 1) AS enfestos,
    (SELECT COUNT(DISTINCT r.enfesto_id) FROM corte_riscos r JOIN corte_enfestos e ON e.id = r.enfesto_id JOIN corte_planos p ON p.id = e.plano_id WHERE p.ordem_id = o.id AND p.ativo = 1) AS riscos,
    (SELECT COUNT(*) FROM corte_apontamentos a JOIN corte_enfestos e ON e.id = a.enfesto_id JOIN corte_planos p ON p.id = e.plano_id WHERE p.ordem_id = o.id AND p.ativo = 1) AS cortados
  FROM corte_ordens o JOIN moldes m ON m.id = o.molde_id JOIN corte_tecidos t ON t.id = o.tecido_id
  ORDER BY o.id DESC`).all()));

router.get("/ordens/:id", rota((req) => ordemCompleta(req.params.id)));

function lerOrdem(b) {
  const molde = db.prepare("SELECT id FROM moldes WHERE id = ?").get(b?.moldeId) || recusar("Escolha a modelagem da ordem.");
  const tecido = acharTecido(b.tecidoId);
  const grade = lerGrade(b.grade);
  const tem = new Set(db.prepare("SELECT DISTINCT tamanho FROM molde_pecas WHERE molde_id = ?").all(molde.id).map((l) => l.tamanho));
  const faltam = [...new Set(grade.map((l) => l.tamanho))].filter((t) => !tem.has(t));
  if (faltam.length) recusar(`A modelagem não tem o tamanho ${faltam.join(", ")}.`);
  if (b.prazo && !/^\d{4}-\d{2}-\d{2}$/.test(b.prazo)) recusar("O prazo precisa ser uma data.");
  return {
    grade,
    campos: {
      numero: texto(b.numero, 40) || recusar("A ordem precisa de um número."), referencia: texto(b.referencia, 80), cliente: texto(b.cliente),
      molde_id: molde.id, tecido_id: tecido.id, prazo: b.prazo || null, observacoes: texto(b.observacoes, 2000),
      parametros: JSON.stringify(lerParametros(b.parametros)),
    },
  };
}
function gravarGrade(ordemId, grade) {
  db.prepare("DELETE FROM corte_ordem_grade WHERE ordem_id = ?").run(ordemId);
  const inserir = db.prepare("INSERT INTO corte_ordem_grade (ordem_id, cor, tamanho, quantidade, ordem_cor) VALUES (@ordem_id, @cor, @tamanho, @quantidade, @ordem_cor)");
  grade.forEach((l) => inserir.run({ ...l, ordem_id: ordemId }));
}
const numeroLivre = (n, id = 0) => {
  if (db.prepare("SELECT 1 FROM corte_ordens WHERE numero = ? AND id <> ?").get(n, id)) recusar(`Já existe uma ordem com o número ${n}.`, 409);
};

router.post("/ordens", rota((req) => {
  const { grade, campos } = lerOrdem(req.body);
  numeroLivre(campos.numero);
  const id = db.transaction(() => {
    const c = Object.keys(campos);
    const novo = db.prepare(`INSERT INTO corte_ordens (${c.join(", ")}, criado_em) VALUES (${c.map((x) => `@${x}`).join(", ")}, @em)`)
      .run({ ...campos, em: agora() }).lastInsertRowid;
    gravarGrade(novo, grade);
    registrar(novo, "criada");
    return novo;
  })();
  return ordemCompleta(id);
}));

/** Mudar o que o plano usa o deixa para trás: ele sai de ativo, sem se perder. */
router.put("/ordens/:id", rota((req) => {
  const antes = acharOrdem(req.params.id);
  const { grade, campos } = lerOrdem(req.body);
  numeroLivre(campos.numero, antes.id);
  const chave = (g) => g.map((l) => `${l.cor}|${l.tamanho}|${l.quantidade}`).sort().join(";");
  const mudouOCorte = chave(grade) !== chave(gradeDaOrdem(antes.id)) || campos.molde_id !== antes.molde_id
    || campos.tecido_id !== antes.tecido_id || campos.parametros !== antes.parametros;
  if (mudouOCorte && temApontamento(antes.id)) recusar("Esta ordem já tem enfesto cortado: a grade, o molde e o tecido não mudam mais.", 409);
  db.transaction(() => {
    db.prepare(`UPDATE corte_ordens SET ${Object.keys(campos).map((c) => `${c} = @${c}`).join(", ")}, atualizado_em = @em WHERE id = @id`)
      .run({ ...campos, em: agora(), id: antes.id });
    gravarGrade(antes.id, grade);
    const saiu = mudouOCorte ? db.prepare("UPDATE corte_planos SET ativo = 0 WHERE ordem_id = ? AND ativo = 1").run(antes.id).changes : 0;
    registrar(antes.id, "alterada", saiu ? "o plano de enfesto precisa ser refeito" : null);
  })();
  return ordemCompleta(antes.id);
}));

router.delete("/ordens/:id", rota((req) => {
  const o = acharOrdem(req.params.id);
  if (temApontamento(o.id)) recusar("Esta ordem já tem enfesto cortado e fica guardada.", 409);
  db.prepare("DELETE FROM corte_ordens WHERE id = ?").run(o.id);
  return { ok: true };
}));

// ==================== PLANO DE ENFESTO ====================

/** `{ nome: inteiro > 0 }`, sem mais nada. */
function lerContagem(bruta, oque) {
  const saida = {};
  for (const [k, v] of Object.entries(bruta && typeof bruta === "object" ? bruta : {})) {
    if (!Number.isInteger(v) || v < 0) recusar(`${oque}: quantidade inválida em ${k}.`);
    if (v > 0) saida[k] = v;
  }
  if (Object.keys(saida).length === 0) recusar(`${oque}: está vazio.`);
  return saida;
}
const somar = (o) => Object.values(o).reduce((a, b) => a + b, 0);

router.post("/ordens/:id/planos", rota((req) => {
  const o = acharOrdem(req.params.id);
  if (temApontamento(o.id)) recusar("Esta ordem já tem enfesto cortado: o plano não muda mais.", 409);
  const parametros = JSON.parse(o.parametros);
  const enfestos = (Array.isArray(req.body?.enfestos) ? req.body.enfestos : []).map((e, i) => ({
    composicao: lerContagem(e.composicao, `Risco ${i + 1}`), camadas: lerContagem(e.camadas, `Camadas do enfesto ${i + 1}`),
    comprimento: numero(e.comprimentoEstimado, "Comprimento estimado", 0, 100000),
  }));
  if (enfestos.length === 0) recusar("O plano não tem nenhum enfesto.");
  const pedido = new Map(gradeDaOrdem(o.id).map((l) => [`${l.cor}\u0000${l.tamanho}`, l.quantidade]));
  const cortado = new Map();
  enfestos.forEach((e, i) => {
    if (somar(e.camadas) > parametros.maxCamadas) recusar(`O enfesto ${i + 1} passa de ${parametros.maxCamadas} camadas.`);
    for (const [cor, n] of Object.entries(e.camadas)) for (const [t, v] of Object.entries(e.composicao)) {
      const k = `${cor}\u0000${t}`;
      cortado.set(k, (cortado.get(k) || 0) + n * v);
    }
  });
  for (const k of new Set([...pedido.keys(), ...cortado.keys()])) {
    const dif = (cortado.get(k) || 0) - (pedido.get(k) || 0);
    const nome = k.replace("\u0000", " ");
    if (dif < 0) recusar(`O plano corta ${-dif} a menos de ${nome}.`);
    if (dif > parametros.sobraMaxima) recusar(`O plano corta ${dif} a mais de ${nome}, e a ordem aceita ${parametros.sobraMaxima}.`);
  }
  db.transaction(() => {
    const n = (db.prepare("SELECT MAX(numero) AS n FROM corte_planos WHERE ordem_id = ?").get(o.id).n || 0) + 1;
    db.prepare("UPDATE corte_planos SET ativo = 0 WHERE ordem_id = ?").run(o.id);
    const plano = db.prepare("INSERT INTO corte_planos (ordem_id, numero, parametros, tecido, criado_em) VALUES (?, ?, ?, ?, ?)")
      .run(o.id, n, o.parametros, JSON.stringify(tecidoDoBanco(acharTecido(o.tecido_id))), agora()).lastInsertRowid;
    const inserir = db.prepare("INSERT INTO corte_enfestos (plano_id, numero, composicao, camadas, comprimento_estimado) VALUES (?, ?, ?, ?, ?)");
    enfestos.forEach((e, i) => inserir.run(plano, i + 1, JSON.stringify(e.composicao), JSON.stringify(e.camadas), e.comprimento));
    registrar(o.id, "plano", `plano ${n}: ${enfestos.length} enfesto(s)`);
  })();
  return ordemCompleta(o.id);
}));

// ==================== RISCOS ====================

function acharEnfesto(id) {
  return db.prepare(`SELECT e.*, p.ordem_id, p.ativo, p.parametros, p.tecido FROM corte_enfestos e JOIN corte_planos p ON p.id = e.plano_id WHERE e.id = ?`)
    .get(id) || recusar("Enfesto não encontrado.", 404);
}
const ponto = (p) => {
  const x = Number(p?.x), y = Number(p?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) recusar("O risco tem um ponto inválido.");
  return { x, y };
};
const lista = (v) => (Array.isArray(v) ? v : []);

/** As peças e as posições limpas, com a medida refeita. */
function lerRisco(b, enfesto) {
  const { folga, comprimentoDaMesa, perdaDePonta } = JSON.parse(enfesto.parametros);
  const tecido = JSON.parse(enfesto.tecido);
  const composicao = JSON.parse(enfesto.composicao);
  const pecas = lista(b?.pecas).map((p) => {
    const contorno = lista(p.contorno).map(ponto);
    if (contorno.length < 3) recusar("O risco tem uma peça sem contorno.");
    const largura = Math.max(...contorno.map((q) => q.x)), altura = Math.max(...contorno.map((q) => q.y));
    if (Math.min(...contorno.map((q) => q.x)) < -1e-3 || Math.min(...contorno.map((q) => q.y)) < -1e-3) recusar("O risco tem uma peça fora do canto dela.");
    if (!(composicao[p.tamanho] > 0)) recusar(`O tamanho ${p.tamanho} não é deste enfesto.`);
    if (!Number.isInteger(p.copias) || p.copias < 1 || p.copias !== p.quantidade * composicao[p.tamanho]) recusar(`Quantidade errada de ${p.nome} ${p.tamanho}.`);
    return {
      nome: texto(p.nome) || "peça", papel: texto(p.papel), tamanho: p.tamanho, quantidade: p.quantidade, copias: p.copias, largura, altura,
      contorno, furos: lista(p.furos).map((f) => lista(f).map(ponto)), piques: lista(p.piques).map((s) => lista(s).map(ponto)), fio: lista(p.fio).map(ponto),
    };
  });
  const conta = pecas.map(() => 0);
  let comprimento = 0, area = 0;
  const posicoes = lista(b?.posicoes).map((p) => {
    const peca = pecas[p.peca];
    if (!peca) recusar("O risco tem uma posição de peça desconhecida.");
    const { x, y } = ponto(p);
    if (p.rot !== 0 && !(p.rot === 180 && tecido.giro === "180")) recusar(`${peca.nome} ${peca.tamanho} está num giro que o tecido não aceita.`);
    if (x < -0.002 || y < -0.002 || x + peca.largura > tecido.larguraUtil + 0.002) recusar(`${peca.nome} ${peca.tamanho} está fora da largura útil.`);
    conta[p.peca]++;
    comprimento = Math.max(comprimento, y + peca.altura);
    area += Math.abs(peca.contorno.reduce((s, q, i) => { const r = peca.contorno[(i + 1) % peca.contorno.length]; return s + q.x * r.y - r.x * q.y; }, 0) / 2);
    return { peca: p.peca, x, y, rot: p.rot };
  });
  pecas.forEach((p, i) => { if (conta[i] !== p.copias) recusar(`O risco tem ${conta[i]} de ${p.nome} ${p.tamanho}, e deveria ter ${p.copias}.`); });
  if (posicoes.length === 0) recusar("O risco está vazio.");
  if (Object.keys(composicao).some((t) => !pecas.some((p) => p.tamanho === t))) recusar("Falta um tamanho no risco.");
  if (comprimento + 2 * perdaDePonta > comprimentoDaMesa + 0.01) {
    recusar(`O risco deu ${(comprimento / 100).toFixed(2).replace(".", ",")} m e, com as pontas, não cabe na mesa. Diminua as unidades por risco e refaça o plano.`);
  }
  return { pecas, posicoes, comprimento, aproveitamento: area / (comprimento * tecido.larguraUtil), folga, giro: tecido.giro, larguraUtil: tecido.larguraUtil };
}

router.post("/enfestos/:id/riscos", rota((req) => {
  const e = acharEnfesto(req.params.id);
  if (!e.ativo) recusar("Este plano foi substituído. Abra a ordem de novo.", 409);
  if (db.prepare("SELECT 1 FROM corte_apontamentos WHERE enfesto_id = ?").get(e.id)) recusar("Este enfesto já foi cortado.", 409);
  const r = lerRisco(req.body, e);
  const manual = req.body.origem === "manual";
  db.transaction(() => {
    const versao = (db.prepare("SELECT MAX(versao) AS v FROM corte_riscos WHERE enfesto_id = ?").get(e.id).v || 0) + 1;
    db.prepare(`INSERT INTO corte_riscos (enfesto_id, versao, origem, largura_util, folga, giro, comprimento, aproveitamento, pecas, posicoes, tempo_ms, criado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(e.id, versao, manual ? "manual" : "encaixe", r.larguraUtil, r.folga, r.giro, r.comprimento, r.aproveitamento,
        JSON.stringify(r.pecas), JSON.stringify(r.posicoes), Math.round(Number(req.body.tempoMs)) || null, agora());
    registrar(e.ordem_id, "risco", `enfesto ${e.numero}, versão ${versao}${manual ? " (à mão)" : ""}: ${(r.comprimento / 100).toFixed(2).replace(".", ",")} m`);
  })();
  return ordemCompleta(e.ordem_id);
}));

// ==================== O QUE FOI CORTADO ====================

router.post("/enfestos/:id/apontamento", rota((req) => {
  const e = acharEnfesto(req.params.id);
  if (!e.ativo) recusar("Este plano foi substituído. Abra a ordem de novo.", 409);
  if (db.prepare("SELECT 1 FROM corte_apontamentos WHERE enfesto_id = ?").get(e.id)) recusar("Este enfesto já foi apontado.", 409);
  const risco = db.prepare("SELECT id FROM corte_riscos WHERE enfesto_id = ? ORDER BY versao DESC LIMIT 1").get(e.id) || recusar("Faça o risco antes de apontar o corte.");
  const planejadas = JSON.parse(e.camadas);
  const camadas = lerContagem(req.body?.camadas, "Camadas cortadas");
  if (Object.keys(camadas).some((c) => !(c in planejadas))) recusar("Há uma cor que não é deste enfesto.");
  const metros = numero(req.body.metros, "Metros gastos", 0.01, 100000);
  db.transaction(() => {
    db.prepare("INSERT INTO corte_apontamentos (enfesto_id, risco_id, camadas, metros, responsavel, observacoes, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(e.id, risco.id, JSON.stringify(camadas), metros, texto(req.body.responsavel), texto(req.body.observacoes, 2000), agora());
    registrar(e.ordem_id, "corte", `enfesto ${e.numero}: ${somar(camadas)} camada(s), ${metros.toFixed(2).replace(".", ",")} m`);
    const faltam = db.prepare(`SELECT COUNT(*) AS n FROM corte_enfestos x LEFT JOIN corte_apontamentos a ON a.enfesto_id = x.id WHERE x.plano_id = ? AND a.id IS NULL`).get(e.plano_id).n;
    db.prepare("UPDATE corte_ordens SET situacao = ? WHERE id = ?").run(faltam === 0 ? "cortada" : "em-corte", e.ordem_id);
  })();
  return ordemCompleta(e.ordem_id);
}));

// ==================== O RELATÓRIO ====================

router.get("/ordens/:id/relatorio.pdf", (req, res) => {
  try {
    const ordem = ordemCompleta(req.params.id);
    if (!ordem.plano) recusar("Faça o plano de enfesto antes do relatório.");
    res.type("application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="corte-${ordem.numero.replace(/[^\w.-]+/g, "_")}.pdf"`);
    require("./corte-relatorio-pdf").escrever(ordem, res);
  } catch (e) {
    if (e instanceof Recusa) return res.status(e.status).json({ error: e.message });
    console.error("corte:", e);
    if (!res.headersSent) res.status(500).json({ error: "Não consegui montar o relatório." });
    else res.destroy();
  }
});

module.exports = router;
