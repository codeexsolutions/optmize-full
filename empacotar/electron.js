#!/usr/bin/env node
/**
 * ===========================================================================
 * O INSTALADOR EM ELECTRON — monta, compila, assina e CONFERE a assinatura
 * ===========================================================================
 *
 *   npm run build:app                 o instalador de verdade
 *   npm run build:app -- --prova      um pacote de teste, com pasta, dados e
 *                                     registro próprios, para testar a troca de
 *                                     versão sem encostar no instalado
 *   ... --sem-preparar                reaproveita o src-tauri/servidor pronto
 *
 * Sai em `src-tauri/target/release/bundle/nsis`, com o nome de sempre: o
 * `publicar.js` e o `lancar.yml` acham o instalador onde sempre acharam.
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const RAIZ = path.resolve(__dirname, "..");
const TAURI = path.join(RAIZ, "src-tauri");
const SERVIDOR = path.join(TAURI, "servidor");
const SAIDA = path.join(TAURI, "target", "release", "bundle", "nsis");
const PROVA = process.argv.includes("--prova");
const TRABALHO = path.join(TAURI, "target", PROVA ? "electron-prova" : "electron");
/** O nome que a pessoa vê, em todo lugar. O `NOME` abaixo é só por dentro. */
const VISIVEL = "Optmize";
/**
 * A pasta de instalação e a chave do registro. Ficam "Optimize", como o Tauri
 * gravou: trocar aqui faria a atualização instalar um segundo programa.
 */
const NOME = PROVA ? "OptimizeProva" : "Optimize";
const EXE = PROVA ? "optimizeprova" : "optimize";
/** A prova tem número, endereço e chave próprios, vindos do ambiente. */
const VERSAO = (PROVA && process.env.PROVA_VERSAO)
  || JSON.parse(fs.readFileSync(path.join(TAURI, "tauri.conf.json"), "utf8")).version;

function morrer(mensagem) { console.error(`\n  ${mensagem}\n`); process.exit(1); }

function rodar(script) {
  const r = spawnSync(process.execPath, [path.join(__dirname, script)], { cwd: RAIZ, stdio: "inherit" });
  if (r.status !== 0) morrer(`${script} falhou: nada de instalador.`);
}

/** Tamanho em KB e o caminho mais comprido, para o limite de 260 do Windows. */
function medir(pasta) {
  let bytes = 0, maior = "";
  for (const item of fs.readdirSync(pasta, { withFileTypes: true, recursive: true })) {
    const caminho = path.join(item.parentPath, item.name);
    if (item.isFile()) bytes += fs.statSync(caminho).size;
    const relativo = path.relative(pasta, caminho);
    if (relativo.length > maior.length) maior = relativo;
  }
  return { kb: Math.round(bytes / 1024), maior };
}

async function montar() {
  const app = path.join(TRABALHO, "app");
  fs.rmSync(TRABALHO, { recursive: true, force: true });
  fs.mkdirSync(app, { recursive: true });
  for (const nome of ["main.cjs", "preload.cjs", "atualizador.cjs"]) {
    fs.copyFileSync(path.join(RAIZ, "electron", nome), path.join(app, nome));
  }
  fs.copyFileSync(path.join(TAURI, "integridade.txt"), path.join(app, "integridade.txt"));
  const pacote = JSON.parse(fs.readFileSync(path.join(RAIZ, "electron", "package.json"), "utf8"));
  Object.assign(pacote, { version: VERSAO, productName: VISIVEL });
  if (PROVA) {
    pacote.identificador = "br.com.optimize.desktop.prova";
    pacote.prova = { endereco: process.env.PROVA_ENDERECO || "http://127.0.0.1:1/", chave: process.env.PROVA_CHAVE || "" };
  }
  fs.writeFileSync(path.join(app, "package.json"), JSON.stringify(pacote, null, 2));

  const { build, Platform } = require("electron-builder");
  await build({
    targets: Platform.WINDOWS.createTarget("dir"),
    projectDir: app,
    publish: "never",
    config: {
      appId: pacote.identificador || "br.com.optimize.desktop",
      productName: VISIVEL,
      copyright: "© 2026 CodeEx Solutions",
      electronVersion: require("electron/package.json").version,
      directories: { output: path.join(TRABALHO, "saida") },
      files: ["*.cjs", "package.json", "integridade.txt"],
      asar: true,
      npmRebuild: false,
      electronLanguages: ["pt-BR", "en-US"],
      extraResources: [
        { from: path.join(RAIZ, "empacotar", "janela"), to: "janela" },
        { from: path.join(TAURI, "icons", "icon.ico"), to: "icon.ico" },
      ],
      win: { executableName: EXE, icon: path.join(TAURI, "icons", "icon.ico") },
      // O exe não serve de Node para terceiros, e só abre o app.asar que saiu daqui.
      electronFuses: {
        runAsNode: false,
        enableNodeOptionsEnvironmentVariable: false,
        enableNodeCliInspectArguments: false,
        enableEmbeddedAsarIntegrityValidation: true,
        onlyLoadAppFromAsar: true,
      },
    },
  });
  const programa = path.join(TRABALHO, "saida", "win-unpacked");
  // Copiado à parte: os filtros do electron-builder tiram arquivos de
  // node_modules, e a integridade recusaria abrir.
  fs.cpSync(SERVIDOR, path.join(programa, "resources", "servidor"), { recursive: true });
  return programa;
}

async function compilarInstalador(programa) {
  const { kb, maior } = medir(programa);
  if (maior.length > 170) morrer(`Caminho comprido demais para o instalador (${maior.length}):\n  ${maior}`);

  // Os itens da pasta do programa: os do Electron e os que o Tauri deixou.
  const itens = [...new Set([...fs.readdirSync(programa), "servidor", "servidor.antigo", "uninstall.exe"])];
  // O exe por último ao colocar: enquanto ele não existe, ninguém abre pela metade.
  itens.sort((a, b) => (a === `${EXE}.exe`) - (b === `${EXE}.exe`));
  const nsh = path.join(TRABALHO, "itens.nsh");
  fs.writeFileSync(nsh, `!macro CADA_ITEM FAZER\n${itens.map((i) => `  !insertmacro \${FAZER} "${i}"`).join("\n")}\n!macroend\n`);

  const { getMakeNsisPath } = require(path.join(RAIZ, "node_modules", "app-builder-lib", "out", "toolsets", "windows.js"));
  const makensis = await getMakeNsisPath(undefined, undefined);
  fs.mkdirSync(SAIDA, { recursive: true });
  const exe = path.join(SAIDA, `${VISIVEL}${PROVA ? "-teste" : ""}_${VERSAO}_x64-setup.exe`);
  const defines = {
    NOME, VISIVEL, EXE: `${EXE}.exe`, VERSAO, PROGRAMA: programa, SAIDA: exe, ITENS: nsh,
    ICONES: path.join(TAURI, "icons"), TAMANHO_KB: kb, ...(PROVA ? { PROVA: 1 } : {}),
  };
  const r = spawnSync(makensis.path, [
    "-V2", "-WX", "-INPUTCHARSET", "UTF8",
    ...Object.entries(defines).map(([k, v]) => `-D${k}=${v}`),
    path.join(RAIZ, "electron", "instalador.nsi"),
  ], { stdio: "inherit", env: { ...process.env, ...(makensis.env || {}) } });
  if (r.status !== 0) morrer("O NSIS não compilou o instalador.");
  return exe;
}

/**
 * Assina e confere com a chave que está nos programas JÁ INSTALADOS. Assinar
 * com outra daria um `.sig` válido que nenhuma máquina aceita, e o erro só
 * apareceria nas lojas.
 */
function assinar(exe) {
  const sig = `${exe}.sig`;
  fs.rmSync(sig, { force: true });
  const chave = process.env.TAURI_SIGNING_PRIVATE_KEY || path.join(os.homedir(), ".optmize", "optmize-updater.key");
  if (!fs.existsSync(chave)) {
    console.log("\n  AVISO: sem chave de assinatura. Instala, mas não serve de atualização.\n");
    return;
  }
  const env = { ...process.env };
  delete env.TAURI_SIGNING_PRIVATE_KEY;
  env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD
    ?? process.env.OPTMIZE_SENHA_DA_CHAVE ?? "";
  const tauri = require.resolve("@tauri-apps/cli/tauri.js", { paths: [RAIZ] });
  const r = spawnSync(process.execPath, [tauri, "signer", "sign", "--private-key-path", chave, exe], {
    cwd: RAIZ, env, encoding: "utf8",
  });
  if (r.status !== 0 || !fs.existsSync(sig)) morrer(`Não deu para assinar:\n${r.stderr || r.stdout}`);

  const { conferirAssinatura } = require("../electron/atualizador.cjs");
  const publica = PROVA ? process.env.PROVA_CHAVE : undefined;
  if (!conferirAssinatura(fs.readFileSync(exe), fs.readFileSync(sig, "utf8").trim(), publica)) {
    fs.rmSync(sig, { force: true });
    const texto = "A chave de assinatura desta máquina NÃO é a dos programas instalados: nenhum cliente aceitaria.";
    if (process.env.CI) morrer(texto);
    console.log(`\n  AVISO: ${texto}\n  O .sig foi apagado. Instala à mão; publicar, só pelo GitHub.\n`);
    return;
  }
  console.log("assinatura conferida com a chave dos programas instalados");
}

(async () => {
  if (!process.argv.includes("--sem-preparar")) ["preparar.js", "compilar.js", "integridade.js"].forEach(rodar);
  if (!fs.existsSync(path.join(SERVIDOR, "servidor", "servidor.jsc"))) morrer("O servidor não está preparado: rode sem --sem-preparar.");
  const exe = await compilarInstalador(await montar());
  assinar(exe);
  console.log(`\n  ${exe} (${(fs.statSync(exe).size / 1048576).toFixed(1)} MB)\n`);
})().catch((erro) => morrer(erro.stack || String(erro)));
