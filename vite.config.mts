/**
 * ===========================================================================
 * VITE — o build da tela nova
 * ===========================================================================
 *
 * Este arquivo existe para que o Tauri não precise saber que o front mudou.
 * O instalador continua fazendo o que sempre fez: sobe o `server.js` com o
 * `node.exe` embutido e abre uma janela nele. O que o Vite faz é gerar HTML,
 * CSS e JS estáticos em `dist/`, que o Express serve como servia o `public/`.
 * Nenhuma linha do `tauri.conf.json` muda por causa do React.
 *
 * Três decisões que este arquivo carrega:
 *
 * - `base: "/"` — o painel é servido na raiz. Durante a migração ele morou em
 *   `/app`, para conviver com a tela antiga em `/`; quando o `public/` saiu, a
 *   raiz voltou a ser dele. O `server.js` ainda responde a `/app`, com um
 *   redirecionamento, por causa dos links antigos.
 * - `publicDir: "estatico"` — e não o `public/` que o Vite usaria por padrão,
 *   porque durante a migração esse nome já era da tela antiga. O nome ficou:
 *   os arquivos servidos como estão (o sprite de ícones, o `encaixe.wasm`, as
 *   fontes e os vídeos) moram em `estatico/`.
 *
 * A extensão é `.mts` e não `.ts` de propósito: o `package.json` declara o
 * projeto como CommonJS, porque o servidor Express é CommonJS e continua
 * sendo. O `.mts` diz ao Node que ESTE arquivo é módulo, sem obrigar o resto
 * do projeto a virar módulo junto.
 *
 * - `proxy` — em desenvolvimento o Vite atende em 5173 e o Express em 8000.
 *   O proxy faz `/api` e `/uploads` chegarem no Express, então o código da
 *   tela chama sempre caminho relativo e não sabe em que porta está rodando.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

const { carimboDoFonte } = createRequire(import.meta.url)("./empacotar/carimbo.cjs");

/*
  O CARIMBO. O build grava em `dist/carimbo.json` o hash do fonte de que saiu,
  e a `bancada:tela` se recusa a conferir um `dist/` de outro fonte. Ver
  `empacotar/carimbo.cjs`.
*/
function carimbo(): Plugin {
  return {
    name: "carimbo-do-fonte",
    apply: "build",
    generateBundle() {
      const fonte = carimboDoFonte(fileURLToPath(new URL(".", import.meta.url)));
      this.emitFile({ type: "asset", fileName: "carimbo.json", source: `${JSON.stringify({ fonte })}\n` });
    },
  };
}

/*
  A MESA DO ENCAIXE RECARREGA INTEIRA. O controlador (`src/producao/`) pega os
  botões e campos da tela por `getElementById` UMA vez, quando monta. O Fast
  Refresh do React, ao trocar `Encaixe.tsx`, desenha botões NOVOS no lugar dos
  antigos — e o controlador continua ouvindo os antigos, que já saíram da
  página: o Optmizar e a lixeira param de responder até um F5. Para estes
  arquivos, então, o dev recarrega a página toda em vez de remendar.
*/
function recarregarAMesa(): Plugin {
  const daMesa = /[\\/]src[\\/](producao[\\/]|telas[\\/]Encaixe\.tsx$)/;
  return {
    name: "recarregar-a-mesa",
    apply: "serve",
    hotUpdate({ file }) {
      if (this.environment.name !== "client" || !daMesa.test(file)) return;
      this.environment.hot.send({ type: "full-reload" });
      return [];
    },
  };
}

export default defineConfig({
  /*
    A VERSÃO, para a tela Sobre.

    Sai do `package.json` na compilação e vira um texto fixo dentro do pacote.
    Pedi-la ao servidor em execução seria mais uma rota e mais uma espera para
    mostrar um número que não muda enquanto o programa está aberto — e que, no
    app instalado, É a versão do pacote que está rodando.
  */
  define: {
    __VERSAO__: JSON.stringify(
      JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version,
    ),
  },
  base: "/",
  publicDir: "estatico",
  plugins: [react(), tailwind(), carimbo(), recarregarAMesa()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    /*
      O `estatico/` NÃO É COPIADO PARA O `dist/`.

      O `server.js` já serve o `estatico/` direto, antes do `dist/`, e o
      instalador leva as duas pastas. Com a cópia, cada vídeo do Como usar, o
      sprite e o wasm iam duas vezes para dentro do instalador. Em
      desenvolvimento nada muda: o Vite continua servindo o `publicDir`.
    */
    copyPublicDir: false,
  },
  server: {
    port: 5173,
    // O observador do Vite tropeça nos arquivos que o servidor mantém abertos
    // (EBUSY) e derruba o dev inteiro. Nada aqui é código da tela: são dados
    // de execução, todos fora do Git pelo mesmo motivo.
    watch: {
      ignored: [
        "**/uploads/**",
        "**/exportado/**",
        "**/dados.db*",
      ],
    },
    proxy: {
      // 127.0.0.1, e não localhost: o servidor escuta só no IPv4, e o
      // localhost do Node pode resolver para o ::1 primeiro.
      "/api": "http://127.0.0.1:8000",
      "/uploads": "http://127.0.0.1:8000",
    },
  },
});
