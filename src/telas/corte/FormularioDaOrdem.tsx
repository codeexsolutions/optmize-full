/** A ordem de corte: o que cortar (cor × tamanho), de que molde, em que tecido e em que mesa. */
import { useState } from "react";
import type { MoldeNaLista, Ordem, OrdemParaGravar, Parametros, Tecido } from "../../api/corte";
import { corteApi } from "../../api/corte";
import { Botao } from "../../casca/Botao";
import { Modal } from "../../casca/Modal";
import { Campo, Escolha, mensagem, Numero, Texto } from "./campos";

const PADRAO: Parametros = { maxCamadas: 50, comprimentoDaMesa: 600, maxUnidades: 6, perdaDePonta: 2, folga: 0.2, sobraMaxima: 0, prioridade: "equilibrio" };

type Linha = { cor: string; quantidades: Record<string, number> };

export function FormularioDaOrdem({ ordem, sugestao, moldes, tecidos, aoFechar, aoGravar }: {
  ordem: Ordem | null; sugestao: string; moldes: MoldeNaLista[]; tecidos: Tecido[]; aoFechar: () => void; aoGravar: (o: Ordem) => void;
}) {
  const [d, setD] = useState<Omit<OrdemParaGravar, "grade">>(() => ({
    numero: ordem?.numero ?? sugestao, referencia: ordem?.referencia ?? "", cliente: ordem?.cliente ?? "", prazo: ordem?.prazo ?? "",
    observacoes: ordem?.observacoes ?? "", moldeId: ordem?.molde.id ?? moldes[0]?.id ?? 0, tecidoId: ordem?.tecido.id ?? tecidos[0]?.id ?? 0,
    parametros: ordem?.parametros ?? PADRAO,
  }));
  const [linhas, setLinhas] = useState<Linha[]>(() => {
    if (!ordem) return [{ cor: "", quantidades: {} }];
    return [...new Set(ordem.grade.map((l) => l.cor))].map((cor) => ({
      cor, quantidades: Object.fromEntries(ordem.grade.filter((l) => l.cor === cor).map((l) => [l.tamanho, l.quantidade])),
    }));
  });
  const [erro, setErro] = useState("");
  const [gravando, setGravando] = useState(false);
  const tamanhos = moldes.find((m) => m.id === d.moldeId)?.tamanhos ?? [];
  // O tecido fora de linha continua na ordem que já o usa.
  const escolhas = ordem && !tecidos.some((t) => t.id === ordem.tecido.id) ? [ordem.tecido, ...tecidos] : tecidos;
  const mudar = (m: Partial<typeof d>) => setD((a) => ({ ...a, ...m }));
  const p = (m: Partial<Parametros>) => setD((a) => ({ ...a, parametros: { ...a.parametros, ...m } }));
  const totalDa = (l: Linha) => tamanhos.reduce((s, t) => s + (l.quantidades[t] || 0), 0);

  const gravar = async () => {
    const usadas = linhas.filter((l) => totalDa(l) > 0);
    if (usadas.some((l) => !l.cor.trim())) return setErro("Dê um nome a cada cor da grade.");
    setGravando(true);
    try {
      aoGravar(await corteApi.gravarOrdem({
        ...d, grade: usadas.flatMap((l) => tamanhos.map((t) => ({ cor: l.cor.trim(), tamanho: t, quantidade: l.quantidades[t] || 0 }))),
      }, ordem?.id));
    } catch (e) { setErro(mensagem(e)); setGravando(false); }
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo={ordem ? `Editar ordem ${ordem.numero}` : "Nova ordem de corte"} largura={820}
      subtitulo={ordem?.plano ? "Mudar a grade, o molde, o tecido ou a mesa pede um plano novo." : undefined}
      rodape={<><Botao larguraCheia onClick={aoFechar}>Cancelar</Botao><Botao jeito="primario" larguraCheia disabled={gravando} onClick={() => void gravar()}>Salvar ordem</Botao></>}>
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-4 gap-3">
          <Campo rotulo="Número"><Texto value={d.numero} onChange={(e) => mudar({ numero: e.target.value })} /></Campo>
          <Campo rotulo="Referência"><Texto value={d.referencia} onChange={(e) => mudar({ referencia: e.target.value })} /></Campo>
          <Campo rotulo="Cliente"><Texto value={d.cliente} onChange={(e) => mudar({ cliente: e.target.value })} /></Campo>
          <Campo rotulo="Prazo"><input type="date" className="h-9 rounded-lg border border-linha bg-painel-suave px-2.5 text-[13px] text-tinta" value={d.prazo} onChange={(e) => mudar({ prazo: e.target.value })} /></Campo>
          <Campo rotulo="Modelagem" className="col-span-2"><Escolha value={d.moldeId} onChange={(e) => mudar({ moldeId: Number(e.target.value) })}>{moldes.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</Escolha></Campo>
          <Campo rotulo="Tecido" className="col-span-2"><Escolha value={d.tecidoId} onChange={(e) => mudar({ tecidoId: Number(e.target.value) })}>{escolhas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</Escolha></Campo>
        </div>

        <div>
          <h3 className="m-0 mb-2 text-[13px] text-tinta">Quantidades por cor e tamanho</h3>
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-1 text-[12px] text-tinta-fraca">
              <thead><tr><th className="text-left">Cor</th>{tamanhos.map((t) => <th key={t}>{t}</th>)}<th>Total</th><th /></tr></thead>
              <tbody>
                {linhas.map((l, i) => {
                  const trocar = (m: Partial<Linha>) => setLinhas((a) => a.map((x, k) => (k === i ? { ...x, ...m } : x)));
                  return (
                    <tr key={i}>
                      <td className="w-40"><Texto value={l.cor} placeholder="Preto" aria-label={`Cor ${i + 1}`} onChange={(e) => trocar({ cor: e.target.value })} /></td>
                      {tamanhos.map((t) => <td key={t} className="w-18"><Numero inteiro valor={l.quantidades[t] || 0} aria-label={`${l.cor || `Cor ${i + 1}`} ${t}`} aoMudar={(v) => trocar({ quantidades: { ...l.quantidades, [t]: v } })} /></td>)}
                      <td className="px-3 text-right font-mono text-tinta">{totalDa(l)}</td>
                      <td>{linhas.length > 1 && <button type="button" className="px-2 text-tinta-apagada hover:text-alerta" aria-label={`Tirar a cor ${l.cor || i + 1}`} onClick={() => setLinhas((a) => a.filter((_, k) => k !== i))}>×</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Botao tamanho="pequeno" jeito="fantasma" onClick={() => setLinhas((a) => [...a, { cor: "", quantidades: {} }])}>+ Cor</Botao>
        </div>

        <div>
          <h3 className="m-0 mb-2 text-[13px] text-tinta">Mesa e enfesto</h3>
          <div className="grid grid-cols-4 gap-3">
            <Campo rotulo="Comprimento da mesa (cm)"><Numero valor={d.parametros.comprimentoDaMesa} aoMudar={(v) => p({ comprimentoDaMesa: v })} /></Campo>
            <Campo rotulo="Máximo de camadas"><Numero inteiro valor={d.parametros.maxCamadas} aoMudar={(v) => p({ maxCamadas: v })} /></Campo>
            <Campo rotulo="Unidades por risco" dica="Quantas roupas inteiras, no máximo, num risco só"><Numero inteiro valor={d.parametros.maxUnidades} aoMudar={(v) => p({ maxUnidades: v })} /></Campo>
            <Campo rotulo="Perda em cada ponta (cm)"><Numero valor={d.parametros.perdaDePonta} aoMudar={(v) => p({ perdaDePonta: v })} /></Campo>
            <Campo rotulo="Folga entre peças (cm)"><Numero valor={d.parametros.folga} aoMudar={(v) => p({ folga: v })} /></Campo>
            <Campo rotulo="Sobra aceita por cor/tamanho" dica="Peças a mais que o plano pode cortar para economizar enfesto"><Numero inteiro valor={d.parametros.sobraMaxima} aoMudar={(v) => p({ sobraMaxima: v })} /></Campo>
            <Campo rotulo="O plano prefere" className="col-span-2">
              <Escolha value={d.parametros.prioridade} onChange={(e) => p({ prioridade: e.target.value as Parametros["prioridade"] })}>
                <option value="tecido">Gastar menos tecido</option><option value="equilibrio">Equilíbrio</option><option value="enfestos">Montar menos enfestos</option>
              </Escolha>
            </Campo>
          </div>
        </div>
        <Campo rotulo="Observações"><Texto value={d.observacoes} onChange={(e) => mudar({ observacoes: e.target.value })} /></Campo>
        {erro && <p className="m-0 text-[13px] text-alerta">{erro}</p>}
      </div>
    </Modal>
  );
}
