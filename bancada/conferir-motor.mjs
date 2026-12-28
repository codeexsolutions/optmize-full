/**
 * O MOTOR DO THEORYRIP CONTRA A RÉGUA ANTIGA
 *
 *   npm run bancada:motor
 *
 * O mesmo encaixe sai duas vezes: pelo `montarPdf` (o gerador que as lojas
 * usaram até 1.3.471) e pelo motor. Os dois PDFs são desenhados e comparados
 * ponto a ponto: posição, giro, transparência, recorte, borda, sigla, cor e
 * tamanho da página têm de ser os mesmos. Depois o encaixe é ripado em TIFF e
 * em PRT, e o TIFF é conferido contra o PDF.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { PassThrough } from "node:stream";

const require = createRequire(import.meta.url);
const sharp = require("sharp");
const { PDFDocument, cmyk } = require("pdf-lib");
const { montarPdf, folhasParaOMotor, arteParaOMotor, PT_POR_CM } = require("../servidor/encaixe-pdf.js");
const motor = require("../servidor/motor-rip.js");
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
const { createCanvas } = require("@napi-rs/canvas");

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "optmize-bancada-motor-"));
const FONTE = path.resolve("estatico/fontes/LiberationSans-Bold.ttf");
const escrever = (nome, bytes) => { const f = path.join(pasta, nome); fs.writeFileSync(f, bytes); return f; };

// ------------------------------------------------------------------ as artes
const svg = (w, h, dentro) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${dentro}</svg>`);
const desenho = `<rect width="200" height="100" fill="#1f6fd0"/><circle cx="40" cy="30" r="22" fill="#e8402a"/><rect x="120" y="60" width="70" height="30" fill="#f4c20d"/>`;
const vazado = await sharp(svg(400, 200, `<g transform="scale(2)"><ellipse cx="100" cy="50" rx="96" ry="46" fill="#1b8f4d"/><circle cx="40" cy="30" r="18" fill="#e8402a" fill-opacity="0.5"/></g>`)).png().toBuffer();
const foto = await sharp(svg(400, 200, `<g transform="scale(2)">${desenho}</g>`)).jpeg({ quality: 95 }).toBuffer();
const comPerfil = await sharp(foto).withIccProfile("p3").jpeg({ quality: 95 }).toBuffer();
const progressivo = await sharp(foto).jpeg({ quality: 95, progressive: true }).toBuffer();
const deitada = await sharp(foto).rotate(90).withMetadata({ orientation: 8 }).jpeg({ quality: 95 }).toBuffer();
const tinta = await sharp(foto).toColourspace("cmyk").jpeg({ quality: 95 }).toBuffer();
const { perfis } = await motor.catalogo();
const FOGRA = perfis.find((p) => /FOGRA39|SWOP/i.test(p.arquivo))?.caminho ?? null;
const tintaComPerfil = FOGRA && await sharp(foto).withIccProfile(FOGRA).jpeg({ quality: 95 }).toBuffer();
const grande = await sharp(svg(2400, 1200, `<g transform="scale(12)">${desenho}</g>`)).png().toBuffer();
const tiff = await sharp(foto).tiff({ compression: "lzw" }).toBuffer();
const doc = await PDFDocument.create();
const pagina = doc.addPage([200, 100]);
pagina.drawRectangle({ x: 0, y: 50, width: 100, height: 50, color: cmyk(0, 1, 1, 0) });
pagina.drawEllipse({ x: 150, y: 30, xScale: 40, yScale: 20, color: cmyk(1, 0, 0, 0) });
const vetor = Buffer.from(await doc.save());
const recorte = await sharp(svg(400, 200, `<rect width="400" height="200" fill="#000"/><circle cx="200" cy="100" r="90" fill="#fff"/>`)).toColourspace("b-w").png().toBuffer();

const artes = new Map([["vazado", vazado], ["foto", foto], ["p3", comPerfil], ["progressivo", progressivo],
  ["exif", deitada], ["cmyk", tinta], ["grande", grande], ["tiff", tiff], ["vetor", vetor], ["semfundo", foto],
  ...(tintaComPerfil ? [["cmykicc", tintaComPerfil]] : [])]);
const recortes = new Map([["semfundo", recorte]]);

// ---------------------------------------------------------------- o encaixe
const posicoes = [];
let linha = 1;
for (const chave of artes.keys()) {
  let x = 1;
  for (const giro of [0, 90, 180, 270]) {
    const deitado = giro % 180 === 0;
    posicoes.push({ chave, giro, x, y: linha, largura: deitado ? 5 : 2.5, altura: deitado ? 2.5 : 5, bancada: posicoes.length < 20 ? 1 : 2 });
    x += deitado ? 5.5 : 3;
  }
  linha += 5.5;
}
// Borda e sigla em peças giradas.
const bordas = { b: [[0, 0, 1, 0, 1, 1, 0, 1], [0.1, 0.1, 0.9, 0.1, 0.9, 0.7, 0.1, 0.9]] };
for (const i of [4, 5, 25, 27]) Object.assign(posicoes[i], { borda: 0.25, bordaCor: "#802060", bordaChave: "b" });
for (const i of [0, 21]) posicoes[i].marca = { texto: "P2 COG3", x: posicoes[i].x + 0.3, y: posicoes[i].y + 1.6, alturaCm: 0.3 };
const larguraTecido = 20;
const consumo = linha;

const juntar = (cano) => new Promise((ok, no) => { const p = []; cano.on("data", (c) => p.push(c)).on("end", () => ok(Buffer.concat(p))).on("error", no); });
const cano = new PassThrough();
const antigo = juntar(cano);
await montarPdf({ larguraTecido, consumo, posicoes, buffers: artes, recortes, bordas }, cano);

const arquivos = await Promise.all([...artes].map(async ([chave, b]) => ({
  chave, arquivo: await arteParaOMotor(escrever(`${chave}.arte`, b)), recorte: recortes.has(chave) ? escrever(`${chave}.recorte`, recortes.get(chave)) : null,
})));
const pedido = (saida, destino, mais = {}) => ({
  saida, destino: path.join(pasta, destino), nome: "prova", loja: path.join(pasta, "loja"), largura: larguraTecido * 10, dpi: 300, fonte: FONTE,
  artes: arquivos.map((x) => ({ ...x })),
  folhas: folhasParaOMotor({ posicoes, consumo, bordas, giroDe: () => 0 }), ...mais,
});
const feito = await motor.rodar(pedido("pdf", "novo.pdf"));
const pdfs = [await antigo, fs.readFileSync(path.join(pasta, "novo.pdf"))];
escrever("antigo.pdf", pdfs[0]);

// ----------------------------------------------------------- PDF contra PDF
const ESCALA = 3;
async function paginas(pdf) {
  const d = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: false, verbosity: 0 }).promise;
  const v = [];
  for (let n = 1; n <= d.numPages; n++) {
    const p = await d.getPage(n);
    const vista = p.getViewport({ scale: ESCALA });
    const tela = createCanvas(Math.round(vista.width), Math.round(vista.height));
    const c = tela.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, tela.width, tela.height);
    await p.render({ canvasContext: c, viewport: vista, canvas: tela }).promise;
    v.push({ pt: p.view, w: tela.width, h: tela.height, px: c.getImageData(0, 0, tela.width, tela.height).data, tela });
  }
  return v;
}
const [a, b] = [await paginas(pdfs[0]), await paginas(pdfs[1])];
a.forEach((p, i) => { escrever(`antigo-${i}.png`, p.tela.toBuffer("image/png")); escrever(`novo-${i}.png`, b[i].tela.toBuffer("image/png")); });
assert.equal(b.length, a.length, "o número de páginas mudou");
a.forEach((p, i) => p.pt.forEach((v, k) => assert.ok(Math.abs(v - b[i].pt[k]) < 0.02, `a página ${i + 1} mudou de tamanho: ${p.pt} e ${b[i].pt}`)));
console.log(`  ok  ${a.length} páginas, do mesmo tamanho (${a.map((p) => p.pt.slice(2).map((v) => (v / PT_POR_CM).toFixed(2)).join(" x ")).join(" e ")} cm)`);

const topos = [1, 2].map((n) => Math.min(...posicoes.filter((p) => p.bancada === n).map((p) => p.y)));
const pontos = { por: 0 };
for (const chave of artes.keys()) {
  let pior = 0;
  for (const p of posicoes.filter((q) => q.chave === chave)) {
    const [x, y] = [a[p.bancada - 1], b[p.bancada - 1]];
    const k = PT_POR_CM * ESCALA;
    // Um ponto de suavização na beira não é diferença: vale a média de cada quadradinho de 4 x 4.
    for (let cy = Math.ceil((p.y - topos[p.bancada - 1]) * k) + 4; cy + 8 < (p.y - topos[p.bancada - 1] + p.altura) * k; cy += 4) {
      for (let cx = Math.ceil(p.x * k) + 4; cx + 8 < (p.x + p.largura) * k; cx += 4) {
        const soma = [0, 0, 0];
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) {
          const o = ((cy + j) * x.w + cx + i) * 4 + c;
          soma[c] += x.px[o] - y.px[o];
        }
        pior = Math.max(pior, ...soma.map((s) => Math.abs(s) / 16));
        pontos.por++;
      }
    }
  }
  console.log(`  ${pior <= 40 ? "ok " : "XX "} ${chave}: a maior diferença num quadradinho foi ${pior.toFixed(1)} de 255`);
  pontos[chave] = pior;
}
console.log("  pasta da prova:", pasta);
console.log("  tamanho:", pdfs.map((p) => `${(p.length / 1024).toFixed(0)} KB`).join(" antes, "), "agora;", feito.avisos);
assert.ok(Object.entries(pontos).every(([k, v]) => k === "por" || v <= 40), "o PDF do motor não bate com o de antes");

// -------------------------------------------------------------------- o RIP
const { modos } = await motor.catalogo();
const umaFolha = (n) => folhasParaOMotor({ posicoes: posicoes.map((p) => ({ ...p, bancada: 0 })), consumo, bordas, giroDe: () => 0 }).slice(0, n);
const icc = FOGRA;
for (const modo of modos) {
  const rip = await motor.rodar(pedido("rip", `${modo.id}.${modo.extensao}`, { modo: modo.id, icc, folhas: umaFolha(1) }));
  const f = rip.arquivos[0];
  const b0 = fs.readFileSync(f).subarray(0, 48);
  console.log(`  ok  ${modo.nome}: ${rip.pontos.join(" x ")} pontos, ${(fs.statSync(f).size / 1048576).toFixed(1)} MB, ${rip.segundos.toFixed(1)} s, tinta ${rip.tinta.map(([c, v]) => `${c} ${(v * 100).toFixed(1)}%`).join(" ")}`);
  rip.avisos.forEach((t) => console.log("      aviso:", t));
  assert.equal(rip.gerenciada, icc !== null);
  if (modo.id === "tiff-cmyk") {
    const m = await sharp(f, { limitInputPixels: false }).metadata();
    assert.equal(m.space, "cmyk");
    assert.equal(m.density, 300);
    assert.ok(Math.abs(m.width - larguraTecido / 2.54 * 300) <= 1 && Math.abs(m.height - consumo / 2.54 * 300) <= 1, `${m.width} x ${m.height}`);
    await sharp(f, { limitInputPixels: false }).resize(700).toColourspace("srgb").png().toFile(path.join(pasta, "rip.png"));
  }
  if (modo.extensao === "prt") assert.ok(b0.some((v) => v), "o PRT saiu sem cabeçalho");
}

// ------------------------------------------------- cancelar, erro e perfil ruim
{
  const p = pedido("rip", "cancelado.prt", { modo: "dtf-uv-720x2400", icc, folhas: umaFolha(1) });
  await assert.rejects(motor.rodar(p, { aoAbrir: (parar) => setTimeout(parar, 400) }), (e) => e.cancelado === true);
  assert.deepEqual(fs.readdirSync(pasta).filter((f) => /^cancelado/.test(f)), [], "o cancelado deixou arquivo pela metade");
  const quebrada = pedido("pdf", "quebrada.pdf");
  quebrada.artes[0].arquivo = escrever("lixo.arte", Buffer.from("isto não é uma arte"));
  await assert.rejects(motor.rodar(quebrada), /não consegui abrir a arte vazado/);
  assert.ok(!fs.existsSync(path.join(pasta, "quebrada.pdf")));
  await assert.rejects(motor.guardarPerfil("x.icc", Buffer.from("nada")), /não é um perfil/);
  await assert.rejects(motor.guardarPerfil("x.exe", Buffer.from("nada")), /\.icc/);
  console.log("  ok  cancelar não deixa resto, arte ruim derruba com o nome dela, perfil ruim é recusado");
}
if (!process.argv.includes("--ficar")) fs.rmSync(pasta, { recursive: true, force: true });
console.log("\nMotor conferido.");
