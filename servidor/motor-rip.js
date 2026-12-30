/**
 * ===========================================================================
 * O MOTOR DE EXPORTAR E RIPAR — o do TheoryRip, num programa à parte
 * ===========================================================================
 *
 * Tudo o que sai do Optmize (o PDF e o arquivo da impressora) é feito por
 * `motor/optmize-motor.exe`: abrir as artes, cor, separação das tintas, branco,
 * verniz, meio-tom e gravação. Aqui fica a conversa com ele. A ligação está em
 * `optmize/` no repositório do motor (theory-rip).
 *
 * O motor tem versão própria e se atualiza sem o programa (ver `motor-codeex.cjs`):
 * vale a versão baixada, e a que veio no instalador só enquanto não há outra.
 *
 * É um processo por trabalho, e ele morre junto com o servidor: o motor para
 * quando a entrada padrão fecha. Um trabalho por vez, porque cada um já usa
 * todos os núcleos e muita memória.
 */

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { PASTA_DO_APP, arquivoDeConfig, pastaDeDados } = require("./caminhos");

const { criarMotorCodeex } = require("./motor-codeex.cjs");
const { tokenDaMaquina, VERSAO } = require("./sessao");

const DO_INSTALADOR = path.join(PASTA_DO_APP, "motor", "optmize-motor.exe");
const atualizacao = criarMotorCodeex({
  programa: "optmize", versaoDoPrograma: VERSAO, token: tokenDaMaquina, avisar: (texto) => console.log(`[motor] ${texto}`),
});

/** Os perfis que a pessoa puxou para dentro do programa. */
const pastaDosPerfis = () => pastaDeDados("perfis");

/**
 * Onde ficam os arquivos ripados. Um metro de filme passa de 1 GB: o motor
 * grava direto no lugar final, em vez de passar o arquivo pela tela. Fora de
 * Documentos, que muitas vezes é do OneDrive e subiria tudo para a nuvem.
 */
const PASTA_PADRAO = process.env.OPTIMIZE_RIPADOS || path.join(os.homedir(), "Optmize Ripados");
const ESCOLHA = () => arquivoDeConfig("saida-do-rip.json");

/** A pasta que a pessoa escolheu, ou a padrão. */
function pastaDeSaida() {
  try {
    const { pasta } = JSON.parse(fs.readFileSync(ESCOLHA(), "utf8"));
    if (typeof pasta === "string" && path.isAbsolute(pasta)) return pasta;
  } catch { /* nunca escolheu */ }
  return PASTA_PADRAO;
}

/** Troca a pasta de saída, depois de provar que dá para gravar nela. */
function escolherPastaDeSaida(pasta) {
  if (typeof pasta !== "string" || !path.isAbsolute(pasta)) throw new Error("Escolha uma pasta deste computador.");
  const prova = path.join(pasta, `.optmize-${crypto.randomBytes(6).toString("hex")}`);
  try {
    fs.writeFileSync(prova, "");
    fs.rmSync(prova, { force: true });
  } catch {
    throw new Error("O Windows não deixa gravar nessa pasta. Escolha outra.");
  }
  fs.writeFileSync(ESCOLHA(), JSON.stringify({ pasta }));
  return pasta;
}

/** A pasta de saída, pronta para gravar. Pen drive ou rede que sumiu é dito com todas as letras. */
function abrirPastaDeSaida() {
  const pasta = pastaDeSaida();
  try {
    fs.mkdirSync(pasta, { recursive: true });
  } catch {
    throw new Error(`A pasta de saída não está acessível: ${pasta}. Escolha outra ao lado do Exportar.`);
  }
  return pasta;
}

const parar = (filho) => { filho.stdin.destroy(); filho.kill(); };

/** Roda o motor. `aoAndar` recebe cada andamento; `aoAbrir`, o jeito de parar. */
function chamar(argumentos, { aoAndar, aoAbrir } = {}) {
  return new Promise((pronto, falhou) => {
    const filho = spawn(atualizacao.atual()?.exe ?? DO_INSTALADOR, argumentos, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let resto = "";
    let queixa = "";
    let fim = null;
    let cancelado = false;
    filho.stdin.on("error", () => {});
    filho.stdout.setEncoding("utf8");
    filho.stdout.on("data", (texto) => {
      const linhas = (resto + texto).split("\n");
      resto = linhas.pop();
      for (const linha of linhas) {
        let v;
        try { v = JSON.parse(linha); } catch { continue; }
        if (v.fim !== undefined || v.erro !== undefined) fim = v;
        else if (aoAndar) aoAndar(v);
      }
    });
    filho.stderr.setEncoding("utf8");
    filho.stderr.on("data", (t) => { queixa = (queixa + t).slice(-2000); });
    filho.on("error", (erro) => falhou(new Error(erro.code === "ENOENT"
      ? "O motor de exportação não está nesta instalação. Instale o Optmize de novo."
      : `O motor de exportação não abriu: ${erro.message}`)));
    filho.on("close", (codigo) => {
      if (cancelado) return falhou(Object.assign(new Error("Cancelado."), { cancelado: true }));
      if (fim && fim.fim !== undefined) return pronto(fim.fim);
      if (!fim) console.error(`[motor] parou com ${codigo}:`, queixa);
      falhou(new Error(fim ? fim.erro : "o motor parou no meio do trabalho. Pode ter faltado memória neste computador."));
    });
    if (aoAbrir) aoAbrir(() => { cancelado = true; parar(filho); });
  });
}

let fila = Promise.resolve();

/**
 * Faz um trabalho, na vez dele. `pedido` é o que `motor-rip/src/main.rs` lê
 * (`Pedido`), com as medidas em milímetros.
 */
function rodar(pedido, { aoAndar, aoAbrir } = {}) {
  let desistiu = false;
  if (aoAbrir) aoAbrir(() => { desistiu = true; });
  const vez = fila.then(async () => {
    if (desistiu) throw Object.assign(new Error("Cancelado."), { cancelado: true });
    await atualizacao.renovar();
    fs.mkdirSync(pedido.loja, { recursive: true });
    const arquivo = path.join(pedido.loja, `pedido-${crypto.randomBytes(6).toString("hex")}.json`);
    fs.writeFileSync(arquivo, JSON.stringify(pedido));
    try {
      return await chamar(["rodar", arquivo], { aoAndar, aoAbrir });
    } catch (erro) {
      // O que ficou pela metade não serve para nada e pode ter gigabytes.
      for (const f of [pedido.destino, ...["prt.parte", "tif.parte"].map((e) => pedido.destino.replace(/[^.]+$/, e))]) {
        fs.rmSync(f, { force: true, maxRetries: 5, retryDelay: 200 });
      }
      throw erro;
    } finally {
      fs.rmSync(arquivo, { force: true });
    }
  });
  fila = vez.catch(() => {});
  return vez;
}

/** Os modos de saída e os perfis de cor deste computador. */
const catalogo = () => chamar(["catalogo", pastaDosPerfis(), path.join(os.homedir(), "Desktop")]);

/** Guarda um perfil ICC no programa, depois de o motor conferir que é de impressora. */
async function guardarPerfil(nome, bytes) {
  const limpo = path.basename(String(nome || "")).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim();
  if (!/\.(icc|icm)$/i.test(limpo)) throw new Error("Escolha um arquivo .icc ou .icm.");
  const destino = path.join(pastaDosPerfis(), limpo);
  const provisorio = path.join(pastaDosPerfis(), `${crypto.randomBytes(6).toString("hex")}.tmp`);
  fs.writeFileSync(provisorio, bytes);
  try {
    await chamar(["perfil", provisorio]);
    fs.renameSync(provisorio, destino);
  } finally {
    fs.rmSync(provisorio, { force: true });
  }
  return destino;
}

/** Um nome que ainda não existe na pasta de saída: ripar de novo não apaga o de antes. */
function lugarDoRipado(nome, extensao) {
  const pasta = abrirPastaDeSaida();
  const base = String(nome || "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "-").replace(/[. ]+$/, "").trim().slice(0, 120) || "encaixe";
  for (let n = 1; ; n++) {
    const arquivo = path.join(pasta, `${base}${n > 1 ? ` (${n})` : ""}.${extensao}`);
    if (!fs.existsSync(arquivo)) return arquivo;
  }
}

/** Mostra a pasta de saída no Explorador, com o arquivo marcado quando ele existe. */
function mostrarRipado(nome) {
  const pasta = abrirPastaDeSaida();
  const arquivo = path.join(pasta, path.basename(String(nome || "")));
  const marcar = nome && fs.existsSync(arquivo);
  spawn("explorer.exe", [marcar ? `/select,"${arquivo}"` : `"${pasta}"`], {
    detached: true, stdio: "ignore", windowsVerbatimArguments: true,
  }).on("error", () => {}).unref();
}

module.exports = { atualizacao, pastaDeSaida, escolherPastaDeSaida, rodar, catalogo, guardarPerfil, lugarDoRipado, mostrarRipado };
