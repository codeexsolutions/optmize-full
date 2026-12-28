/**
 * O MOTOR DE EXPORTAR E RIPAR — compila `motor-rip/` e deixa pronto em `motor/`.
 *
 *   npm run build:motor
 *
 * O motor é o do TheoryRip, que é proprietário e mora no repositório dele
 * (Desktop/theory/theory-rip). Aqui só está a ligação, e este repositório é
 * público: o código do motor NUNCA é copiado para cá, só o executável pronto.
 * Por isso `motor/` vai junto com o projeto: quem monta o instalador sem ter o
 * TheoryRip ao lado (o GitHub Actions, por exemplo) usa o que já está lá.
 */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const RAIZ = path.resolve(__dirname, "..");
const LIGACAO = path.join(RAIZ, "motor-rip");
const DESTINO = path.join(RAIZ, "motor");
const THEORY = path.resolve(RAIZ, "..", "..", "..", "theory", "theory-rip");

if (!fs.existsSync(path.join(THEORY, "Cargo.toml"))) {
  console.error(`\n  O TheoryRip não está em ${THEORY}. O motor pronto em motor/ continua valendo.\n`);
  process.exit(1);
}
// O compilador GNU não pede o Visual Studio, e é o mesmo com que o TheoryRip se testa sem ele.
const alvo = path.join(LIGACAO, "target", "gnu");
const r = spawnSync("cargo", ["+stable-x86_64-pc-windows-gnu", "build", "--release"], {
  cwd: LIGACAO, stdio: "inherit", env: { ...process.env, CARGO_TARGET_DIR: alvo },
});
if (r.status !== 0) { console.error("\n  O motor não compilou: o de antes ficou no lugar.\n"); process.exit(1); }

const pdfium = path.join(THEORY, "vendor", "pdfium");
fs.mkdirSync(DESTINO, { recursive: true });
fs.copyFileSync(path.join(alvo, "release", "optmize-motor.exe"), path.join(DESTINO, "optmize-motor.exe"));
fs.copyFileSync(path.join(pdfium, "pdfium.dll"), path.join(DESTINO, "pdfium.dll"));
fs.cpSync(path.join(pdfium, "LICENSE"), path.join(DESTINO, "licencas", "pdfium.txt"));
if (fs.existsSync(path.join(pdfium, "licenses"))) {
  fs.cpSync(path.join(pdfium, "licenses"), path.join(DESTINO, "licencas", "pdfium"), { recursive: true });
}
console.log("Motor pronto em motor/");
