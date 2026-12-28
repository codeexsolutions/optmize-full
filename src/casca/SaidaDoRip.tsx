/**
 * A SAÍDA DO RIP, no rodapé do Encaixe, ao lado do Exportar: para que máquina o
 * arquivo sai (a do padrão de trabalho) e em que pasta ele é salvo.
 */

import { useEffect, useState } from "react";
import { Icone } from "./Icone";
import { comMaquina, padraoAtual, useSaidaDoRip } from "../estado/saidaDoRip";

export function SaidaDoRip() {
  const { catalogo, carregar, salvar, escolherPasta } = useSaidaDoRip();
  const padrao = useSaidaDoRip(padraoAtual);
  const [falha, setFalha] = useState<string | null>(null);
  useEffect(() => { void carregar(); }, [carregar]);

  const pasta = catalogo?.pasta ?? "";
  const nomeDaPasta = pasta.split(/[\\/]/).filter(Boolean).at(-1) ?? "Pasta de saída";

  return (
    <div className="saida-do-rip">
      {falha && <span className="saida-recado" role="status" title={falha}>{falha}</span>}
      <select
        className="seletor-campo"
        aria-label="Saída do RIP"
        title="Saída do RIP: a máquina do padrão de trabalho"
        value={padrao.modo}
        disabled={!catalogo}
        onChange={(e) => salvar(comMaquina(padrao, { modo: e.target.value }))}
      >
        {catalogo?.modos.map((m) => <option key={m.id} value={m.id}>{`${m.nome} (.${m.extensao})`}</option>)}
      </select>
      <button
        type="button"
        className="seletor-campo"
        title={`Pasta de saída: ${pasta}\nClique para trocar`}
        aria-label={`Pasta de saída: ${pasta}. Trocar`}
        disabled={!catalogo}
        onClick={() => { setFalha(null); escolherPasta().catch((e: Error) => setFalha(e.message)); }}
      >
        <Icone referencia="icones.svg#folder-open" className="size-[16px] flex-none" />
        <span>{nomeDaPasta}</span>
      </button>
    </div>
  );
}
