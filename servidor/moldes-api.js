/**
 * Biblioteca de moldes.
 *
 * O desenho é feito fora — CorelDRAW, Audaces, o que a pessoa usar — e mandado
 * para cá em DXF, PLT ou PDF. O que o sistema guarda é o **contorno em
 * centímetros** de cada peça, junto com o que ela é (frente, costas, manga
 * direita...), quantas vão em cada peça pronta e em que tamanho.
 *
 * Guardar geometria, e não uma imagem, é o que faz o molde continuar exato:
 * ele volta na tela, vai para o encaixe e sai em PDF sempre na medida certa,
 * sem depender de resolução.
 */

const express = require("express");
const fs = require("fs");
const path = require("path");
const db = require("./db");
const {
  extensaoDaImagem, nomeDeArquivo, nomeDeImagemValido, limparImagensSoltas, pastaDeUploads,
} = require("./uploads-arquivos");
const { PAPEIS, arrumarPeca, arrumarTamanhos, lerLinha, lerSituacao, pecaDoBanco } = require("./moldes-pecas");

const router = express.Router();
const agora = () => new Date().toISOString();

function pecasDoMolde(moldeId) {
  return db.prepare("SELECT * FROM molde_pecas WHERE molde_id = ? ORDER BY ordem, id").all(moldeId).map(pecaDoBanco);
}

function tamanhosDoMolde(moldeId) {
  return db.prepare("SELECT nome, cor, ordem, base FROM molde_tamanhos WHERE molde_id = ? ORDER BY ordem")
    .all(moldeId).map((t) => ({ ...t, base: !!t.base }));
}

function gravarTamanhos(moldeId, tamanhos) {
  db.prepare("DELETE FROM molde_tamanhos WHERE molde_id = ?").run(moldeId);
  const inserir = db.prepare("INSERT INTO molde_tamanhos (molde_id, nome, cor, ordem, base) VALUES (?, ?, ?, ?, ?)");
  for (const t of tamanhos) inserir.run(moldeId, t.nome, t.cor, t.ordem, t.base ? 1 : 0);
}

router.get("/papeis", (req, res) => res.json({ papeis: PAPEIS }));

/** Lista resumida, para a tela mostrar a estante de moldes. */
router.get("/", (req, res) => {
  const moldes = db.prepare("SELECT * FROM moldes ORDER BY nome").all();
  const resumo = moldes.map((m) => {
    const pecas = db.prepare(
      "SELECT tamanho, papel, quantidade FROM molde_pecas WHERE molde_id = ?").all(m.id);
    const tamanhos = [...new Set(pecas.map((p) => p.tamanho))];
    return {
      ...m,
      tamanhos,
      cores: Object.fromEntries(tamanhosDoMolde(m.id).filter((t) => t.cor).map((t) => [t.nome, t.cor])),
      totalPecas: pecas.length,
      // Quantas peças de tecido saem de uma peça pronta, num tamanho só.
      pecasPorUnidade: pecas
        .filter((p) => p.tamanho === tamanhos[0])
        .reduce((soma, p) => soma + p.quantidade, 0),
      previa: previaDoMolde(m.id),
    };
  });
  res.json(resumo);
});

/**
 * O desenho do cartão na estante: as peças de UM tamanho (o base, ou o
 * primeiro), com o contorno reduzido a poucos pontos. É só para reconhecer o
 * molde de relance — o contorno exato continua no `GET /:id`.
 */
const PONTOS_NA_PREVIA = 48;
function previaDoMolde(moldeId) {
  const pecas = pecasDoMolde(moldeId).filter((p) => Array.isArray(p.contorno) && p.contorno.length > 2);
  if (pecas.length === 0) return [];
  const base = tamanhosDoMolde(moldeId).find((t) => t.base);
  const tamanho = base && pecas.some((p) => p.tamanho === base.nome) ? base.nome : pecas[0].tamanho;
  return pecas.filter((p) => p.tamanho === tamanho).slice(0, 12).map((p) => {
    const passo = Math.max(1, Math.ceil(p.contorno.length / PONTOS_NA_PREVIA));
    return {
      papel: p.papel,
      quantidade: p.quantidade,
      largura: p.largura,
      altura: p.altura,
      contorno: p.contorno.filter((_, i) => i % passo === 0)
        .map((pt) => [Math.round(pt.x * 10) / 10, Math.round(pt.y * 10) / 10]),
    };
  });
}

router.get("/:id", (req, res) => {
  const molde = db.prepare("SELECT * FROM moldes WHERE id = ?").get(req.params.id);
  if (!molde) return res.status(404).json({ error: "Molde não encontrado." });
  // A tela recebe `linha` (mm), e não o nome da coluna.
  const { linha_mm: linhaMm, ...resto } = molde;
  res.json({
    ...resto, linha: linhaMm ?? 0,
    pecas: pecasDoMolde(molde.id), tamanhos: tamanhosDoMolde(molde.id), artes: artesDoMolde(molde.id),
  });
});

router.post("/", (req, res) => {
  const { nome, observacoes, pecas, situacao } = req.body || {};
  if (!nome || !String(nome).trim()) {
    return res.status(400).json({ error: "O molde precisa de um nome." });
  }
  const arrumadas = (Array.isArray(pecas) ? pecas : []).map(arrumarPeca).filter(Boolean);
  if (arrumadas.length === 0) {
    return res.status(400).json({ error: "Nenhuma peça válida veio no molde." });
  }

  const salvar = db.transaction(() => {
    const info = db.prepare(
      "INSERT INTO moldes (nome, observacoes, situacao, linha_mm, criado_em) VALUES (?, ?, ?, ?, ?)")
      .run(String(nome).trim(), String(observacoes || "").trim() || null, lerSituacao(situacao) || "pronto",
        lerLinha(req.body.linha) ?? 0, agora());
    const inserir = db.prepare(`
      INSERT INTO molde_pecas
        (molde_id, tamanho, papel, nome, quantidade, largura, altura, contorno, furos, origem, nos, marcacoes, ordem, grupo, graduacao)
      VALUES (@molde_id, @tamanho, @papel, @nome, @quantidade, @largura, @altura, @contorno, @furos, @origem, @nos, @marcacoes, @ordem, @grupo, @graduacao)
    `);
    arrumadas.forEach((p) => inserir.run({ ...p, molde_id: info.lastInsertRowid }));
    const tamanhos = arrumarTamanhos(req.body.tamanhos);
    if (tamanhos) gravarTamanhos(info.lastInsertRowid, tamanhos);
    return info.lastInsertRowid;
  });

  const id = salvar();
  res.json({ id, pecas: arrumadas.length });
});

/** Regravar um molde troca as peças inteiras: é mais simples e não deixa sobra. */
router.put("/:id", (req, res) => {
  const molde = db.prepare("SELECT * FROM moldes WHERE id = ?").get(req.params.id);
  if (!molde) return res.status(404).json({ error: "Molde não encontrado." });

  const { nome, observacoes, pecas, situacao } = req.body || {};
  const arrumadas = (Array.isArray(pecas) ? pecas : []).map(arrumarPeca).filter(Boolean);
  if (arrumadas.length === 0) {
    return res.status(400).json({ error: "Nenhuma peça válida veio no molde." });
  }

  const salvar = db.transaction(() => {
    // Sem `linha` no pedido (o passo a passo antigo, o Digitalizar), a guardada fica.
    db.prepare("UPDATE moldes SET nome = ?, observacoes = ?, situacao = ?, linha_mm = ?, atualizado_em = ? WHERE id = ?")
      .run(String(nome || molde.nome).trim(), String(observacoes || "").trim() || null,
        lerSituacao(situacao) || molde.situacao, lerLinha(req.body.linha) ?? molde.linha_mm ?? 0, agora(), molde.id);
    db.prepare("DELETE FROM molde_pecas WHERE molde_id = ?").run(molde.id);
    const inserir = db.prepare(`
      INSERT INTO molde_pecas
        (molde_id, tamanho, papel, nome, quantidade, largura, altura, contorno, furos, origem, nos, marcacoes, ordem, grupo, graduacao)
      VALUES (@molde_id, @tamanho, @papel, @nome, @quantidade, @largura, @altura, @contorno, @furos, @origem, @nos, @marcacoes, @ordem, @grupo, @graduacao)
    `);
    arrumadas.forEach((p) => inserir.run({ ...p, molde_id: molde.id }));
    // Sem `tamanhos` no pedido (o passo a passo antigo), a grade guardada fica.
    const tamanhos = arrumarTamanhos(req.body.tamanhos);
    if (tamanhos) gravarTamanhos(molde.id, tamanhos);
  });

  salvar();
  res.json({ ok: true, pecas: arrumadas.length });
});

router.delete("/:id", (req, res) => {
  // A ordem de corte aponta para o molde: apagá-lo deixaria a ordem sem peça.
  const temCorte = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'corte_ordens'").get();
  const ordem = temCorte && db.prepare("SELECT numero FROM corte_ordens WHERE molde_id = ? LIMIT 1").get(req.params.id);
  if (ordem) return res.status(409).json({ error: `Este molde é usado pela ordem de corte ${ordem.numero}.` });

  // Guarda os nomes antes: depois do DELETE as linhas já não existem para
  // consultar, e as imagens ficariam ocupando disco à toa.
  const arquivos = db.prepare(`
    SELECT p.arquivo FROM molde_arte_pecas p
    JOIN molde_artes a ON a.id = p.arte_id
    WHERE a.molde_id = ?
  `).all(req.params.id).map((r) => r.arquivo);

  const info = db.prepare("DELETE FROM moldes WHERE id = ?").run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: "Molde não encontrado." });
  limparArtesDeMolde(arquivos);
  res.json({ ok: true });
});

// ==================== ESTAMPAS DO MOLDE ====================

/**
 * A estampa é um jogo de artes de um molde: a arte da frente, a das costas, a
 * da manga, cada uma com o ajuste que a pessoa deu (como entra, tamanho, giro
 * e deslocamento). Ela é guardada por papel da peça, e não por tamanho — é
 * assim que a mesma estampa serve para P, M e G.
 *
 * A imagem vai para uploads/artes-molde e no banco fica só o nome do arquivo.
 * Arte de sublimação é grande demais para caber no banco, e como arquivo ela
 * já é servida direto pelo /uploads, sem passar por conversão nenhuma.
 */

const PASTA_ARTES = pastaDeUploads("artes-molde");

const TIPO_POR_EXTENSAO = {
  "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg",
  "image/webp": "webp", "image/gif": "gif",
};

const ajustePadrao = () => ({ modo: "cobrir", escala: 100, x: 0, y: 0, giro: 0 });

function arrumarAjuste(bruto) {
  const a = { ...ajustePadrao(), ...(bruto && typeof bruto === "object" ? bruto : {}) };
  const modos = ["cobrir", "caber", "esticar"];
  return {
    modo: modos.includes(a.modo) ? a.modo : "cobrir",
    escala: Math.min(400, Math.max(10, Number(a.escala) || 100)),
    x: Number(a.x) || 0,
    y: Number(a.y) || 0,
    giro: ((Math.round((Number(a.giro) || 0) / 90) * 90) % 360 + 360) % 360,
  };
}

function artesDoMolde(moldeId) {
  const artes = db.prepare("SELECT * FROM molde_artes WHERE molde_id = ? ORDER BY nome").all(moldeId);
  const pecas = db.prepare(`
    SELECT p.* FROM molde_arte_pecas p
    JOIN molde_artes a ON a.id = p.arte_id
    WHERE a.molde_id = ?
  `).all(moldeId);
  return artes.map((arte) => ({
    ...arte,
    pecas: pecas.filter((p) => p.arte_id === arte.id).map((p) => ({
      papel: p.papel,
      arquivo: p.arquivo,
      url: `/uploads/artes-molde/${p.arquivo}`,
      nomeOriginal: p.nome_original,
      ajuste: arrumarAjuste(p.ajuste ? JSON.parse(p.ajuste) : null),
    })),
  }));
}

/** Apaga do disco as imagens que não estão mais em uso por estampa nenhuma. */
const EM_USO_MOLDES = db.prepare("SELECT arquivo FROM molde_arte_pecas");
const limparArtesDeMolde = (arquivos) =>
  limparImagensSoltas(PASTA_ARTES, EM_USO_MOLDES, arquivos);

/**
 * Recebe a imagem de uma parte, em binário.
 *
 * Binário, e não base64 dentro de JSON: a mesma arte em base64 cresce um terço
 * e ainda passa pelo montador de texto do servidor — foi o que já derrubou o
 * download do PDF quando a arte era grande.
 */
router.post("/:id/artes/imagem", express.raw({ limit: "300mb", type: () => true }), (req, res) => {
  const molde = db.prepare("SELECT id FROM moldes WHERE id = ?").get(req.params.id);
  if (!molde) return res.status(404).json({ error: "Molde não encontrado." });
  if (!req.body || !req.body.length) return res.status(400).json({ error: "Chegou imagem vazia." });

  const buffer = Buffer.from(req.body);
  const ext = extensaoDaImagem(buffer) || TIPO_POR_EXTENSAO[String(req.headers["content-type"] || "").toLowerCase()];
  if (!ext) {
    return res.status(400).json({ error: "Formato de imagem não reconhecido. Use PNG, JPG ou WEBP." });
  }

  const papel = String(req.query.papel || "peca").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const arquivo = nomeDeArquivo(`${molde.id}-${papel}`, ext);
  fs.writeFileSync(path.join(PASTA_ARTES, arquivo), buffer);
  res.json({ ok: true, arquivo, url: `/uploads/artes-molde/${arquivo}`, bytes: buffer.length });
});

router.get("/:id/artes", (req, res) => {
  const molde = db.prepare("SELECT id FROM moldes WHERE id = ?").get(req.params.id);
  if (!molde) return res.status(404).json({ error: "Molde não encontrado." });
  res.json(artesDoMolde(molde.id));
});

/** Guarda uma estampa nova, ou regrava uma que já existe (mandando o id). */
router.post("/:id/artes", (req, res) => {
  const molde = db.prepare("SELECT id FROM moldes WHERE id = ?").get(req.params.id);
  if (!molde) return res.status(404).json({ error: "Molde não encontrado." });

  const { id, nome, pecas } = req.body || {};
  if (!nome || !String(nome).trim()) {
    return res.status(400).json({ error: "Dê um nome à estampa." });
  }
  if (Array.isArray(pecas)
    && pecas.some((p) => p && p.arquivo && !nomeDeImagemValido(p.arquivo))) {
    return res.status(400).json({ error: "O arquivo da estampa precisa ser um nome de imagem, sem caminho." });
  }
  const arrumadas = (Array.isArray(pecas) ? pecas : [])
    .filter((p) => p && p.papel && p.arquivo)
    .map((p) => ({
      papel: String(p.papel).trim().toLowerCase(),
      arquivo: String(p.arquivo),
      nome_original: String(p.nomeOriginal || "").trim() || null,
      ajuste: JSON.stringify(arrumarAjuste(p.ajuste)),
    }));
  if (arrumadas.length === 0) {
    return res.status(400).json({ error: "A estampa precisa da arte de pelo menos uma parte." });
  }

  const antiga = id
    ? db.prepare("SELECT * FROM molde_artes WHERE id = ? AND molde_id = ?").get(id, molde.id)
    : null;
  if (id && !antiga) return res.status(404).json({ error: "Essa estampa não é deste molde." });

  const arquivosAntigos = antiga
    ? db.prepare("SELECT arquivo FROM molde_arte_pecas WHERE arte_id = ?").all(antiga.id).map((r) => r.arquivo)
    : [];

  const salvar = db.transaction(() => {
    let arteId;
    if (antiga) {
      db.prepare("UPDATE molde_artes SET nome = ?, atualizado_em = ? WHERE id = ?")
        .run(String(nome).trim(), agora(), antiga.id);
      db.prepare("DELETE FROM molde_arte_pecas WHERE arte_id = ?").run(antiga.id);
      arteId = antiga.id;
    } else {
      arteId = db.prepare("INSERT INTO molde_artes (molde_id, nome, criado_em) VALUES (?, ?, ?)")
        .run(molde.id, String(nome).trim(), agora()).lastInsertRowid;
    }
    const inserir = db.prepare(`
      INSERT INTO molde_arte_pecas (arte_id, papel, arquivo, nome_original, ajuste)
      VALUES (@arte_id, @papel, @arquivo, @nome_original, @ajuste)
    `);
    arrumadas.forEach((p) => inserir.run({ ...p, arte_id: arteId }));
    return arteId;
  });

  const arteId = salvar();
  limparArtesDeMolde(arquivosAntigos);
  res.json({ id: arteId, pecas: arrumadas.length });
});

router.delete("/:id/artes/:arteId", (req, res) => {
  const arte = db.prepare("SELECT * FROM molde_artes WHERE id = ? AND molde_id = ?")
    .get(req.params.arteId, req.params.id);
  if (!arte) return res.status(404).json({ error: "Estampa não encontrada." });

  const arquivos = db.prepare("SELECT arquivo FROM molde_arte_pecas WHERE arte_id = ?")
    .all(arte.id).map((r) => r.arquivo);
  db.prepare("DELETE FROM molde_artes WHERE id = ?").run(arte.id);
  limparArtesDeMolde(arquivos);
  res.json({ ok: true });
});

module.exports = router;
