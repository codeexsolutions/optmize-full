/**
 * O PADRÃO DE TRABALHO, no meio da barra da janela: a lista dos padrões e o "…",
 * que abre a janela de criar e mudar.
 */

import { useEffect, useState } from "react";
import { Icone } from "./Icone";
import { JanelaDoPadrao } from "./JanelaDoPadrao";
import { padraoAtual, useSaidaDoRip } from "../estado/saidaDoRip";

function PadraoDeTrabalho({ aberta, aoAbrir }: { aberta: boolean; aoAbrir: () => void }) {
  const { padroes, catalogo, carregar, escolher } = useSaidaDoRip();
  const padrao = useSaidaDoRip(padraoAtual);
  useEffect(() => { void carregar(); }, [carregar]);

  const maquina = catalogo?.modos.find((m) => m.id === padrao.modo)?.nome;
  const perfil = catalogo?.perfis.find((p) => p.caminho === padrao.icc)?.nome ?? "sem perfil de cor";

  return (
    // Dentro dele o mouse escolhe; não arrasta a janela.
    <div className="padrao-de-trabalho" onMouseDown={(e) => e.stopPropagation()}>
      <label className="padrao-rotulo" htmlFor="padrao-de-trabalho">Padrão de trabalho</label>
      <div className="padrao-linha">
        <select
          id="padrao-de-trabalho"
          className="seletor-campo"
          value={padrao.id}
          title={[padrao.nome, maquina, perfil].filter(Boolean).join(" · ")}
          onChange={(e) => escolher(e.target.value)}
        >
          {padroes.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
        <button type="button" className="seletor-campo padrao-mais" title="Adicionar ou mudar padrões de trabalho" aria-label="Adicionar ou mudar padrões de trabalho" aria-haspopup="dialog" aria-expanded={aberta} onClick={aoAbrir}>
          <Icone referencia="icones.svg#ellipsis" className="size-[16px]" />
        </button>
      </div>
    </div>
  );
}

/** A janela mora fora da barra, que é baixa e arrasta o programa. */
export function usePadraoDeTrabalho() {
  const [aberta, setAberta] = useState(false);
  return {
    seletor: <PadraoDeTrabalho aberta={aberta} aoAbrir={() => setAberta(!aberta)} />,
    janela: aberta ? <JanelaDoPadrao aoFechar={() => setAberta(false)} /> : null,
  };
}
