/**
 * O Motor CODEEX num programa: a licença deste computador e a versão mais nova do motor.
 *
 * ESTE ARQUIVO NASCE no repositório theory-rip (`cliente/`) e é copiado igual para os programas (`node copiar-cliente.mjs`).
 * Só usa o Node: vale no Electron e num servidor local.
 *
 * O motor mora em %LOCALAPPDATA%\CodeexMotor, uma pasta por versão, para todos os programas:
 *   autorizacao.txt        o papel assinado pelo servidor; quem confere é o motor, no começo de cada trabalho
 *   atual-<programa>.json  a versão que cada programa usa, e a anterior
 *   versoes/<versao>/      o motor inteiro
 *
 * Uma versão só passa a valer depois de baixada, conferida pela assinatura e de abrir neste computador dizendo que está
 * autorizada. Falhou qualquer coisa, continua a de antes. A que está trabalhando nunca é mexida.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const rodar = promisify(execFile);
const abrirGzip = promisify(zlib.gunzip);

const SERVIDOR = process.env.CODEEX_MOTOR_SERVIDOR || 'https://optmize-backend-production.up.railway.app';
/** Confere quem publicou o motor. A chave que assina só existe no computador que publica. */
const CHAVE_DE_PUBLICACAO = '43a4836ca42a3481d75867e172e52953c8cb1576ff5a2b7f5bbf8f8003cee030';
const EXES = { optmize: 'optmize-motor.exe', theoryrip: 'theoryrip.exe' };
const MINUTO = 60_000, HORA = 60 * MINUTO, DIA = 24 * HORA;
const TETO = 300 * 1024 * 1024;
const VERSAO = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;

const chavePublica = (hex) => crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(hex, 'hex').toString('base64url') }, format: 'jwk' });

/** Junta arquivos num pacote: [tamanho da lista][lista em JSON][conteúdos], comprimido. */
function empacotar(arquivos) {
  const lista = Buffer.from(JSON.stringify(arquivos.map(({ nome, bytes }) => ({ nome, tamanho: bytes.length }))));
  const cabeca = Buffer.alloc(4);
  cabeca.writeUInt32LE(lista.length);
  return zlib.gzipSync(Buffer.concat([cabeca, lista, ...arquivos.map((a) => a.bytes)]), { level: 9 });
}

async function desempacotar(pacote, pasta) {
  const b = await abrirGzip(pacote, { maxOutputLength: TETO });
  let em = 4 + b.readUInt32LE(0);
  const raiz = path.resolve(pasta) + path.sep;
  for (const { nome, tamanho } of JSON.parse(b.subarray(4, em).toString('utf8'))) {
    const para = path.resolve(pasta, nome);
    if (!para.startsWith(raiz) || /[:\0]/.test(nome) || !Number.isInteger(tamanho) || tamanho < 0 || em + tamanho > b.length) throw new Error('pacote do motor com defeito');
    fs.mkdirSync(path.dirname(para), { recursive: true });
    fs.writeFileSync(para, b.subarray(em, em + tamanho));
    em += tamanho;
  }
}

/** Grava inteiro ou não grava: queda de luz no meio não deixa arquivo pela metade. */
function gravar(arquivo, texto) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const parte = `${arquivo}.${process.pid}.parte`;
  fs.writeFileSync(parte, texto);
  fs.renameSync(parte, arquivo);
}

/**
 * programa: 'optmize' ou 'theoryrip'; versaoDoPrograma e nome: aparecem no painel; token(): a conta do Optmize, se houver;
 * quando(): este computador usa o motor?; base: a pasta no lugar de %LOCALAPPDATA%; avisar(texto): para o registro.
 */
function criarMotorCodeex({
  programa, versaoDoPrograma = '', nome = () => os.hostname(), token = () => undefined, quando = () => true,
  base = process.env.THEORYRIP_BASE || process.env.LOCALAPPDATA || os.tmpdir(), servidor = SERVIDOR, chave = CHAVE_DE_PUBLICACAO, avisar = () => {},
}) {
  const RAIZ = path.join(base, 'CodeexMotor');
  const VERSOES = path.join(RAIZ, 'versoes');
  const PAPEL = path.join(RAIZ, 'autorizacao.txt');
  const arquivoAtual = (p) => path.join(RAIZ, `atual-${p}.json`);
  const lerAtual = (p) => { try { const a = JSON.parse(fs.readFileSync(arquivoAtual(p), 'utf8')); return VERSAO.test(a.versao) ? a : null; } catch { return null; } };
  const pastaDe = (v) => path.join(VERSOES, v);
  const inteira = (v) => Object.values(EXES).every((e) => fs.existsSync(path.join(pastaDe(v), e)));

  let estado = null, ultimoContato = 0, ultimaTentativa = 0, emCurso = null, relogio = null, numero = null;

  /** A versão em uso: { versao, pasta, exe }. null: ainda vale a que veio no instalador. */
  function atual() {
    const a = lerAtual(programa);
    return a && inteira(a.versao) ? { versao: a.versao, pasta: pastaDe(a.versao), exe: path.join(pastaDe(a.versao), EXES[programa]) } : null;
  }

  /** O mesmo número que o motor calcula (crates/licenca). */
  async function maquina() {
    if (numero) return numero;
    const { stdout } = await rodar('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'], { windowsHide: true, timeout: 10_000 });
    const guid = /MachineGuid\s+REG_SZ\s+(\S+)/i.exec(stdout)?.[1];
    if (!guid) throw new Error('o Windows não informou o número deste computador');
    return (numero = crypto.createHash('sha256').update(`codeex-motor:${guid.toLowerCase()}`).digest('hex').slice(0, 32));
  }

  /** Até quando este programa pode usar o motor (ms). Só para saber a hora de renovar: quem decide é o motor. */
  function validade() {
    try {
      const p = JSON.parse(Buffer.from(fs.readFileSync(PAPEL, 'utf8').split('.')[1], 'base64url').toString('utf8'));
      return p.programas.includes(programa) ? p.expira * 1000 : 0;
    } catch { return 0; }
  }

  async function baixar(v) {
    const r = await fetch(v.url, { signal: AbortSignal.timeout(20 * MINUTO) });
    if (!r.ok) throw new Error(`o servidor respondeu ${r.status} ao baixar o motor`);
    const bytes = Buffer.from(await r.arrayBuffer());
    const sha = crypto.createHash('sha256').update(bytes).digest('hex');
    if (sha !== v.sha256 || !crypto.verify(null, Buffer.from(`CODEEX-MOTOR1\n${v.versao}\n${sha}`), chavePublica(chave), Buffer.from(v.assinatura, 'base64url'))) {
      throw new Error('o motor baixado não confere com a assinatura da CODEEX');
    }
    const parte = `${pastaDe(v.versao)}.${process.pid}.parte`;
    fs.rmSync(parte, { recursive: true, force: true });
    try {
      await desempacotar(bytes, parte);
      // Pasta de uma instalação estragada, ou outro programa que chegou antes.
      if (!inteira(v.versao)) { fs.rmSync(pastaDe(v.versao), { recursive: true, force: true }); fs.renameSync(parte, pastaDe(v.versao)); }
    } finally { fs.rmSync(parte, { recursive: true, force: true }); }
  }

  /** Abre a versão neste computador antes de ela valer. */
  async function provar(v) {
    const { stdout } = await rodar(path.join(pastaDe(v), EXES.optmize), ['licenca', programa], { windowsHide: true, timeout: 30_000, env: { ...process.env, THEORYRIP_BASE: base } });
    const { fim } = JSON.parse(stdout.trim().split('\n').pop());
    if (fim.versao !== v) throw new Error(`o pacote ${v} trouxe o motor ${fim.versao}`);
    if (fim.recusa) throw new Error(fim.recusa);
  }

  /** Apaga as versões que ninguém usa. A que está trabalhando não deixa mudar o nome da pasta, e por isso fica. */
  function limpar() {
    const uso = new Set(Object.keys(EXES).flatMap((p) => { const a = lerAtual(p); return a ? [a.versao, a.anterior] : []; }));
    for (const d of fs.readdirSync(VERSOES)) {
      const p = path.join(VERSOES, d);
      try {
        if (uso.has(d) || Date.now() - fs.statSync(p).mtimeMs < DIA) continue;
        const lixo = d.endsWith('.lixo') ? p : `${p}.lixo`;
        if (lixo !== p) fs.renameSync(p, lixo);
        fs.rmSync(lixo, { recursive: true, force: true });
      } catch { /* em uso: fica para a próxima */ }
    }
  }

  async function atualizar(v) {
    if (!v || !VERSAO.test(v.versao)) return;
    const antes = atual();
    if (antes?.versao === v.versao) return;
    if (!inteira(v.versao)) { if (!v.url) return; await baixar(v); }
    await provar(v.versao);
    gravar(arquivoAtual(programa), JSON.stringify({ versao: v.versao, anterior: antes?.versao ?? null, desde: new Date().toISOString() }));
    avisar(`motor ${v.versao} pronto${antes ? ` (antes, ${antes.versao})` : ''}`);
    limpar();
  }

  async function falar(prazo) {
    ultimaTentativa = Date.now();
    const r = await fetch(`${servidor}/motor/conferir`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(prazo),
      body: JSON.stringify({ maquina: await maquina(), nome: String(nome() || os.hostname()).slice(0, 120), programa, versaoDoPrograma: String(versaoDoPrograma).slice(0, 40), motor: atual()?.versao ?? null, token: token() || undefined }),
    });
    if (!r.ok) throw new Error(`o servidor do motor respondeu ${r.status}`);
    const d = await r.json();
    // Só uma resposta clara muda a licença: servidor fora do ar ou página de erro não tira o motor de ninguém.
    if (!['liberada', 'pendente', 'bloqueada'].includes(d.estado)) throw new Error('resposta do servidor do motor não entendida');
    if (typeof d.autorizacao === 'string') gravar(PAPEL, d.autorizacao);
    else fs.rmSync(PAPEL, { force: true });
    estado = d.estado;
    ultimoContato = Date.now();
    return d;
  }

  /** Fala com o servidor e, havendo versão nova, instala. Nunca lança. */
  function conferir() {
    return emCurso ??= falar(30_000).then((d) => atualizar(d.versao)).catch((e) => avisar(e.message)).finally(() => { emCurso = null; });
  }

  /** Antes de um trabalho: licença faltando ou no último dia é renovada na hora, sem esperar o relógio nem segurar por muito tempo. */
  async function renovar() {
    if (validade() - Date.now() > DIA || Date.now() - ultimaTentativa < MINUTO) return;
    await falar(8_000).catch((e) => avisar(e.message));
  }

  /** De hora em hora; enquanto não estiver liberado, a cada 5 minutos, para a liberação no painel chegar logo. */
  function iniciar() {
    if (relogio) return;
    const passo = () => { try { if (quando() && (estado !== 'liberada' || Date.now() - ultimoContato >= HORA)) void conferir(); } catch { /* tenta na próxima */ } };
    relogio = setInterval(passo, 5 * MINUTO);
    relogio.unref?.();
    setTimeout(passo, 5_000).unref?.();
  }

  return { iniciar, conferir, renovar, atual, maquina, RAIZ, situacao: () => ({ estado, versao: atual()?.versao ?? null, validade: validade() }) };
}

module.exports = { criarMotorCodeex, empacotar, desempacotar };
