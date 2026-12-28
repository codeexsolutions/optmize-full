/**
 * AS TABELAS DO CORTE, em migrações numeradas.
 *
 * O resto do banco cresce por `CREATE TABLE IF NOT EXISTS` + `garantirColuna`
 * (ver `db.js`). O Corte guarda histórico que não pode se perder — versão de
 * risco, consumo real —, então cada mudança de forma é um passo numerado,
 * aplicado uma vez, dentro de uma transação, e só depois de uma CÓPIA do
 * `dados.db` em `copias/`.
 *
 * Migração publicada não se edita: mudou alguma coisa, entra uma nova no fim.
 */
const fs = require("fs");
const path = require("path");

const MIGRACOES = [
  {
    numero: 1,
    nome: "tecidos, ordens, planos, enfestos, riscos e apontamentos",
    sql: `
      CREATE TABLE corte_tecidos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        codigo TEXT,
        composicao TEXT,
        largura_cm REAL NOT NULL,
        ourela_cm REAL NOT NULL DEFAULT 0,
        gramatura REAL NOT NULL DEFAULT 0,
        preco_metro REAL NOT NULL DEFAULT 0,
        encolhe_comprimento REAL NOT NULL DEFAULT 0,
        encolhe_largura REAL NOT NULL DEFAULT 0,
        giro TEXT NOT NULL DEFAULT '180',
        ativo INTEGER NOT NULL DEFAULT 1,
        criado_em TEXT NOT NULL,
        atualizado_em TEXT
      );

      CREATE TABLE corte_ordens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        numero TEXT NOT NULL UNIQUE,
        referencia TEXT,
        cliente TEXT,
        molde_id INTEGER NOT NULL REFERENCES moldes(id) ON DELETE RESTRICT,
        tecido_id INTEGER NOT NULL REFERENCES corte_tecidos(id) ON DELETE RESTRICT,
        situacao TEXT NOT NULL DEFAULT 'aberta',
        prazo TEXT,
        observacoes TEXT,
        parametros TEXT NOT NULL,
        criado_em TEXT NOT NULL,
        atualizado_em TEXT
      );

      CREATE TABLE corte_ordem_grade (
        ordem_id INTEGER NOT NULL REFERENCES corte_ordens(id) ON DELETE CASCADE,
        cor TEXT NOT NULL,
        tamanho TEXT NOT NULL,
        quantidade INTEGER NOT NULL,
        ordem_cor INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (ordem_id, cor, tamanho)
      );

      -- Refazer o plano não apaga o anterior: entra um número novo e só ele
      -- fica ativo. O tecido vai copiado, para o plano velho continuar certo
      -- depois de alguém mudar o cadastro.
      CREATE TABLE corte_planos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ordem_id INTEGER NOT NULL REFERENCES corte_ordens(id) ON DELETE CASCADE,
        numero INTEGER NOT NULL,
        ativo INTEGER NOT NULL DEFAULT 1,
        parametros TEXT NOT NULL,
        tecido TEXT NOT NULL,
        criado_em TEXT NOT NULL,
        UNIQUE (ordem_id, numero)
      );

      CREATE TABLE corte_enfestos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        plano_id INTEGER NOT NULL REFERENCES corte_planos(id) ON DELETE CASCADE,
        numero INTEGER NOT NULL,
        composicao TEXT NOT NULL,
        camadas TEXT NOT NULL,
        comprimento_estimado REAL NOT NULL,
        UNIQUE (plano_id, numero)
      );

      -- O risco leva as peças junto (contorno e tudo): mexer no molde depois
      -- não muda um risco já feito.
      CREATE TABLE corte_riscos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        enfesto_id INTEGER NOT NULL REFERENCES corte_enfestos(id) ON DELETE CASCADE,
        versao INTEGER NOT NULL,
        origem TEXT NOT NULL,
        largura_util REAL NOT NULL,
        folga REAL NOT NULL,
        giro TEXT NOT NULL,
        comprimento REAL NOT NULL,
        aproveitamento REAL NOT NULL,
        pecas TEXT NOT NULL,
        posicoes TEXT NOT NULL,
        tempo_ms INTEGER,
        criado_em TEXT NOT NULL,
        UNIQUE (enfesto_id, versao)
      );
      CREATE TRIGGER corte_riscos_nao_muda BEFORE UPDATE ON corte_riscos
      BEGIN SELECT RAISE(ABORT, 'Risco guardado não se altera: grave uma versão nova.'); END;

      -- O que saiu da mesa de verdade. O risco usado fica anotado, porque
      -- depois dele pode vir outra versão.
      CREATE TABLE corte_apontamentos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        enfesto_id INTEGER NOT NULL UNIQUE REFERENCES corte_enfestos(id) ON DELETE CASCADE,
        risco_id INTEGER NOT NULL REFERENCES corte_riscos(id),
        camadas TEXT NOT NULL,
        metros REAL NOT NULL,
        responsavel TEXT,
        observacoes TEXT,
        criado_em TEXT NOT NULL
      );

      CREATE TABLE corte_eventos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ordem_id INTEGER NOT NULL REFERENCES corte_ordens(id) ON DELETE CASCADE,
        tipo TEXT NOT NULL,
        detalhe TEXT,
        criado_em TEXT NOT NULL
      );
      CREATE INDEX corte_eventos_da_ordem ON corte_eventos (ordem_id, id);
    `,
  },
];

/** Uma cópia inteira do banco, ao lado dele. Devolve o caminho. */
function copiarBanco(db, arquivo, numero) {
  const pasta = path.join(path.dirname(arquivo), "copias");
  fs.mkdirSync(pasta, { recursive: true });
  const carimbo = new Date().toISOString().replace(/[:.]/g, "-");
  const destino = path.join(pasta, `dados-antes-do-corte-${numero}-${carimbo}.db`);
  db.prepare("VACUUM INTO ?").run(destino);
  return destino;
}

function migrar(db, arquivo, lista = MIGRACOES) {
  db.exec(`CREATE TABLE IF NOT EXISTS corte_migracoes (
    numero INTEGER PRIMARY KEY, nome TEXT NOT NULL, copia TEXT, aplicada_em TEXT NOT NULL)`);
  const feitas = new Set(db.prepare("SELECT numero FROM corte_migracoes").all().map((l) => l.numero));
  const faltam = lista.filter((m) => !feitas.has(m.numero));
  if (faltam.length === 0) return { aplicadas: [], copia: null };
  const copia = copiarBanco(db, arquivo, faltam[0].numero);
  for (const m of faltam) {
    db.transaction(() => {
      db.exec(m.sql);
      db.prepare("INSERT INTO corte_migracoes (numero, nome, copia, aplicada_em) VALUES (?, ?, ?, ?)")
        .run(m.numero, m.nome, copia, new Date().toISOString());
    })();
  }
  return { aplicadas: faltam.map((m) => m.numero), copia };
}

module.exports = { migrar, MIGRACOES };
