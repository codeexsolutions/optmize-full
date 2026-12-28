/** O cadastro de tecidos: o que o plano, o risco e o consumo precisam saber. */
import { useState } from "react";
import { corteApi, type Tecido, type TecidoParaGravar } from "../../api/corte";
import { Botao, BotaoDeIcone } from "../../casca/Botao";
import { useDialogo } from "../../casca/Dialogo";
import { Icone } from "../../casca/Icone";
import { Modal } from "../../casca/Modal";
import { Campo, Escolha, mensagem, n, Numero, Texto } from "./campos";

const NOVO: TecidoParaGravar = {
  nome: "", codigo: "", composicao: "", largura: 180, ourela: 1, gramatura: 160, precoMetro: 0,
  encolheComprimento: 0, encolheLargura: 0, giro: "180",
};

export function Tecidos({ tecidos, recarregar }: { tecidos: Tecido[]; recarregar: () => Promise<void> }) {
  const dialogo = useDialogo();
  const [aberto, setAberto] = useState<{ id?: number; t: TecidoParaGravar } | null>(null);
  const [erro, setErro] = useState("");
  const mudar = (m: Partial<TecidoParaGravar>) => setAberto((a) => a && { ...a, t: { ...a.t, ...m } });

  const gravar = async () => {
    if (!aberto) return;
    try {
      await corteApi.gravarTecido(aberto.t, aberto.id);
      setAberto(null);
      await recarregar();
    } catch (e) { setErro(mensagem(e)); }
  };
  const apagar = async (t: Tecido) => {
    if (!await dialogo.confirmar(`"${t.nome}" sai da lista. As ordens que já o usam continuam como estão.`, { titulo: "Tirar tecido", confirmar: "Tirar", perigoso: true })) return;
    try { await corteApi.apagarTecido(t.id); await recarregar(); } catch (e) { await dialogo.avisar(mensagem(e), { perigoso: true }); }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="m-0 font-titulo text-lg text-tinta">Tecidos</h2>
        <Botao jeito="primario" tamanho="pequeno" onClick={() => { setErro(""); setAberto({ t: NOVO }); }}>Novo tecido</Botao>
      </div>
      {tecidos.length === 0 ? (
        <p className="text-[13px] text-tinta-apagada">Nenhum tecido ainda. A largura e a gramatura daqui entram em todo cálculo de consumo.</p>
      ) : (
        <table className="w-full border-collapse text-left text-[13px] text-tinta">
          <thead className="text-[11.5px] text-tinta-apagada">
            <tr>{["Tecido", "Largura útil", "Gramatura", "Preço/m", "Encolhe", "Giro", ""].map((c, i) => <th key={i} className="border-b border-linha px-2 py-2">{c}</th>)}</tr>
          </thead>
          <tbody>
            {tecidos.map((t) => (
              <tr key={t.id} className="hover:bg-[var(--surface-hover)]">
                <td className="border-b border-linha-suave px-2 py-2">{t.nome}{t.codigo && <span className="ml-2 text-tinta-apagada">{t.codigo}</span>}</td>
                <td className="border-b border-linha-suave px-2 font-mono">{n(t.larguraUtil, 1)} cm</td>
                <td className="border-b border-linha-suave px-2 font-mono">{t.gramatura ? `${n(t.gramatura, 0)} g/m²` : "—"}</td>
                <td className="border-b border-linha-suave px-2 font-mono">{t.precoMetro ? `R$ ${n(t.precoMetro)}` : "—"}</td>
                <td className="border-b border-linha-suave px-2 font-mono">{t.encolheComprimento || t.encolheLargura ? `${n(t.encolheComprimento, 1)}% × ${n(t.encolheLargura, 1)}%` : "—"}</td>
                <td className="border-b border-linha-suave px-2">{t.giro === "fixa" ? "Um sentido só" : "Vira 180°"}</td>
                <td className="border-b border-linha-suave px-2 text-right whitespace-nowrap">
                  <BotaoDeIcone title={`Editar ${t.nome}`} className="inline-grid" onClick={() => {
                    setErro("");
                    const { id, larguraUtil: _u, ativo: _a, ...resto } = t;
                    setAberto({ id, t: resto });
                  }}><Icone referencia="icones.svg#pencil" className="size-4" /></BotaoDeIcone>
                  <BotaoDeIcone title={`Tirar ${t.nome}`} perigoso className="inline-grid" onClick={() => void apagar(t)}><Icone referencia="icones.svg#trash-2" className="size-4" /></BotaoDeIcone>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Modal aberto={!!aberto} aoFechar={() => setAberto(null)} titulo={aberto?.id ? "Editar tecido" : "Novo tecido"} largura={520}
        rodape={<><Botao larguraCheia onClick={() => setAberto(null)}>Cancelar</Botao><Botao jeito="primario" larguraCheia onClick={() => void gravar()}>Salvar</Botao></>}>
        {aberto && (
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Nome" className="col-span-2"><Texto autoFocus value={aberto.t.nome} onChange={(e) => mudar({ nome: e.target.value })} /></Campo>
            <Campo rotulo="Código"><Texto value={aberto.t.codigo ?? ""} onChange={(e) => mudar({ codigo: e.target.value })} /></Campo>
            <Campo rotulo="Composição"><Texto value={aberto.t.composicao ?? ""} onChange={(e) => mudar({ composicao: e.target.value })} /></Campo>
            <Campo rotulo="Largura total (cm)" dica="Tecido aberto, de ourela a ourela"><Numero valor={aberto.t.largura} aoMudar={(v) => mudar({ largura: v })} /></Campo>
            <Campo rotulo="Ourela de cada lado (cm)"><Numero valor={aberto.t.ourela} aoMudar={(v) => mudar({ ourela: v })} /></Campo>
            <Campo rotulo="Gramatura (g/m²)"><Numero valor={aberto.t.gramatura} aoMudar={(v) => mudar({ gramatura: v })} /></Campo>
            <Campo rotulo="Preço por metro (R$)"><Numero valor={aberto.t.precoMetro} aoMudar={(v) => mudar({ precoMetro: v })} /></Campo>
            <Campo rotulo="Encolhe no comprimento (%)" dica="A peça é cortada maior para chegar certa depois"><Numero valor={aberto.t.encolheComprimento} aoMudar={(v) => mudar({ encolheComprimento: v })} /></Campo>
            <Campo rotulo="Encolhe na largura (%)"><Numero valor={aberto.t.encolheLargura} aoMudar={(v) => mudar({ encolheLargura: v })} /></Campo>
            <Campo rotulo="As peças podem virar?" className="col-span-2">
              <Escolha value={aberto.t.giro} onChange={(e) => mudar({ giro: e.target.value as "180" | "fixa" })}>
                <option value="180">Viram 180°, no mesmo fio</option>
                <option value="fixa">Não: pelo, brilho ou estampa com direção</option>
              </Escolha>
            </Campo>
            {erro && <p className="col-span-2 m-0 text-[13px] text-alerta">{erro}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
