#!/usr/bin/env node
/**
 * ===========================================================================
 * LOJA — o pacote MSIX para a Microsoft Store
 * ===========================================================================
 *
 *     npm run build:app     (compila, como sempre)
 *     npm run build:loja    (embrulha o que acabou de ser compilado)
 *
 * POR QUE EXISTE. O Defender marcou o `optimize.exe` como
 * `Trojan:Win32/Bearfoos.B!ml` — palpite do modelo dele sobre um executável
 * sem assinatura e com hash novo a cada lançamento — e pôs em quarentena o
 * programa, os atalhos e o registro de instalado. Na Store a Microsoft assina
 * o pacote com o certificado dela, sem custo. Ver docs/LOJA-WINDOWS.md.
 *
 * O CONTEÚDO É O MESMO DO INSTALADOR: o `optimize.exe` e a pasta `servidor/`.
 * O programa percebe sozinho que veio da loja (`veio_da_loja`, em main.rs) e
 * desliga o atualizador próprio.
 *
 * O PACOTE SAI SEM ASSINATURA de propósito: quem assina é a Store, depois de
 * aprovar. Por isso ele não instala com dois cliques — serve para enviar.
 *
 * A IDENTIDADE vem do Partner Center (Identidade do produto) e tem de bater
 * letra por letra, senão o envio é recusado:
 *
 *     LOJA_IDENTIDADE   Package/Identity/Name
 *     LOJA_EDITOR       Package/Identity/Publisher   (CN=...)
 *     LOJA_EDITOR_NOME  Package/Properties/PublisherDisplayName
 *     LOJA_NOME         o nome reservado (padrão: CodeEx Optmize)
 */

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const RAIZ = path.resolve(__dirname, "..");
const TAURI = path.join(RAIZ, "src-tauri");
const ALVO = path.join(TAURI, "target", "release");
/** A pasta do programa que o `npm run build:app` (empacotar/electron.js) deixa pronta. */
const PROGRAMA = path.join(TAURI, "target", "electron", "saida", "win-unpacked");
const SAIDA = path.join(ALVO, "bundle", "msix");
const ICONES = ["StoreLogo.png", "Square44x44Logo.png", "Square150x150Logo.png"];

function morrer(mensagem) {
  console.error(`\n  ${mensagem}\n`);
  process.exit(1);
}

function xml(texto) {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** O `makeappx.exe` do SDK do Windows mais novo desta máquina, ou o de `MAKEAPPX`. */
function acharMakeappx() {
  if (process.env.MAKEAPPX) return process.env.MAKEAPPX;
  const kits = path.join(process.env["ProgramFiles(x86)"] || "", "Windows Kits", "10", "bin");
  const versoes = fs.existsSync(kits) ? fs.readdirSync(kits) : [];
  return versoes
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    .map((versao) => path.join(kits, versao, "x64", "makeappx.exe"))
    .find((caminho) => fs.existsSync(caminho));
}

function manifesto({ identidade, editor, editorNome, nome, versao }) {
  return `<?xml version="1.0" encoding="utf-8"?>
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:desktop6="http://schemas.microsoft.com/appx/manifest/desktop/windows10/6"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap desktop6 rescap">
  <Identity Name="${xml(identidade)}" Publisher="${xml(editor)}" Version="${versao}.0" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>${xml(nome)}</DisplayName>
    <PublisherDisplayName>${xml(editorNome)}</PublisherDisplayName>
    <Logo>icons\\StoreLogo.png</Logo>
    <!--
      Os moldes ficam na pasta de dados de sempre, a mesma do instalador .exe.
      Sem isto o Windows desvia o que for criado para uma pasta do pacote, e
      desinstalar o programa apagaria os moldes junto.
    -->
    <desktop6:FileSystemWriteVirtualization>disabled</desktop6:FileSystemWriteVirtualization>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources>
    <Resource Language="pt-BR" />
  </Resources>
  <Applications>
    <Application Id="Optmize" Executable="optimize.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements
        DisplayName="${xml(nome)}"
        Description="Encaixe das peças no tecido."
        BackgroundColor="#0b0b0c"
        Square150x150Logo="icons\\Square150x150Logo.png"
        Square44x44Logo="icons\\Square44x44Logo.png" />
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
    <rescap:Capability Name="unvirtualizedResources" />
  </Capabilities>
</Package>
`;
}

function main() {
  const { LOJA_IDENTIDADE, LOJA_EDITOR, LOJA_EDITOR_NOME, LOJA_NOME } = process.env;
  if (!LOJA_IDENTIDADE || !LOJA_EDITOR || !LOJA_EDITOR_NOME) {
    morrer(
      "Faltam LOJA_IDENTIDADE, LOJA_EDITOR ou LOJA_EDITOR_NOME.\n" +
        "  Estão no Partner Center, em Identidade do produto (ver docs/LOJA-WINDOWS.md).",
    );
  }

  const versao = JSON.parse(fs.readFileSync(path.join(TAURI, "tauri.conf.json"), "utf8")).version;
  if (!/^[1-9]\d*\.\d+\.\d+$/.test(versao)) morrer(`A Store não aceita a versão ${versao}: use X.Y.Z.`);

  const exe = path.join(PROGRAMA, "optimize.exe");
  const servidor = path.join(PROGRAMA, "resources", "servidor");
  const manifestoDeIntegridade = path.join(TAURI, "integridade.txt");
  if (!fs.existsSync(exe) || !fs.existsSync(path.join(servidor, "servidor", "servidor.jsc"))) {
    morrer("Não há programa compilado. Rode `npm run build:app` antes.");
  }
  // O exe leva dentro dele a impressão digital do `servidor/`. Um exe mais
  // velho que ela é de outro build, e o pacote sairia recusando abrir.
  if (fs.statSync(exe).mtimeMs < fs.statSync(manifestoDeIntegridade).mtimeMs) {
    morrer("O optimize.exe é mais velho que a pasta servidor/. Rode `npm run build:app` de novo.");
  }

  const makeappx = acharMakeappx();
  if (!makeappx) {
    morrer(
      "Não achei o makeappx.exe. Instale o SDK do Windows, ou aponte MAKEAPPX para ele.\n" +
        "  No GitHub ele já vem instalado.",
    );
  }

  const pasta = path.join(SAIDA, "conteudo");
  fs.rmSync(pasta, { recursive: true, force: true });
  fs.mkdirSync(path.join(pasta, "icons"), { recursive: true });
  fs.cpSync(PROGRAMA, pasta, { recursive: true });
  for (const icone of ICONES) {
    fs.copyFileSync(path.join(TAURI, "icons", icone), path.join(pasta, "icons", icone));
  }
  fs.writeFileSync(
    path.join(pasta, "AppxManifest.xml"),
    manifesto({
      identidade: LOJA_IDENTIDADE,
      editor: LOJA_EDITOR,
      editorNome: LOJA_EDITOR_NOME,
      nome: LOJA_NOME || "CodeEx Optmize",
      versao,
    }),
  );

  const pacote = path.join(SAIDA, `Optimize_${versao}_x64.msix`);
  const r = spawnSync(makeappx, ["pack", "/o", "/h", "SHA256", "/d", pasta, "/p", pacote], {
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
  if (r.status !== 0) {
    const saida = `${r.stdout || ""}${r.stderr || ""}${r.error || ""}`;
    morrer(`O makeappx recusou o pacote:\n${saida.split("\n").slice(-15).join("\n")}`);
  }
  fs.rmSync(pasta, { recursive: true, force: true });

  const mb = (fs.statSync(pacote).size / 1024 / 1024).toFixed(1);
  console.log(`\n  Pacote da Store: ${pacote} (${mb} MB)\n`);
}

main();
