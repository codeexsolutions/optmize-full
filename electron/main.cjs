/**
 * ===========================================================================
 * OPTIMIZE — a casca do programa, em Electron
 * ===========================================================================
 *
 * O sistema é o mesmo servidor Node + página web de sempre. Esta casca:
 *
 *   1. mostra o lançador e se atualiza, se houver versão nova;
 *   2. sobe o `servidor/server.js` numa porta livre, com o Node embutido;
 *   3. abre a janela nele;
 *   4. encerra o servidor quando a janela fecha.
 *
 * Substitui `src-tauri/src/main.rs`, com o mesmo comportamento e a mesma pasta
 * de dados. Os porquês de cada regra estão lá.
 *
 *   npm run teste      abre com dados separados, sem mexer no instalado
 */
const { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } = require("electron");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const atualizador = require("./atualizador.cjs");

const TESTE = !app.isPackaged && process.argv.includes("--teste");
const RAIZ = path.join(__dirname, "..");
/** Instalado: o pacote pronto, com o Node dele. No projeto: a própria pasta. */
const PASTA = app.isPackaged ? path.join(process.resourcesPath, "servidor") : RAIZ;
const NODE = app.isPackaged ? path.join(PASTA, "optimize-servidor.exe") : "node";
const JANELAS = app.isPackaged ? path.join(process.resourcesPath, "janela") : path.join(RAIZ, "empacotar", "janela");
const ICONE = app.isPackaged ? path.join(process.resourcesPath, "icon.ico") : path.join(RAIZ, "src-tauri", "icons", "icon.ico");
/** O identificador do Tauri: é a pasta em que os dados dos clientes já estão. */
const IDENTIFICADOR = (require("./package.json").identificador || "br.com.optimize.desktop") + (TESTE ? ".teste" : "");
const DADOS = path.join(app.getPath("appData"), IDENTIFICADOR);
/** Na Microsoft Store quem atualiza é a Store. */
const ATUALIZA = app.isPackaged && !process.windowsStore;
const FUNDO = "#0b0b0c";
const MINUTO = 60 * 1000;
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

fs.mkdirSync(DADOS, { recursive: true });
app.setPath("userData", DADOS);
// O perfil do Chromium à parte, para não se misturar com o banco e a sessão.
app.setPath("sessionData", path.join(DADOS, "janela"));
app.setAppUserModelId(IDENTIFICADOR);
// As animações não dependem de uma caixa do Windows (ver src/estado/leve.ts).
app.commandLine.appendSwitch("force-prefers-no-reduced-motion");

let servidor = null;
let lancador = null;
let principal = null;
/** A página do sistema. É a da própria janela; no modo de teste, a da janela de dentro (dev.cjs). */
let tela = null;
let dev = null;
let origem = null;
let estadoDoLancador = null;
let saindo = false;

// ==================== OS REGISTROS ====================

function anotar(arquivo, texto) {
  const linha = `${Math.floor(Date.now() / 1000)} ${texto}\n`;
  console.error(linha.trim());
  try { fs.appendFileSync(path.join(DADOS, arquivo), linha); } catch { /* sem disco, sem registro */ }
}
const anotarFalha = (motivo) => anotar("falhas-ao-abrir.log", `v${app.getVersion()} ${motivo}`);

// ==================== O SERVIDOR LOCAL ====================

function portaLivre() {
  return new Promise((ok, falhou) => {
    const s = net.createServer();
    s.once("error", falhou);
    s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); });
  });
}

function subirServidor(porta) {
  // Nada de fora configura o Node: NODE_OPTIONS carregaria um script alheio
  // antes do servidor, e as OPTMIZE_* trocariam o backend.
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([nome]) => !/^(NODE_|OPTMIZE_|OPTIMIZE_|ELECTRON_)/i.test(nome)));
  Object.assign(env, { PORT: String(porta), OPTIMIZE_DADOS: DADOS });
  let stdio = "inherit";
  if (app.isPackaged) {
    stdio = ["ignore", "servidor-saida.log", "servidor-erro.log"]
      .map((s) => (s === "ignore" ? s : fs.openSync(path.join(DADOS, s), "w")));
  }
  // Sem `detached`: no Windows o filho entra no job do processo pai, e morre
  // com ele mesmo quando o programa cai.
  const filho = spawn(NODE, [path.join(PASTA, "servidor", "server.js")], { cwd: PASTA, env, stdio, windowsHide: true });
  if (Array.isArray(stdio)) stdio.slice(1).forEach((fd) => fs.closeSync(fd));
  filho.on("error", (erro) => { filho.caiu = true; anotarFalha(`o servidor não subiu: ${erro.message}`); });
  filho.on("exit", () => { filho.caiu = true; });
  servidor = filho;
}

async function pararServidor() {
  const filho = servidor;
  servidor = null;
  if (!filho || filho.caiu) return;
  const saiu = new Promise((ok) => filho.once("exit", ok));
  filho.kill();
  await Promise.race([saiu, dormir(5000)]);
}

function atende(porta) {
  return new Promise((ok) => {
    const s = net.connect(porta, "127.0.0.1");
    s.once("connect", () => { s.destroy(); ok(true); });
    s.once("error", () => ok(false));
  });
}

async function esperarServidor(porta) {
  const limite = Date.now() + 45000;
  while (Date.now() < limite) {
    // O processo antes da porta: morto o nosso, quem atende ali é outro.
    if (!servidor || servidor.caiu) return false;
    if (await atende(porta)) return true;
    await dormir(80);
  }
  return false;
}

/**
 * Os arquivos do servidor são os que saíram no instalador? Devolve o que não
 * bateu, ou `null`. A lista vai dentro do programa (empacotar/integridade.js).
 */
async function arquivoAlterado() {
  const lista = fs.readFileSync(path.join(__dirname, "integridade.txt"), "utf8").split("\n");
  for (const linha of lista) {
    const corte = linha.indexOf(" ");
    if (corte < 0) continue;
    const relativo = linha.slice(corte + 1).trim();
    try {
      const soma = crypto.createHash("sha256");
      for await (const pedaco of fs.createReadStream(path.join(PASTA, relativo), { highWaterMark: 1 << 20 })) soma.update(pedaco);
      if (soma.digest("hex") !== linha.slice(0, corte)) return relativo;
    } catch { return relativo; }
  }
  return null;
}

// ==================== AS JANELAS ====================

const PREFERENCIAS = {
  preload: path.join(__dirname, "preload.cjs"),
  contextIsolation: true, nodeIntegration: false, sandbox: true,
  // O encaixe roda com a janela minimizada: o Chromium não pode frear a página.
  backgroundThrottling: false,
  devTools: !app.isPackaged,
};

/** A página não abre outra janela nem sai do lugar: link de fora vai ao navegador. */
function prender(conteudo) {
  const paraFora = (url) => { if (/^https:\/\//.test(url)) void shell.openExternal(url); };
  conteudo.setWindowOpenHandler(({ url }) => { paraFora(url); return { action: "deny" }; });
  conteudo.on("will-navigate", (evento, url) => {
    if (origem && new URL(url).origin === origem) return;
    evento.preventDefault();
    paraFora(url);
  });
}

function avisarLancador(estado) {
  estadoDoLancador = { ...estadoDoLancador, ...estado };
  if (lancador && !lancador.isDestroyed()) {
    const texto = JSON.stringify(estadoDoLancador);
    lancador.webContents.executeJavaScript(`window.lancador && window.lancador(${texto})`).catch(() => {});
  }
}

async function abrirLancador() {
  if (lancador) { lancador.show(); lancador.focus(); return; }
  const janela = lancador = new BrowserWindow({
    title: "Optmize", width: 640, height: 380, resizable: false, maximizable: false,
    frame: false, show: false, center: true, backgroundColor: FUNDO, icon: ICONE, webPreferences: PREFERENCIAS,
  });
  janela.on("closed", () => {
    if (lancador === janela) lancador = null;
  });
  prender(janela.webContents);
  await janela.loadFile(path.join(JANELAS, "lancador.html"));
  await janela.webContents.insertCSS("body { -webkit-app-region: drag } button, .lista { -webkit-app-region: no-drag }");
  avisarLancador({});
  janela.show();
  janela.focus();
}

function fecharLancador() { if (lancador) lancador.close(); }

/** `alvo` é o endereço do servidor (o sistema) ou o nome de uma página de erro. */
async function abrirPrincipal(alvo) {
  const sistema = /^http:/.test(alvo);
  const opcoes = {
    title: "Optmize", width: 1360, height: 900, minWidth: 1024, minHeight: 640, center: true,
    frame: !sistema, show: false, backgroundColor: FUNDO, icon: ICONE, autoHideMenuBar: true,
  };
  if (TESTE && sistema) {
    dev = require("./dev.cjs").criarJanelaDev(opcoes, PREFERENCIAS, alvo);
    ({ janela: principal, tela } = dev);
  } else {
    principal = new BrowserWindow({ ...opcoes, webPreferences: PREFERENCIAS });
    tela = principal.webContents;
  }
  const janela = principal;
  const pagina = tela;
  janela.setMenu(null);
  // O programa some aos poucos, e não de estalo: a tela encolhe e a janela apaga.
  // Vale para o X, o Alt+F4 e a barra de tarefas, que passam todos por aqui.
  let apagando = false, apagada = false;
  janela.on("close", (evento) => {
    if (apagada || janela.isMinimized()) return;
    evento.preventDefault();
    if (apagando) return;
    apagando = true;
    if (!pagina.isDestroyed()) pagina.executeJavaScript(
      'void document.documentElement.animate([{}, { opacity: 0, transform: "scale(.96)" }], { duration: 200, easing: "ease-in", fill: "forwards" })').catch(() => {});
    const inicio = Date.now();
    const relogio = setInterval(() => {
      const t = Math.min(1, (Date.now() - inicio) / 240);
      if (!janela.isDestroyed()) janela.setOpacity(1 - t * t);
      if (t < 1) return;
      clearInterval(relogio);
      apagada = true;
      if (!janela.isDestroyed()) janela.close();
    }, 16);
  });
  janela.on("closed", () => { principal = null; tela = null; app.quit(); });
  prender(pagina);

  // A página que cai (memória, quase sempre) volta sozinha, e fica anotada.
  pagina.on("render-process-gone", (_e, d) => {
    anotar("falhas-da-tela.log", `processo=pagina motivo=${d.reason} saida=${d.exitCode}`);
    if (d.reason !== "clean-exit" && !pagina.isDestroyed()) pagina.reload();
  });
  pagina.on("before-input-event", (evento, tecla) => {
    if (tecla.type !== "keyDown") return;
    if (tecla.key === "F5") { evento.preventDefault(); pagina.reload(); }
    if (tecla.key === "F12" && !app.isPackaged) pagina.toggleDevTools();
  });
  // O Electron não traz o menu do botão direito: sem isto, colar com o mouse some.
  pagina.on("context-menu", (_e, d) => {
    const itens = [];
    if (d.isEditable) itens.push({ role: "cut", label: "Recortar", enabled: d.editFlags.canCut });
    if (d.isEditable || d.selectionText.trim()) itens.push({ role: "copy", label: "Copiar", enabled: d.editFlags.canCopy });
    if (d.isEditable) itens.push({ role: "paste", label: "Colar", enabled: d.editFlags.canPaste }, { role: "selectAll", label: "Selecionar tudo" });
    if (itens.length) Menu.buildFromTemplate(itens).popup({ window: janela });
  });
  // Refeito a cada carga: o login recarrega a página, e o CSS vai junto.
  pagina.on("did-finish-load", () => {
    if (sistema) void pagina.insertCSS(
      ".barra-da-janela { -webkit-app-region: drag } .barra-da-janela :is(a, button, input, select, label) { -webkit-app-region: no-drag }");
  });

  if (sistema) await pagina.loadURL(alvo); else await pagina.loadFile(path.join(JANELAS, alvo));
  if (sistema) janela.maximize();
  janela.show();
  janela.focus();
  fecharLancador();
}

ipcMain.handle("casca", async (evento, comando, dados) => {
  // Só a página do sistema, no quadro principal dela, manda na janela.
  if (!principal || evento.sender !== tela || evento.senderFrame !== tela.mainFrame) return null;
  const janela = principal;
  if (comando === "plugin:window|minimize") janela.minimize();
  if (comando === "plugin:window|close") janela.close();
  if (comando === "plugin:window|is_maximized") return dev ? dev.cheia() : janela.isMaximized();
  if (comando === "escolher_pasta") {
    const { canceled, filePaths } = await dialog.showOpenDialog(janela, {
      title: "Pasta de saída", buttonLabel: "Salvar aqui", properties: ["openDirectory", "createDirectory"],
    });
    return canceled ? null : filePaths[0];
  }
  if (comando === "escolher_onde_salvar") {
    const nome = path.basename(String((dados && dados.nome) || "encaixe.pdf"));
    // O Windows lembra a última pasta sozinho quando só o nome é sugerido.
    const { canceled, filePath } = await dialog.showSaveDialog(janela, {
      title: "Salvar o PDF", defaultPath: nome, filters: [{ name: "PDF em tamanho real", extensions: ["pdf"] }],
    });
    return canceled || !filePath ? null : filePath;
  }
  if (comando === "plugin:window|toggle_maximize") {
    if (dev) dev.alternar(); else if (janela.isMaximized()) janela.unmaximize(); else janela.maximize();
  }
  return null;
});

// ==================== A VERSÃO NOVA ====================

async function baixarEInstalar(nova, antesDeInstalar) {
  avisarLancador({ fase: "baixando", versaoNova: nova.versao, porcento: null });
  const pacote = await atualizador.baixar(nova, (porcento) => avisarLancador({ fase: "baixando", porcento }), NODE);
  antesDeInstalar();
  avisarLancador({ fase: "instalando", porcento: null });
  await dormir(1500);
  // O servidor solta os arquivos ANTES de o instalador abrir.
  await pararServidor();
  await atualizador.instalar(pacote, nova.versao, app.getPath("temp"));
  saindo = true;
  app.exit(0);
}

/**
 * Atualiza sozinho, ao abrir, sem pergunta: é o único momento sem trabalho na
 * tela para perder. Com o programa aberto ninguém é interrompido.
 *
 * A TRAVA: a versão tentada fica anotada. Se a instalação falhar e a antiga
 * reabrir, ela não baixa tudo de novo a cada abertura: espera seis horas.
 */
async function atualizarAoAbrir() {
  const anotacao = path.join(DADOS, "atualizacao-tentada.json");
  try {
    const nova = await atualizador.buscar({ versao: app.getVersion(), dados: DADOS, espera: 8000 });
    if (!nova) return;
    let tentada = null;
    try { tentada = JSON.parse(fs.readFileSync(anotacao, "utf8")); } catch { /* primeira tentativa */ }
    if (tentada && tentada.versao === nova.versao && Date.now() - tentada.quando < 6 * 60 * MINUTO) return;
    await baixarEInstalar(nova, () => fs.writeFileSync(anotacao, JSON.stringify({ versao: nova.versao, quando: Date.now() })));
  } catch (erro) { anotarFalha(`a atualização não foi: ${erro.message}`); }
}

/** O que mudou desde a última abertura, para o lançador contar. */
function novidadeDaAbertura(atual) {
  const arquivo = path.join(DADOS, "ultima-versao.txt");
  let anterior = null;
  try { anterior = fs.readFileSync(arquivo, "utf8").trim(); } catch { /* primeira vez */ }
  try { fs.writeFileSync(arquivo, atual); } catch { /* fica sem a novidade */ }
  if (anterior === null) return { novidade: "primeira" };
  return anterior && anterior !== atual ? { novidade: "atualizado", anterior } : {};
}

/**
 * Um download vai direto para a pasta Downloads, sem perguntar, como sempre
 * foi. Sem isto o Electron abre "Salvar como" para cada arquivo exportado.
 */
const nomesTomados = new Set();
function guardarNosDownloads(_evento, item) {
  const { name, ext } = path.parse(item.getFilename());
  let destino, n = 0;
  do {
    destino = path.join(app.getPath("downloads"), `${name}${n ? ` (${n})` : ""}${ext}`);
    n += 1;
  } while (nomesTomados.has(destino) || fs.existsSync(destino));
  nomesTomados.add(destino);
  item.setSavePath(destino);
  item.once("done", () => nomesTomados.delete(destino));
}

// ==================== A ABERTURA ====================

async function abrir() {
  const inicio = Date.now();
  // Só o que o programa usa: gravar na pasta que a pessoa escolheu, e copiar.
  const PERMITIDAS = new Set(["fileSystem", "clipboard-sanitized-write"]);
  const daCasa = (url) => { try { return Boolean(origem) && new URL(url).origin === origem; } catch { return false; } };
  session.defaultSession.setPermissionRequestHandler((_wc, tipo, ok, d) => ok(PERMITIDAS.has(tipo) && daCasa(d.requestingUrl)));
  session.defaultSession.setPermissionCheckHandler((_wc, tipo, de) => PERMITIDAS.has(tipo) && daCasa(de));

  session.defaultSession.on("will-download", guardarNosDownloads);

  const conferencia = app.isPackaged ? arquivoAlterado().catch(() => "(a conferência falhou)") : Promise.resolve(null);
  const porta = await portaLivre();
  origem = `http://127.0.0.1:${porta}`;
  subirServidor(porta);

  estadoDoLancador = { versao: app.getVersion() + (TESTE ? " (teste)" : ""), ...novidadeDaAbertura(app.getVersion()), fase: "verificando" };
  await abrirLancador();

  if (ATUALIZA) await atualizarAoAbrir();
  if (saindo) return;
  avisarLancador({ fase: "abrindo" });
  if (!lancador) await abrirLancador();

  const alterado = await conferencia;
  if (alterado) {
    anotarFalha(`${fs.existsSync(path.join(PASTA, alterado)) ? "arquivo diferente do instalador" : "arquivo que sumiu da instalação"}: ${alterado}`);
    await pararServidor();
    return abrirPrincipal("alterado.html");
  }

  let pronto = await esperarServidor(porta);
  if (!pronto) {
    // A primeira abertura depois de instalar é a que falha, com o antivírus
    // ainda lendo os arquivos. A segunda tentativa é automática.
    await pararServidor();
    await dormir(1500);
    subirServidor(porta);
    pronto = await esperarServidor(porta);
  }
  if (!pronto) {
    anotarFalha("o servidor não atendeu nas duas tentativas");
    return abrirPrincipal("erro.html");
  }

  await dormir(Math.max(0, 1800 - (Date.now() - inicio)));
  avisarLancador({ fase: "pronto" });
  await dormir(450);
  await abrirPrincipal(`${origem}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const janela = principal || lancador;
    if (!janela) return;
    if (janela.isMinimized()) janela.restore();
    janela.show();
    janela.focus();
  });
  // Entre o lançador fechar e o sistema abrir não há janela, e tudo bem: quem
  // encerra o programa é o fechamento da janela principal.
  app.on("window-all-closed", () => { if (!principal && estadoDoLancador?.fase === "verificando") app.quit(); });
  app.on("will-quit", (evento) => {
    saindo = true;
    if (!servidor) return;
    evento.preventDefault();
    void pararServidor().then(() => app.quit());
  });
  app.whenReady().then(abrir).catch((erro) => { anotarFalha(erro.stack || String(erro)); app.quit(); });
}
