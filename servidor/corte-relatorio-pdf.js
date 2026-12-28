/**
 * O RELATÓRIO DA ORDEM DE CORTE — a folha que vai para a mesa.
 *
 * A4: a ordem, a grade, o resumo, e de cada enfesto o risco desenhado, a
 * composição, as camadas por cor e o consumo. Enfesto sem risco sai marcado
 * como estimativa; nada aqui se passa por medido sem ser.
 */
const PDFDocument = require("pdfkit");

const n = (v, casas = 2) => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const soma = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const CORES = ["#dbe7f5", "#fbe3d3", "#dcefdc", "#f3e0f0", "#fbf1cc", "#d9efef", "#e9e4dc", "#f6d9d9"];

function consumo(ordem, e) {
  const { perdaDePonta } = ordem.plano.parametros;
  const comprimento = e.risco ? e.risco.comprimento : e.comprimentoEstimado;
  return { comprimento, estimado: !e.risco, metros: (soma(e.camadas) * (comprimento + 2 * perdaDePonta)) / 100 };
}

function escrever(ordem, saida) {
  const doc = new PDFDocument({ size: "A4", margin: 36, info: { Title: `Ordem de corte ${ordem.numero}` } });
  doc.pipe(saida);
  const L = doc.page.width - 72;
  const X = 36;
  const caber = (altura) => { if (doc.y + altura > doc.page.height - 40) doc.addPage(); };
  const linha = (celulas, larguras, { negrito = false } = {}) => {
    caber(16);
    const y = doc.y;
    let x = X;
    doc.font(negrito ? "Helvetica-Bold" : "Helvetica").fontSize(9).fillColor("#111");
    celulas.forEach((c, i) => { doc.text(String(c), x + 3, y + 3, { width: larguras[i] - 6, height: 11, ellipsis: true, align: i ? "right" : "left", lineBreak: false }); x += larguras[i]; });
    doc.moveTo(X, y + 15).lineTo(x, y + 15).lineWidth(0.4).strokeColor("#bbb").stroke();
    doc.x = X; doc.y = y + 16;
  };
  const titulo = (t) => { caber(40); doc.moveDown(0.6).font("Helvetica-Bold").fontSize(11).fillColor("#111").text(t, X, doc.y, { width: L }).moveDown(0.25); };

  doc.font("Helvetica-Bold").fontSize(16).fillColor("#111").text(`Ordem de corte ${ordem.numero}`, X, 36, { width: L });
  doc.font("Helvetica").fontSize(9.5).fillColor("#333");
  const { tecido, enfestos, parametros } = ordem.plano;
  [
    [ordem.cliente && `Cliente: ${ordem.cliente}`, ordem.referencia && `Referência: ${ordem.referencia}`, ordem.prazo && `Prazo: ${ordem.prazo.split("-").reverse().join("/")}`],
    [`Modelagem: ${ordem.molde.nome}`, `Tecido: ${tecido.nome}`, `Largura útil: ${n(tecido.larguraUtil, 1)} cm`],
    [`Folga entre peças: ${n(parametros.folga * 10, 1)} mm`, `Ponta: ${n(parametros.perdaDePonta, 1)} cm de cada lado`, `Plano ${ordem.plano.numero}`],
  ].forEach((l) => { const t = l.filter(Boolean).join("   ·   "); if (t) doc.text(t, X, doc.y, { width: L }); });
  if (ordem.observacoes) doc.moveDown(0.3).text(`Observações: ${ordem.observacoes}`, X, doc.y, { width: L });

  // A grade
  const tamanhos = [...new Set(ordem.grade.map((l) => l.tamanho))];
  const cores = [...new Set(ordem.grade.map((l) => l.cor))];
  const q = (c, t) => ordem.grade.find((l) => l.cor === c && l.tamanho === t)?.quantidade || 0;
  titulo("Grade pedida");
  const lw = [110, ...tamanhos.map(() => Math.min(60, (L - 170) / tamanhos.length)), 60];
  linha(["Cor", ...tamanhos, "Total"], lw, { negrito: true });
  cores.forEach((c) => linha([c, ...tamanhos.map((t) => q(c, t)), tamanhos.reduce((s, t) => s + q(c, t), 0)], lw));

  // O resumo
  const contas = enfestos.map((e) => consumo(ordem, e));
  const metros = contas.reduce((s, c) => s + c.metros, 0);
  const estimado = contas.some((c) => c.estimado);
  const unidades = enfestos.reduce((s, e) => s + soma(e.camadas) * soma(e.composicao), 0);
  titulo("Resumo");
  doc.font("Helvetica").fontSize(9.5).text([
    `${enfestos.length} enfesto(s), ${unidades} unidades`,
    `${n(metros)} m de tecido${estimado ? " (há enfesto sem risco: estimativa)" : ""}`,
    `${n(metros / unidades, 3)} m por unidade`,
    tecido.gramatura > 0 && `${n((metros * tecido.largura * tecido.gramatura) / 100000)} kg`,
    tecido.precoMetro > 0 && `R$ ${n(metros * tecido.precoMetro)}`,
  ].filter(Boolean).join("   ·   "), X, doc.y, { width: L });
  const feitos = enfestos.filter((e) => e.apontamento);
  if (feitos.length) {
    const real = feitos.reduce((s, e) => s + e.apontamento.metros, 0);
    const previsto = enfestos.reduce((s, e, i) => s + (e.apontamento ? contas[i].metros : 0), 0);
    doc.text(`Já cortado: ${feitos.length} enfesto(s), ${n(real)} m gastos contra ${n(previsto)} m previstos`, X, doc.y, { width: L });
  }

  // Os enfestos
  enfestos.forEach((e, i) => {
    const c = contas[i];
    const r = e.risco;
    // O risco deitado: comprimento na horizontal.
    const escala = r ? Math.min(L / r.comprimento, 170 / r.larguraUtil) : 0;
    caber((r ? r.larguraUtil * escala : 0) + 95);
    titulo(`Enfesto ${e.numero}`);
    doc.font("Helvetica").fontSize(9.5).fillColor("#111")
      .text(`Risco: ${Object.entries(e.composicao).map(([t, v]) => `${v}× ${t}`).join("  ")}`, X, doc.y, { width: L })
      .text(`Camadas: ${soma(e.camadas)}  (${Object.entries(e.camadas).map(([k, v]) => `${k} ${v}`).join(", ")})`, X, doc.y, { width: L })
      .text([
        `Comprimento do risco: ${n(c.comprimento / 100)} m${c.estimado ? " (estimado, sem risco)" : ""}`,
        `Tecido: ${n(c.metros)} m`,
        r && `Aproveitamento: ${n(r.aproveitamento * 100, 1)}%`, r && `Versão ${r.versao}`,
      ].filter(Boolean).join("   ·   "), X, doc.y, { width: L });
    if (!r) return;
    const y0 = doc.y + 6;
    doc.rect(X, y0, r.comprimento * escala, r.larguraUtil * escala).lineWidth(0.6).strokeColor("#555").stroke();
    r.posicoes.forEach((p) => {
      const peca = r.pecas[p.peca];
      const levar = (pt) => {
        const x = p.x + (p.rot === 180 ? peca.largura - pt.x : pt.x), y = p.y + (p.rot === 180 ? peca.altura - pt.y : pt.y);
        // Deitar é girar, e não espelhar: a largura vai de baixo para cima.
        return [X + y * escala, y0 + (r.larguraUtil - x) * escala];
      };
      doc.polygon(...peca.contorno.map(levar)).lineWidth(0.4).fillAndStroke(CORES[tamanhos.indexOf(peca.tamanho) % CORES.length], "#333");
      const [cx, cy] = levar({ x: peca.largura / 2, y: peca.altura / 2 });
      doc.font("Helvetica").fontSize(5.5).fillColor("#111").text(peca.tamanho, cx - 15, cy - 3, { width: 30, align: "center", lineBreak: false });
    });
    doc.x = X; doc.y = y0 + r.larguraUtil * escala + 6;
  });
  doc.end();
}

module.exports = { escrever };
