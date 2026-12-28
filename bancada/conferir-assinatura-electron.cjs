/**
 * O Electron aceita o instalador certo e recusa o adulterado?
 *
 *   npm run bancada:assinatura -- <instalador.exe> <chave.pub (opcional)>
 *
 * Tem de rodar no Electron, e não no Node: o motor de criptografia é outro, e
 * o que passava no Node falhava no programa (2026-12-27).
 */
const { app } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { conferirAssinatura } = require("../electron/atualizador.cjs");
const [exe, chave] = process.argv.slice(process.argv.findIndex((a) => a.endsWith("conferir-assinatura-electron.cjs")) + 1);
app.whenReady().then(() => {
  let falhas = 0;
  const caso = (nome, passou) => { console.log(`  ${passou ? "ok " : "FALHOU"}  ${nome}`); if (!passou) falhas += 1; };
  try {
    const pacote = fs.readFileSync(path.resolve(exe));
    const sig = fs.readFileSync(`${path.resolve(exe)}.sig`, "utf8").trim();
    const publica = chave ? fs.readFileSync(chave, "utf8").trim() : undefined;
    caso("aceita o instalador assinado", conferirAssinatura(pacote, sig, publica, "node"));
    pacote[pacote.length >> 1] ^= 1;
    caso("recusa o mesmo com um bit trocado", !conferirAssinatura(pacote, sig, publica, "node"));
  } catch (erro) { caso(erro.message, false); }
  app.exit(falhas ? 1 : 0);
});
