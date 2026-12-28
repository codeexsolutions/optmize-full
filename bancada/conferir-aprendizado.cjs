/*
 * BANCADA — as modelagens e o tempo recomendado (servidor/encaixe-aprendizado.js)
 *
 *     npm run bancada:aprendizado
 *
 * Roda num banco descartável, pela rota de verdade.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { execFileSync } = require("node:child_process");

if (!process.argv[2]) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "optmize-aprendizado-"));
  try {
    execFileSync(process.execPath, [__filename, "rodar"], { stdio: "inherit",
      env: { ...process.env, OPTIMIZE_DADOS: pasta, OPTIMIZE_COLETIVO_AUTORIZADO: "0" } });
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
} else rodar().catch((e) => { console.error(e); process.exit(1); });

async function rodar() {
  const express = require("express");
  const db = require("../servidor/db");
  const { lerNome } = require("../servidor/encaixe-aprendizado");
  const app = express();
  app.use(express.json(), require("../servidor/encaixe-memoria"));
  const s = app.listen(0, "127.0.0.1");
  await new Promise((ok) => s.once("listening", ok));
  const url = `http://127.0.0.1:${s.address().port}`;
  const contorno = (v) => Array.from({ length: 48 }, (_, i) => (i % 2 ? 1 : v));
  const manga = (nome, largura, v = 0.2, qtd = 5) => ({ nome, largura, altura: 25, qtd, contorno: contorno(v) });
  const encaixar = async (modelagens, tempo) => {
    const r = await fetch(`${url}/memoria`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assinatura: "l16|9:0:livre", receita: "contorno/solta/area/fundo/",
        larguraTecido: 160, pecas: 40, consumo: 500, modelagens, tempo }) });
    assert.equal(r.status, 200);
  };
  const tempo = (bomMs, pedidoMs, extra = {}) => ({ pedidoMs, decorridoMs: pedidoMs, formatos: 4,
    curva: [[100, 600], [bomMs, 501], [pedidoMs, 500]], ...extra });
  const recomendado = async () => (await fetch(`${url}/tempo-recomendado?pecas=40&formatos=4&largura=160`)).json();
  const conta = (t) => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;

  assert.deepEqual(lerNome("MANGA P 5x.png"), { nome: "MANGA P", tamanho: "P" });
  assert.deepEqual(lerNome("COSTAS_Camisa JOGO BRANCA Tam 3G ="), { nome: "COSTAS_Camisa JOGO BRANCA Tam 3G", tamanho: "3G" });
  assert.equal(lerNome("bandeira 30x40.png").nome, "bandeira 30x40");
  console.log("  ok  nome e tamanho lidos do arquivo");

  // P duas vezes (outra estampa), M (outra medida), raglan P (mesma medida, outro contorno).
  await encaixar([manga("MANGA P 5x.png", 40), manga("MANGA P azul.png", 40.1), manga("MANGA M.png", 42), manga("MANGA RAGLAN P.png", 40, 0.5)]);
  assert.equal(conta("encaixe_modelagens"), 3);
  assert.equal(db.prepare("SELECT copias FROM encaixe_historico_modelagens ORDER BY copias DESC").get().copias, 10);
  await encaixar([manga("MANGA P.png", 40)]);
  assert.equal(conta("encaixe_modelagens"), 3);
  assert.equal(db.prepare("SELECT encaixes FROM encaixe_modelagens WHERE nome = 'MANGA P'").get().encaixes, 2);
  console.log("  ok  uma linha por modelagem, sem as cópias");

  assert.equal((await recomendado()).faltam, 3);
  await encaixar(null, tempo(1000, 300000, { interrompido: true }));
  await encaixar(null, tempo(1000, 300000, { comPartida: true }));
  await encaixar(null, tempo(5000, 60000));
  assert.equal((await recomendado()).faltam, 3);
  console.log("  ok  parado, com partida e curto não ensinam que menos basta");
  for (let i = 0; i < 3; i++) await encaixar(null, tempo(100000, 300000));
  assert.equal((await recomendado()).segundos, 120);
  for (let i = 0; i < 3; i++) await encaixar(null, tempo(290000, 300000));
  assert.equal((await recomendado()).segundos, 390);
  console.log("  ok  recomenda pelo que os parecidos precisaram, e sobe quando faltou tempo");
  s.close();
}
