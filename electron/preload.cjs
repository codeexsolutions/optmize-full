/**
 * A ponte entre a página e a janela.
 *
 * As telas (`src/casca/BarraDaJanela.tsx`, `empacotar/janela/lancador.html`)
 * falam com a janela por `__TAURI_INTERNALS__.invoke`. A ponte mantém esse nome
 * para a MESMA tela servir às duas cascas enquanto a do Tauri existir. Só os
 * comandos da lista passam, e o `main.cjs` confere de que janela vieram.
 */
const { contextBridge, ipcRenderer } = require("electron");

const COMANDOS = new Set([
  "plugin:window|minimize", "plugin:window|toggle_maximize", "plugin:window|is_maximized",
  "plugin:window|close", "escolher_pasta", "escolher_onde_salvar",
]);

contextBridge.exposeInMainWorld("__TAURI_INTERNALS__", {
  invoke: (comando, dados) => {
    // Arrastar é do CSS no Electron (`app-region`, posto pelo main.cjs).
    if (comando === "plugin:window|start_dragging") return Promise.resolve();
    if (!COMANDOS.has(comando)) return Promise.reject(new Error(`comando desconhecido: ${comando}`));
    return ipcRenderer.invoke("casca", comando, dados);
  },
});
