/**
 * BANCADA — a API do Corte num banco descartável: migração com cópia, ordem,
 * plano, risco, apontamento, relatório, e o que ela tem de recusar.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "optmize-corte-"));
process.env.OPTIMIZE_DADOS = pasta;
const express = require("express");
const Database = require("better-sqlite3");
const db = require("../servidor/db");
assert.ok(db.name.startsWith(pasta), "o banco da bancada tem de ser o descartável");

let casos = 0;
const caso = async (nome, fn) => { await fn(); casos++; console.log(`  ok  ${nome}`); };

(async () => {
  // Um molde que já existia antes do Corte.
  const quadrado = (l, a) => JSON.stringify([{ x: 0, y: 0 }, { x: l, y: 0 }, { x: l, y: a }, { x: 0, y: a }]);
  const molde = db.prepare("INSERT INTO moldes (nome, criado_em) VALUES ('Camiseta antiga', '2026-01-01')").run().lastInsertRowid;
  for (const t of ["P", "M"]) db.prepare("INSERT INTO molde_pecas (molde_id, tamanho, papel, nome, quantidade, largura, altura, contorno) VALUES (?, ?, 'frente', 'frente', 2, 50, 70, ?)").run(molde, t, quadrado(50, 70));

  const app = express();
  app.use(express.json({ limit: "15mb" }));
  app.use("/api/moldes", require("../servidor/moldes-api"));
  app.use("/api/corte", require("../servidor/corte-api"));
  const servidor = await new Promise((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const pedir = async (metodo, caminho, corpo) => {
    const r = await fetch(`http://127.0.0.1:${servidor.address().port}/api${caminho}`, { method: metodo, headers: { "Content-Type": "application/json" }, body: corpo && JSON.stringify(corpo) });
    const tipo = r.headers.get("content-type") || "";
    return { status: r.status, dados: tipo.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  const recusa = async (status, trecho, ...p) => { const r = await pedir(...p); assert.equal(r.status, status, JSON.stringify(r.dados)); assert.match(r.dados.error, trecho); };

  await caso("migração: copia o banco antes, guarda o que existia e não roda de novo", () => {
    const copias = fs.readdirSync(path.join(pasta, "copias"));
    assert.equal(copias.length, 1);
    const copia = new Database(path.join(pasta, "copias", copias[0]), { readonly: true });
    assert.equal(copia.prepare("SELECT nome FROM moldes").get().nome, "Camiseta antiga");
    assert.equal(copia.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name = 'corte_ordens'").get().n, 0);
    copia.close();
    assert.equal(db.prepare("SELECT COUNT(*) n FROM molde_pecas").get().n, 2);
    const { migrar } = require("../servidor/corte-migracoes");
    assert.deepEqual(migrar(db, db.name).aplicadas, []);
    // Uma migração que falha não deixa nada pela metade.
    assert.throws(() => migrar(db, db.name, [{ numero: 99, nome: "ruim", sql: "CREATE TABLE corte_x (a); CREATE TABLE corte_x (a);" }]));
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name = 'corte_x'").get().n, 0);
  });

  const tecido = (await pedir("POST", "/corte/tecidos", { nome: "Malha", largura: 104, ourela: 2, gramatura: 160, precoMetro: 20, giro: "fixa" })).dados;
  assert.equal(tecido.larguraUtil, 100);
  const base = {
    numero: "0001", moldeId: molde, tecidoId: tecido.id, grade: [{ cor: "preto", tamanho: "P", quantidade: 10 }, { cor: "preto", tamanho: "M", quantidade: 10 }, { cor: "azul", tamanho: "P", quantidade: 5 }, { cor: "azul", tamanho: "M", quantidade: 5 }],
    parametros: { maxCamadas: 20, comprimentoDaMesa: 200, maxUnidades: 2, perdaDePonta: 2, folga: 0, sobraMaxima: 0 },
  };
  let ordem;
  await caso("ordem: cria, e recusa número repetido, tamanho sem molde e grade vazia", async () => {
    const r = await pedir("POST", "/corte/ordens", base);
    assert.equal(r.status, 200, JSON.stringify(r.dados));
    ordem = r.dados;
    await recusa(409, /Já existe/, "POST", "/corte/ordens", base);
    await recusa(400, /não tem o tamanho XG/, "POST", "/corte/ordens", { ...base, numero: "2", grade: [{ cor: "a", tamanho: "XG", quantidade: 1 }] });
    await recusa(400, /pelo menos uma/, "POST", "/corte/ordens", { ...base, numero: "2", grade: [] });
    await recusa(409, /ordem de corte 0001/, "DELETE", `/moldes/${molde}`);
  });

  const plano = [{ composicao: { P: 1, M: 1 }, camadas: { preto: 10, azul: 5 }, comprimentoEstimado: 150 }];
  await caso("plano: refaz a conta do servidor e recusa falta, sobra e pilha alta", async () => {
    await recusa(400, /a menos/, "POST", `/corte/ordens/${ordem.id}/planos`, { enfestos: [{ ...plano[0], camadas: { preto: 9, azul: 5 } }] });
    await recusa(400, /a mais/, "POST", `/corte/ordens/${ordem.id}/planos`, { enfestos: [{ ...plano[0], camadas: { preto: 11, azul: 5 } }] });
    await recusa(400, /camadas/, "POST", `/corte/ordens/${ordem.id}/planos`, { enfestos: [{ ...plano[0], camadas: { preto: 21 } }] });
    const r = await pedir("POST", `/corte/ordens/${ordem.id}/planos`, { enfestos: plano });
    assert.equal(r.status, 200, JSON.stringify(r.dados));
    ordem = r.dados;
    assert.equal(ordem.plano.enfestos.length, 1);
  });

  const peca = (tamanho) => ({ nome: "frente", papel: "frente", tamanho, quantidade: 2, copias: 2, contorno: JSON.parse(quadrado(50, 70)), furos: [], piques: [], fio: [] });
  const risco = { origem: "encaixe", pecas: [peca("P"), peca("M")], posicoes: [{ peca: 0, x: 0, y: 0, rot: 0 }, { peca: 0, x: 50, y: 0, rot: 0 }, { peca: 1, x: 0, y: 70, rot: 0 }, { peca: 1, x: 50, y: 70, rot: 0 }] };
  let enfesto = ordem.plano.enfestos[0];
  await caso("risco: mede de novo, versiona, e recusa peça a menos, fora, virada e maior que a mesa", async () => {
    const url = `/corte/enfestos/${enfesto.id}/riscos`;
    const com = (i, m) => ({ ...risco, posicoes: risco.posicoes.map((p, k) => (k === i ? { ...p, ...m } : p)) });
    await recusa(400, /deveria ter/, "POST", url, { ...risco, posicoes: risco.posicoes.slice(1) });
    await recusa(400, /fora da largura/, "POST", url, com(1, { x: 60 }));
    await recusa(400, /giro/, "POST", url, com(0, { rot: 180 }));
    await recusa(400, /mesa/, "POST", url, com(3, { y: 150 }));
    ordem = (await pedir("POST", url, risco)).dados;
    ordem = (await pedir("POST", url, { ...risco, origem: "manual" })).dados;
    enfesto = ordem.plano.enfestos[0];
    assert.equal(enfesto.risco.versao, 2);
    assert.equal(enfesto.versoes.length, 2);
    assert.equal(enfesto.risco.comprimento, 140);
    assert.ok(Math.abs(enfesto.risco.aproveitamento - 1) < 1e-9);
    assert.throws(() => db.prepare("UPDATE corte_riscos SET comprimento = 1").run(), /não se altera/);
  });

  await caso("alterar a grade tira o plano de ativo sem apagá-lo", async () => {
    const outra = (await pedir("POST", "/corte/ordens", { ...base, numero: "0002" })).dados;
    await pedir("POST", `/corte/ordens/${outra.id}/planos`, { enfestos: plano });
    const soNome = (await pedir("PUT", `/corte/ordens/${outra.id}`, { ...base, numero: "0002", cliente: "Loja" })).dados;
    assert.ok(soNome.plano, "mudar só o cliente mantém o plano");
    const r = (await pedir("PUT", `/corte/ordens/${outra.id}`, { ...base, numero: "0002", grade: base.grade.slice(0, 2) })).dados;
    assert.equal(r.plano, null);
    assert.equal(r.planosAnteriores, 1);
    assert.equal((await pedir("DELETE", `/corte/ordens/${outra.id}`)).status, 200);
  });

  await caso("relatório: sai um PDF de verdade", async () => {
    const r = await pedir("GET", `/corte/ordens/${ordem.id}/relatorio.pdf`);
    assert.equal(r.status, 200);
    assert.equal(r.dados.subarray(0, 5).toString(), "%PDF-");
    if (process.env.GUARDAR_PDF) fs.writeFileSync(process.env.GUARDAR_PDF, r.dados);
  });

  await caso("apontamento: fecha a ordem e trava o que já foi cortado", async () => {
    const url = `/corte/enfestos/${enfesto.id}/apontamento`;
    await recusa(400, /cor que não é/, "POST", url, { camadas: { verde: 1 }, metros: 5 });
    ordem = (await pedir("POST", url, { camadas: { preto: 10, azul: 5 }, metros: 21.9 })).dados;
    assert.equal(ordem.situacao, "cortada");
    await recusa(409, /já foi apontado/, "POST", url, { camadas: { preto: 10 }, metros: 5 });
    await recusa(409, /já foi cortado/, "POST", `/corte/enfestos/${enfesto.id}/riscos`, risco);
    await recusa(409, /cortado/, "POST", `/corte/ordens/${ordem.id}/planos`, { enfestos: plano });
    await recusa(409, /cortado/, "DELETE", `/corte/ordens/${ordem.id}`);
    // O tecido usado sai da lista e a ordem continua abrindo.
    await pedir("DELETE", `/corte/tecidos/${tecido.id}`);
    assert.deepEqual((await pedir("GET", "/corte/tecidos")).dados, []);
    assert.equal((await pedir("GET", `/corte/ordens/${ordem.id}`)).dados.tecido.nome, "Malha");
  });

  servidor.close(); db.close();
  fs.rmSync(pasta, { recursive: true, force: true });
  console.log(`conferir-corte-api: ${casos} casos passaram.`);
})().catch((e) => { console.error(e); process.exit(1); });
