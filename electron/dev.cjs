/**
 * O MODO DE TESTE, uma janela dentro de outra, como no app da Theory Printer:
 * ninguém confunde com o Optmize normal.
 *
 * A de fora é uma janela comum do Windows com a faixa "Desenvolvimento"
 * (dev.html); a de dentro é o programa inteiro, com a barra dele. Não vai no
 * instalador (ver `montar`, em empacotar/electron.js).
 */
const { BrowserWindow, WebContentsView } = require("electron");
const path = require("node:path");

const FAIXA = 40, MARGEM = 20; // os mesmos valores do dev.html

/** A janela de fora, a tela do programa e o maximizar da janela de dentro. */
function criarJanelaDev(opcoes, preferencias, endereco) {
  const janela = new BrowserWindow({
    ...opcoes, frame: true, title: `Optmize · Desenvolvimento · ${new URL(endereco).host}`,
    minWidth: opcoes.minWidth + MARGEM * 2, minHeight: opcoes.minHeight + FAIXA + MARGEM,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  janela.on("page-title-updated", (evento) => evento.preventDefault());
  const dentro = new WebContentsView({ webPreferences: preferencias });
  const tela = dentro.webContents;
  dentro.setBackgroundColor(opcoes.backgroundColor);
  janela.contentView.addChildView(dentro);

  let cheia = false; // maximizada dentro da de fora
  const arrumar = () => {
    const [w, h] = janela.getContentSize(), m = cheia ? 0 : MARGEM;
    dentro.setBounds({ x: m, y: FAIXA, width: w - m * 2, height: h - FAIXA - m });
    dentro.setBorderRadius(cheia ? 0 : 8);
  };
  arrumar();
  janela.on("resize", arrumar);
  janela.on("focus", () => { if (!tela.isDestroyed()) tela.focus(); }); // o teclado vai para o programa
  janela.on("closed", () => { if (!tela.isDestroyed()) tela.close(); });
  void janela.loadFile(path.join(__dirname, "dev.html"));
  return { janela, tela, cheia: () => cheia, alternar: () => { cheia = !cheia; arrumar(); } };
}

module.exports = { criarJanelaDev };
