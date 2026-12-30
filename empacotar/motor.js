/**
 * O MOTOR DE EXPORTAR E RIPAR — traz para `motor/` o que vai dentro do instalador.
 *
 *   npm run build:motor
 *
 * O motor é compilado e publicado no repositório dele (theory-rip, `publicar.mjs`),
 * que é proprietário: o código NUNCA é copiado para cá, só o executável pronto.
 *
 * Isto só importa para quem instala do zero: depois de aberto, o Optmize baixa
 * sozinho a versão mais nova (ver `servidor/motor-codeex.cjs`).
 *
 * Outra pasta: THEORYRIP_RUST=C:\\...\\rust
 */
const fs = require("node:fs");
const path = require("node:path");

const DESTINO = path.resolve(__dirname, "..", "motor");
const MESA = path.resolve(__dirname, "..", "..", "..");
const THEORY = [
  process.env.THEORYRIP_RUST,
  path.join(MESA, "TheoryRIP", "rust"),
  path.join(MESA, "theory", "theory-rip"),
  path.join(MESA, "..", "theory", "theory-rip"),
].find((p) => p && fs.existsSync(path.join(p, "publicado", "atual.txt")));

if (!THEORY) {
  console.error("\n  Não achei um motor publicado neste computador. O que está em motor/ continua valendo.\n");
  process.exit(1);
}
const versao = fs.readFileSync(path.join(THEORY, "publicado", "atual.txt"), "utf8").trim();
const pasta = path.join(THEORY, "publicado", versao);
for (const parte of ["optmize-motor.exe", "pdfium.dll", "licencas"]) {
  fs.cpSync(path.join(pasta, parte), path.join(DESTINO, parte), { recursive: true });
}
console.log(`Motor ${versao} pronto em motor/`);
