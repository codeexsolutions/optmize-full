/**
 * ===========================================================================
 * O ATUALIZADOR — o mesmo canal e a mesma chave que o Tauri usava
 * ===========================================================================
 *
 * O backend responde em `/app/update/tauri/<alvo>/<versão>`: 204 sem novidade,
 * ou { version, notes, url, signature }. A assinatura é minisign, feita com a
 * chave privada que já assinava os instaladores.
 *
 * A ASSINATURA É QUEM MANDA. O servidor diz onde está o instalador; quem diz
 * se ele é legítimo é a chave pública abaixo. Nada é executado sem ela.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");

/** Só o pacote de prova traz `prova`: outro endereço e outra chave (empacotar/electron.js). */
const PROVA = require("./package.json").prova || null;
const ENDERECO = PROVA ? PROVA.endereco : "https://optmize-backend-production.up.railway.app/app/update/tauri/windows-x86_64/";
/** A `pubkey` do tauri.conf.json: a que está em todo Optmize já instalado. */
const CHAVE_PUBLICA = PROVA ? PROVA.chave : "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDNCQkE4MUNFMzVCMjhDRTYKUldUbWpMSTF6b0c2TytmS1dnM25jSDYrVjdkKzFTakQ2d0hxMnJteW9JcHF0TXFlUG8yRzZOdG4K";

const linhas = (b64) => Buffer.from(b64, "base64").toString("utf8").split(/\r?\n/);

/**
 * O blake2b-512 do pacote. O Electron usa o BoringSSL, que NÃO TEM blake2b: lá
 * quem calcula é o Node do pacote (`node`), que recebe os bytes pela entrada.
 * Sem isto toda assinatura "não confere", e ninguém mais atualiza.
 */
function resumoBlake2b(pacote, node) {
  if (crypto.getHashes().includes("blake2b512")) return crypto.createHash("blake2b512").update(pacote).digest();
  if (!node) throw new Error("sem blake2b neste motor, e sem o Node do pacote");
  const conta = "const h=require('crypto').createHash('blake2b512');process.stdin.on('data',d=>h.update(d)).on('end',()=>process.stdout.write(h.digest('hex')))";
  const env = Object.fromEntries(Object.entries(process.env).filter(([nome]) => !/^NODE_/i.test(nome)));
  const r = spawnSync(node, ["-e", conta], { input: pacote, env, windowsHide: true, encoding: "utf8" });
  if (r.status !== 0 || !/^[0-9a-f]{128}$/.test(r.stdout)) throw new Error(`o resumo do instalador falhou: ${r.error || r.stderr}`);
  return Buffer.from(r.stdout, "hex");
}

function conferirAssinatura(pacote, assinaturaB64, chaveB64 = CHAVE_PUBLICA, node = null) {
  const chave = Buffer.from(linhas(chaveB64)[1] || "", "base64");
  const texto = linhas(assinaturaB64);
  const assinatura = Buffer.from(texto[1] || "", "base64");
  const comentario = (texto[2] || "").replace(/^trusted comment: /, "");
  const global = Buffer.from(texto[3] || "", "base64");
  if (chave.length !== 42 || assinatura.length !== 74 || global.length !== 64) return false;
  if (!chave.subarray(2, 10).equals(assinatura.subarray(2, 10))) return false; // outra chave

  // ed25519 cru -> o formato que o Node aceita (SPKI).
  const publica = crypto.createPublicKey({
    key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), chave.subarray(10)]),
    format: "der", type: "spki",
  });
  const tipo = assinatura.subarray(0, 2).toString("latin1");
  if (tipo !== "ED" && tipo !== "Ed") return false;
  // "ED" assina o blake2b-512 do arquivo; "Ed", o arquivo inteiro.
  const dado = tipo === "ED" ? resumoBlake2b(pacote, node) : pacote;
  const corpo = assinatura.subarray(10);
  return crypto.verify(null, dado, publica, corpo)
    && crypto.verify(null, Buffer.concat([corpo, Buffer.from(comentario, "utf8")]), publica, global);
}

function lerJson(arquivo) {
  try { return JSON.parse(fs.readFileSync(arquivo, "utf8")); } catch { return null; }
}

/**
 * O token da conta e o id da máquina, gravados por `servidor/sessao.js`. Sem um
 * deles o backend responde "está atualizado". Só o que pode ir num cabeçalho.
 */
function identidade(dados) {
  const limpo = (v, minimo) => (typeof v === "string" && v.length >= minimo && /^[A-Za-z0-9_-]+$/.test(v) ? v : null);
  return {
    token: limpo((lerJson(path.join(dados, "sessao", "sessao.json")) || {}).token, 1),
    maquina: limpo((lerJson(path.join(dados, "sessao", "maquina.json")) || {}).deviceId, 16),
  };
}

const maisNova = (a, b) => {
  const [x, y] = [a, b].map((v) => String(v).replace(/^v/, "").split(/[.-]/).map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

/** A versão nova, ou `null`. */
async function buscar({ versao, dados, espera }) {
  const { token, maquina } = identidade(dados);
  const resposta = await fetch(ENDERECO + encodeURIComponent(versao), {
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(maquina ? { "X-Optmize-Maquina": maquina } : {}),
    },
    signal: AbortSignal.timeout(espera),
  });
  if (resposta.status === 204) return null;
  if (!resposta.ok) throw new Error(`o servidor de versões respondeu ${resposta.status}`);
  const r = await resposta.json();
  if (!r || !r.version || !r.url || !r.signature || !maisNova(r.version, versao)) return null;
  if (!PROVA && !/^https:\/\//.test(r.url)) throw new Error("o instalador tem de vir por https");
  return { versao: r.version, notas: r.notes || "", url: r.url, assinatura: r.signature };
}

/** Baixa e confere. `aviso` recebe a porcentagem, ou `null` sem tamanho total. */
async function baixar(nova, aviso, node) {
  // Trinta segundos sem chegar nada e desiste: a pessoa está esperando abrir.
  const parada = new AbortController();
  let relogio = setTimeout(() => parada.abort(), 30000);
  const resposta = await fetch(nova.url, { signal: parada.signal });
  if (!resposta.ok) throw new Error(`o download respondeu ${resposta.status}`);
  const total = Number(resposta.headers.get("content-length")) || 0;
  const pedacos = [];
  let baixado = 0, ultimo;
  for await (const pedaco of resposta.body) {
    clearTimeout(relogio);
    relogio = setTimeout(() => parada.abort(), 30000);
    pedacos.push(pedaco);
    baixado += pedaco.length;
    const p = total ? Math.min(100, Math.floor(baixado * 100 / total)) : null;
    if (p !== ultimo) { ultimo = p; aviso(p); }
  }
  clearTimeout(relogio);
  const pacote = Buffer.concat(pedacos);
  if (!conferirAssinatura(pacote, nova.assinatura, CHAVE_PUBLICA, node)) throw new Error("a assinatura do instalador não confere");
  return pacote;
}

/**
 * Grava o instalador numa pasta nova e o abre, solto deste processo: quem chama
 * encerra o programa em seguida, e ele tem de continuar vivo para instalar.
 */
function instalar(pacote, versao, temporaria) {
  const pasta = fs.mkdtempSync(path.join(temporaria, "optimize-atualizacao-"));
  const exe = path.join(pasta, `Optimize_${String(versao).replace(/[^0-9A-Za-z.-]/g, "")}_x64-setup.exe`);
  fs.writeFileSync(exe, pacote);
  return new Promise((pronto, falhou) => {
    const filho = spawn(exe, ["/S", "/UPDATE", "/R"], { detached: true, stdio: "ignore" });
    filho.once("error", falhou);
    filho.once("spawn", () => { filho.unref(); pronto(); });
  });
}

module.exports = { buscar, baixar, instalar, conferirAssinatura, identidade, maisNova };
