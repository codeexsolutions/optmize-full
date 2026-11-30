/**
 * ===========================================================================
 * PREPARAR — junta numa pasta só tudo que o app instalado precisa levar
 * ===========================================================================
 *
 * O Tauri embute o que estiver listado em `resources`. Em vez de listar
 * arquivo por arquivo (e esquecer um na próxima vez que o projeto crescer),
 * este script copia o servidor inteiro para `src-tauri/servidor/`, e o
 * `tauri.conf.json` leva essa pasta e mais nada.
 *
 * Vai junto o `node.exe` da máquina que está compilando: o app instalado não
 * pode depender de o cliente ter Node instalado. São ~80 MB, e é o preço de
 * manter o servidor Express e o better-sqlite3 como estão — reescrever o
 * backend em Rust custaria muito mais.
 *
 * O que NÃO vai: `dados.db`, `uploads/` e as pastas de backup. Esses são dados
 * de quem usa, e no app instalado moram na pasta de dados do usuário (ver
 * `caminhos.js`) — copiá-los para dentro do instalador entregaria os moldes de
 * uma máquina para outra.
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const RAIZ = path.join(__dirname, "..");
const DESTINO = path.join(RAIZ, "src-tauri", "servidor");
/*
 * O NODE EMBUTIDO TEM NOME PRÓPRIO (2026-11-29): `optimize-servidor.exe`, e
 * não `node.exe`. Um Node do programa que fica órfão (o programa caiu, a
 * instalação foi interrompida) segura a pasta `servidor\`, e o instalador não
 * consegue trocar os arquivos — no PC de uma cliente com Windows 11 foram três
 * reinícios até instalar. Com nome próprio, o instalador encerra ESTE processo
 * pelo nome (ver `ganchos.nsh`) sem tocar num Node que a pessoa use para outra
 * coisa. O nome tem de ser o mesmo em main.rs, compilar.js e ganchos.nsh.
 */
const NODE_EMBUTIDO = "optimize-servidor.exe";

/**
 * As pastas do projeto que vão para dentro do instalador.
 *
 * A cópia guarda a MESMA FORMA do repositório: `servidor/` continua sendo
 * `servidor/` lá dentro, com `dist/` e `estatico/` ao lado dela.
 * É o que permite ao `caminhos.js` achar as duas com um `..` só, sem precisar
 * saber se está rodando do projeto ou do programa instalado.
 *
 * Antes esta lista nomeava arquivo por arquivo do servidor, e ficava para
 * trás toda vez que o backend crescia (ver o aviso mais abaixo, sobre a tela
 * de Cor). Com o servidor inteiro numa pasta, a lista deixa de ser um lugar
 * onde se esquece de acrescentar coisas.
 */
const LEVAR = [
  // O backend inteiro: Express, SQLite e as rotas.
  "servidor",
  /*
   * Os motores, e SÓ eles, do lado do front.
   *
   * O servidor usa um deles: o `encaixeRede.mjs`, o vocabulário da rede que
   * pontua as receitas de encaixe. Ele é um arquivo só, e é compartilhado de
   * propósito — já houve duas cópias do mesmo vocabulário, uma para o
   * navegador e outra para o Node, e elas divergiram sem dar erro nenhum.
   *
   * Vai a pasta inteira e não o arquivo solto porque o dia em que o servidor
   * precisar de um segundo motor não pode ser um "Cannot find module" na
   * máquina de quem instalou. O `compilar.js` a apaga depois de embutir tudo
   * no bytecode, então ela não chega ao instalador em texto.
   */
  path.join("src", "motores"),
  "package.json",
  "dist",       // o painel, compilado pelo Vite
  "estatico",   // o sprite de ícones, o wasm do encaixe, as fontes e os vídeos
  "node_modules",
];

/**
 * O node_modules do better-sqlite3 traz o que sobrou de compilar o módulo
 * nativo: o `.obj` de cada arquivo do SQLite, mais o projeto do Visual Studio.
 * São ~250 MB que não servem para nada em execução — só o `.node` importa.
 */
const PODAR = [
  path.join("better-sqlite3", "build", "Release", "obj"),
  path.join("better-sqlite3", "build", "Release", "obj.target"),
  path.join("better-sqlite3", "build", "deps"),
  path.join("better-sqlite3", "deps"),
  path.join("better-sqlite3", "src"),
];

/**
 * O better-sqlite3 traz o binário pronto de todas as plataformas que ele
 * publica (`prebuilds/win32-x64.node`, `linux-x64.node`, `darwin-arm64`…).
 * O instalador é de uma plataforma só, então as outras são ~15 MB de peso
 * morto. Fica o desta máquina, que é a que o `lib/binding.js` vai procurar.
 */
function podarPrebuilds(pasta) {
  const prebuilds = path.join(pasta, "better-sqlite3", "prebuilds");
  if (!fs.existsSync(prebuilds)) return;
  const daqui = `${process.platform}-${process.arch}.node`;
  for (const arquivo of fs.readdirSync(prebuilds)) {
    if (arquivo !== daqui) fs.rmSync(path.join(prebuilds, arquivo), { force: true });
  }
}

/**
 * O mesmo peso morto do `podarPrebuilds`, e numa escala outra.
 *
 * O `onnxruntime-node` — quem roda as redes do Extrator (ver
 * `servidor/extrator-*.js`) — traz o runtime compilado para as três plataformas e
 * as duas arquiteturas de cada uma: 289 MB, em `bin/napi-v6/<sistema>/<arco>/`.
 * Fica o desta máquina. Os outros 244 MB são o runtime do ONNX para macOS e
 * Linux dentro de um instalador que só existe para Windows, e que sozinhos
 * pesam mais do que o resto do programa e o Node embutido somados.
 */
function podarOnnx(pasta) {
  const bin = path.join(pasta, "onnxruntime-node", "bin", "napi-v6");
  if (!fs.existsSync(bin)) return;

  for (const sistema of fs.readdirSync(bin)) {
    const dentro = path.join(bin, sistema);
    if (sistema !== process.platform) {
      fs.rmSync(dentro, { recursive: true, force: true });
      continue;
    }
    for (const arco of fs.readdirSync(dentro)) {
      if (arco !== process.arch) fs.rmSync(path.join(dentro, arco), { recursive: true, force: true });
    }
  }
}

/**
 * Quem sobrou na pasta e ninguém exige sai.
 *
 * As marcas do lock (ver `podarDesenvolvimento`) resolvem quase tudo, mas
 * erram para menos: um pacote pendurado só em ferramenta de desenvolver pode
 * chegar aqui marcado como `optional` e nada mais, e passa por produção.
 *
 * Então a última palavra não é a marca, é o alcance: partindo das
 * `dependencies` do package.json — que é o que o servidor pode exigir —, segue
 * o que cada pacote sobrevivente declara precisar. O que a caminhada não
 * alcançar não tem como aparecer num `require` em execução.
 *
 * As `peerDependencies` entram na caminhada. O `require` não distingue de onde
 * veio o pacote, e há biblioteca que exige o par dela em tempo de execução —
 * podá-lo seria um "Cannot find module" na máquina de quem instalou, que é o
 * defeito que este arquivo inteiro existe para não produzir.
 *
 * O que está aninhado (`archiver/node_modules/...`) não é olhado: ele vive
 * dentro do pai e vai embora com ele, se o pai for embora.
 */
/** As dependências de todo pacote aninhado em `pacote/node_modules`, a qualquer fundura. */
function exigidosPelosAninhados(pacote) {
  const exigidos = [];
  const aninhados = path.join(pacote, "node_modules");
  if (!fs.existsSync(aninhados)) return exigidos;

  const pastas = [];
  for (const item of fs.readdirSync(aninhados)) {
    if (item.startsWith(".")) continue;
    const caminho = path.join(aninhados, item);
    if (item.startsWith("@")) {
      for (const dentro of fs.readdirSync(caminho)) pastas.push(path.join(caminho, dentro));
    } else {
      pastas.push(caminho);
    }
  }
  for (const pasta of pastas) {
    try {
      const manifesto = JSON.parse(fs.readFileSync(path.join(pasta, "package.json"), "utf-8"));
      for (const grupo of ["dependencies", "optionalDependencies", "peerDependencies"]) {
        exigidos.push(...Object.keys(manifesto[grupo] || {}));
      }
    } catch {
      // sem package.json: não é pacote
    }
    exigidos.push(...exigidosPelosAninhados(pasta));
  }
  return exigidos;
}

function podarOrfaos(pasta) {
  const raizes = Object.keys(
    JSON.parse(fs.readFileSync(path.join(RAIZ, "package.json"), "utf-8")).dependencies || {},
  );

  const alcancados = new Set();
  const fila = [...raizes];

  while (fila.length > 0) {
    const nome = fila.pop();
    if (alcancados.has(nome)) continue;

    let manifesto;
    try {
      manifesto = JSON.parse(fs.readFileSync(path.join(pasta, nome, "package.json"), "utf-8"));
    } catch {
      continue; // já podado, ou aninhado noutro pacote: não há o que seguir
    }
    alcancados.add(nome);

    for (const grupo of ["dependencies", "optionalDependencies", "peerDependencies"]) {
      fila.push(...Object.keys(manifesto[grupo] || {}));
    }
    // O aninhado também exige coisas, e o que ele exige pode morar na raiz.
    // Foi o `safer-buffer`: só o `raw-body/node_modules/iconv-lite` o pede, a
    // caminhada não olhava ali, e a 1.3.439 saiu sem ele — o servidor não subia.
    fila.push(...exigidosPelosAninhados(path.join(pasta, nome)));
  }

  // A lista do disco: os pacotes soltos e os de dentro de cada escopo.
  const instalados = [];
  for (const item of fs.readdirSync(pasta)) {
    if (item.startsWith(".")) continue; // `.package-lock.json`, `.bin`, `.vite`
    if (!item.startsWith("@")) {
      instalados.push(item);
      continue;
    }
    for (const dentro of fs.readdirSync(path.join(pasta, item))) {
      instalados.push(`${item}/${dentro}`);
    }
  }

  for (const nome of instalados) {
    if (!alcancados.has(nome)) fs.rmSync(path.join(pasta, nome), { recursive: true, force: true });
  }
}

/**
 * O que só serve para desenvolver não entra no instalador.
 *
 * Quem decide o que é "só de desenvolver" é o package-lock.json: cada pacote
 * lá tem a marca `dev`, e ela vale para a árvore inteira. Isso importa mais
 * do que parece — olhar só os nomes do `devDependencies` deixa passar tudo
 * que vem pendurado neles: o Tailwind sozinho arrasta lightningcss, oxide e
 * jiti, 17 MB de ferramenta de compilar dentro do programa de quem usa.
 *
 * O que sobra depois da poda é uma pasta de escopo vazia (`@jridgewell/` sem
 * nada dentro); ela vai junto.
 *
 * SÃO DUAS MARCAS, E NÃO UMA. O npm escreve `dev` no pacote que só se alcança
 * pelo `devDependencies`, e `devOptional` no que se alcança por ali E é
 * opcional. Olhar só a primeira deixava passar a segunda: o `typescript` está
 * marcado `devOptional`, e com ele iam os 28 MB de `@typescript/` — o
 * compilador inteiro, em texto, dentro do programa de quem costura camisa.
 *
 * E as duas marcas juntas ainda não bastam. Os binários de plataforma do
 * TypeScript (`@typescript/typescript-linux-x64` e os outros dezenove) o npm
 * marca só como `optional`, sem nenhum "dev" — pendurados num pacote que É de
 * desenvolver. Pela marca deles, são de produção. Por isso, depois da poda das
 * marcas, vem a varredura de órfãos: quem não é alcançável a partir das
 * `dependencies` do package.json não tem como ser exigido em execução, e sai.
 */
function podarDesenvolvimento(pasta) {
  const lock = JSON.parse(fs.readFileSync(path.join(RAIZ, "package-lock.json"), "utf-8"));
  const prefixo = "node_modules/";

  for (const [caminho, info] of Object.entries(lock.packages || {})) {
    if (!(info.dev || info.devOptional) || !caminho.startsWith(prefixo)) continue;
    fs.rmSync(path.join(pasta, caminho.slice(prefixo.length)), { recursive: true, force: true });
  }

  podarOrfaos(pasta);

  for (const item of fs.readdirSync(pasta)) {
    const dentro = path.join(pasta, item);
    if (item.startsWith("@") && fs.statSync(dentro).isDirectory() && fs.readdirSync(dentro).length === 0) {
      fs.rmSync(dentro, { recursive: true, force: true });
    }
  }
}

function copiar(de, para) {
  fs.cpSync(de, para, { recursive: true, dereference: true });
}

function tamanho(alvo) {
  let total = 0;
  for (const item of fs.readdirSync(alvo, { withFileTypes: true })) {
    const caminho = path.join(alvo, item.name);
    total += item.isDirectory() ? tamanho(caminho) : fs.statSync(caminho).size;
  }
  return total;
}

function mb(bytes) {
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}

/**
 * O `node_modules` e o `node.exe` são 100 MB que quase nunca mudam, e este
 * script roda a cada `tauri build` e a cada `tauri dev`. Copiar tudo de novo
 * toda vez custava meio minuto por build, sempre para chegar ao mesmo
 * resultado — então os dois só são refeitos quando o que os define muda.
 */
function copiarSeMudou(de, para, referencia, forcar = false) {
  if (!forcar && fs.existsSync(para) && fs.statSync(para).mtimeMs >= fs.statSync(referencia).mtimeMs) {
    return false;
  }
  fs.rmSync(para, { recursive: true, force: true });
  copiar(de, para);
  return true;
}

/**
 * O `node.exe` do instalador tem que ser sempre o Node atual desta máquina:
 * quem atualiza o Node espera que o instalador saia com o Node novo.
 *
 * Data de arquivo não serve para decidir isso. A cópia nasce mais nova que o
 * original, então a comparação de `copiarSeMudou` dava sempre "já está em
 * dia" e o `node.exe` ficava congelado no Node de quando a pasta nasceu —
 * era assim que o instalador continuava saindo com Node 22 numa máquina que já
 * compilava com Node 24. Pior: o `node_modules` é reinstalado pelo Node novo,
 * e o binário nativo do better-sqlite3 é compilado contra a ABI dele; um
 * `node.exe` de outra versão ao lado é um "compiled against a different
 * Node.js version" esperando o cliente instalar.
 *
 * Quem responde agora é o próprio executável copiado: se a versão dele não é a
 * que está rodando este script, ele é refeito.
 */
function copiarNode(destino) {
  if (fs.existsSync(destino)) {
    let dentro = null;
    try {
      dentro = execFileSync(destino, ["-v"], { encoding: "utf-8" }).trim();
    } catch {
      dentro = null; // não abre ou não responde: vale como desatualizado.
    }
    if (dentro === process.version) return { versao: dentro, trocou: false };
    fs.rmSync(destino, { force: true });
  }
  fs.copyFileSync(process.execPath, destino);
  return { versao: process.version, trocou: true };
}

/**
 * A LISTA ACIMA É ESCRITA À MÃO, E POR ISSO ELA FICA PARA TRÁS.
 *
 * Aconteceu: a tela de Cor entrou no projeto, o `server.js` passou a exigir
 * `cor-api` (que exige `cor-icc`), e nenhum dos dois estava no `LEVAR`. O
 * programa rodava perfeitamente aqui, compilava sem uma queixa, gerava o
 * instalador — e quebrava no primeiro `require` da máquina do cliente, com um
 * "Cannot find module" numa janela que nem console tem. É o pior formato de
 * defeito que este projeto pode produzir: invisível para quem compila, fatal
 * para quem instala.
 *
 * Então a lista deixou de ser só uma lista. Depois de copiar, cada `require`
 * relativo dos arquivos do servidor é resolvido DENTRO da pasta que vai para o
 * instalador. Se algum não resolve, o empacotamento para aqui, com o nome do
 * arquivo que falta — e não lá na frente, no computador de quem comprou.
 *
 * A varredura desce nas subpastas do servidor, e não só na raiz. Ela nasceu
 * olhando apenas a raiz, quando todo o servidor cabia em dez arquivos soltos;
 * a central das impressoras trouxe uma pasta com 39 arquivos que se exigem
 * entre si, e um guard que não entrasse nela conferiria menos de um quarto
 * dos `require` do programa.
 *
 * O que fica de fora: `dist/` é código de navegador (entra por
 * `<script>` e `importScripts`, não por `require`), `node_modules` resolve
 * sozinho, e `estatico/` não tem código nenhum.
 */
const FORA_DA_CONFERENCIA = new Set(["node_modules", "dist", "estatico"]);

function conferirRequires(pasta, raiz = pasta) {
  const faltando = [];
  const resolve = (alvo) =>
    fs.existsSync(alvo) || fs.existsSync(`${alvo}.js`)
      || fs.existsSync(path.join(alvo, "index.js"));

  for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, item.name);

    if (item.isDirectory()) {
      if (!FORA_DA_CONFERENCIA.has(item.name)) faltando.push(...conferirRequires(caminho, raiz));
      continue;
    }
    if (!item.name.endsWith(".js")) continue;

    const texto = fs.readFileSync(caminho, "utf-8");
    for (const achado of texto.matchAll(/require\(\s*["'](\.[^"']+)["']\s*\)/g)) {
      const pedido = achado[1];
      if (!resolve(path.resolve(pasta, pedido))) {
        const onde = path.relative(raiz, caminho).replace(/\\/g, "/");
        faltando.push(`  ${onde} pede "${pedido}", que não foi para o instalador`);
      }
    }
  }
  return faltando;
}

const PESADOS = new Set(["node_modules"]);

for (const item of LEVAR) {
  if (!fs.existsSync(path.join(RAIZ, item))) {
    console.error(
      `preparar: falta "${item}" na raiz do projeto.` +
        (item === "dist" || item === "estatico" ? " Rode `npm run front` antes de empacotar." : ""),
    );
    process.exit(1);
  }
}

fs.mkdirSync(DESTINO, { recursive: true });

/*
 * O que a cópia guarda de builds anteriores e não faz mais parte da lista sai
 * agora. Sem isto, mudar a forma do projeto deixa entulho lá dentro — e
 * entulho de SERVIDOR é o pior tipo: o `compilar.js` só compila o que está na
 * lista de hoje, então um `server.js` de outra época iria para o instalador
 * em texto, comentado, que é justamente o que aquele script existe para
 * evitar.
 */
const FICAM = new Set([...LEVAR.map((item) => item.split(path.sep)[0]), NODE_EMBUTIDO]);
for (const item of fs.readdirSync(DESTINO)) {
  if (!FICAM.has(item)) fs.rmSync(path.join(DESTINO, item), { recursive: true, force: true });
}

// O que é leve vai inteiro, sempre: é o código que muda a cada build.
for (const item of LEVAR) {
  if (PESADOS.has(item)) continue;
  const para = path.join(DESTINO, item);
  fs.rmSync(para, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(para), { recursive: true });
  copiar(path.join(RAIZ, item), para);
}

/**
 * Cada pacote de `dependencies` sobreviveu à poda?
 *
 * O `conferirRequires` cuida dos `require("./...")`, que são arquivos nossos.
 * Este cuida do outro lado: os pacotes do npm. A poda decide o que é "só de
 * desenvolver" pelo `package-lock.json`, e o lock é escrito pelo `npm`. Editar
 * o `package.json` na mão move o pacote para produção lá e não move no lock —
 * e a poda, corretamente, apaga.
 *
 * ISSO JÁ ACONTECEU, e do jeito pior: o `bytenode` sumiu do instalável 1.0.19
 * e o programa não subia. Pior ainda, o teste feito NA PASTA DO PROJETO
 * passava, porque o `require` sobe os diretórios e achava o pacote no
 * `node_modules` do próprio projeto, um nível acima. Só extraindo o instalador
 * para outro lugar o erro aparecia.
 */
function conferirDependencias(pasta) {
  const declaradas = Object.keys(
    JSON.parse(fs.readFileSync(path.join(RAIZ, "package.json"), "utf-8")).dependencies || {},
  );
  return declaradas.filter((nome) => !fs.existsSync(path.join(pasta, "node_modules", nome)));
}

// Antes de seguir: o que foi copiado se sustenta sozinho? Ver `conferirRequires`.
const faltando = conferirRequires(DESTINO);
if (faltando.length > 0) {
  console.error("preparar: o servidor copiado não fecha as próprias dependências.");
  faltando.forEach((linha) => console.error(linha));
  console.error("Acrescente o(s) arquivo(s) à lista LEVAR, em empacotar/preparar.js.");
  process.exit(1);
}

// O Node da máquina que compila. `process.execPath` é o caminho do node.exe
// que está rodando este script — é ele que vai dentro do instalador.
const node = copiarNode(path.join(DESTINO, NODE_EMBUTIDO));
console.log(`node embutido: ${node.versao}`);

// O node_modules segue o package-lock.json: lock mais novo que a cópia quer
// dizer que as dependências mudaram. Trocar o Node embutido também obriga a
// recopiar: o binário nativo do better-sqlite3 é compilado contra a versão que
// rodou o `npm install`, e ele e o `node.exe` têm que sair casados.
const refeito = copiarSeMudou(
  path.join(RAIZ, "node_modules"),
  path.join(DESTINO, "node_modules"),
  path.join(RAIZ, "package-lock.json"),
  node.trocou,
);
if (refeito) {
  for (const sobra of PODAR) {
    fs.rmSync(path.join(DESTINO, "node_modules", sobra), { recursive: true, force: true });
  }
  podarPrebuilds(path.join(DESTINO, "node_modules"));
  podarOnnx(path.join(DESTINO, "node_modules"));
  podarDesenvolvimento(path.join(DESTINO, "node_modules"));
}

/*
 * NENHUM SCRIPT DE SHELL DENTRO DO INSTALADOR.
 *
 * O `node_modules/.bin` é o atalho que o npm cria para cada comando de pacote:
 * um `.ps1`, um `.cmd` e um sem extensão por ferramenta. O programa nunca os
 * usa — o servidor sobe com `node.exe servidor\server.js` — mas eles iam
 * dentro do instalador às dezenas, `puppeteer.ps1`, `extract-zip.ps1`,
 * `browsers.ps1` e companhia. Instalador sem assinatura que espalha script de
 * PowerShell na máquina é o retrato que o antivírus procura.
 *
 * Roda sempre, e não só quando o node_modules é recopiado: a cópia antiga em
 * `src-tauri/servidor` pode ter vindo de antes desta regra.
 */
const SCRIPTS = /\.(ps1|psm1|cmd|bat|vbs|vbe|js1|wsf|sh)$/i;

function tirarScripts(pasta) {
  for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) {
      if (item.name === ".bin") fs.rmSync(caminho, { recursive: true, force: true });
      else tirarScripts(caminho);
    } else if (SCRIPTS.test(item.name)) {
      fs.rmSync(caminho, { force: true });
    }
  }
}
tirarScripts(DESTINO);

// A poda tirou algum pacote que o programa precisa em execução?
const podados = conferirDependencias(DESTINO);
if (podados.length > 0) {
  console.error("preparar: a poda levou pacotes que estão em `dependencies`:");
  podados.forEach((nome) => console.error("  " + nome));
  console.error("O `package-lock.json` provavelmente ainda os marca como `dev`.");
  console.error("Rode `npm install` para o lock acompanhar o package.json.");
  process.exit(1);
}

console.log(`servidor preparado em src-tauri/servidor (${mb(tamanho(DESTINO))})`);

/*
 * A PROVA FINAL: O SERVIDOR EMPACOTADO SOBE?
 *
 * Tudo acima confere listas; nada aqui ligava o servidor de verdade. A 1.3.439
 * passou por todas as conferências e saiu sem o `safer-buffer` — o Node caía
 * na primeira linha, e quem atualizou ficou sem programa. Agora a pasta que
 * vai para o instalador é ligada, com o Node que vai junto e uma pasta de
 * dados descartável. Não atendeu: o lançamento para aqui.
 */
(async function provarQueSobe() {
  const os = require("os");
  const http = require("http");
  const { spawn } = require("child_process");

  const dados = fs.mkdtempSync(path.join(os.tmpdir(), "optmize-prova-"));
  // Roda numa CÓPIA fora do projeto. Dentro dele o Node sobe as pastas e acha
  // o `node_modules` do projeto: o pacote que falta no instalador aparece lá,
  // e a prova passa mentindo. Foi assim que a 1.3.439 passou.
  const isolado = fs.mkdtempSync(path.join(os.tmpdir(), "optmize-isolado-"));
  fs.cpSync(DESTINO, isolado, { recursive: true });
  const porta = 40000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env, PORT: String(porta), OPTIMIZE_DADOS: dados };
  const filho = spawn(path.join(isolado, NODE_EMBUTIDO), [path.join("servidor", "server.js")], {
    cwd: isolado, env, stdio: ["ignore", "ignore", "pipe"],
  });
  let erro = "";
  filho.stderr.on("data", (parte) => { erro += parte; });
  let morreu = false;
  filho.on("exit", () => { morreu = true; });

  const atende = () => new Promise((ok) => {
    http.get({ host: "127.0.0.1", port: porta, path: "/" }, (r) => { r.resume(); ok(true); })
      .on("error", () => ok(false));
  });

  const limite = Date.now() + 60_000;
  let subiu = false;
  while (Date.now() < limite && !morreu) {
    if (await atende()) { subiu = true; break; }
    await new Promise((r) => setTimeout(r, 300));
  }
  filho.kill();
  await new Promise((r) => setTimeout(r, 500));
  fs.rmSync(dados, { recursive: true, force: true });
  fs.rmSync(isolado, { recursive: true, force: true });

  if (!subiu) {
    console.error("preparar: o servidor empacotado NÃO SOBE. Nada de instalador.");
    console.error(erro.split("\n").slice(0, 12).join("\n"));
    process.exit(1);
  }
  console.log("prova: o servidor empacotado sobe e atende");
})();
