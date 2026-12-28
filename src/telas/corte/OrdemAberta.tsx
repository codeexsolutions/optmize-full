/** Uma ordem: a grade, o plano de enfesto, o risco de cada enfesto e o que foi cortado. */
import { useEffect, useRef, useState } from "react";
import { corteApi, type Enfesto, type Ordem, type Posicao } from "../../api/corte";
import { Botao } from "../../casca/Botao";
import { useDialogo } from "../../casca/Dialogo";
import { Modal } from "../../casca/Modal";
import { riscoParaDXF, riscoParaPLT } from "../../motores/corteExportar";
import { calcularRisco, consumo, planejar, somar } from "./calcular";
import { Campo, Escolha, mensagem, n, Numero, Texto } from "./campos";
import { VisorDoRisco } from "./VisorDoRisco";

function baixar(conteudo: BlobPart, nome: string) {
  const url = URL.createObjectURL(new Blob([conteudo]));
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
const lista = (o: Record<string, number>, f: (k: string, v: number) => string) => Object.entries(o).map(([k, v]) => f(k, v)).join(", ");

export function OrdemAberta({ ordem, aoMudar, aoEditar, aoApagar }: { ordem: Ordem; aoMudar: (o: Ordem) => void; aoEditar: () => void; aoApagar: () => void }) {
  const dialogo = useDialogo();
  const [fazendo, setFazendo] = useState<{ enfesto: number | null; texto: string } | null>(null);
  const [tempo, setTempo] = useState(20);
  const [aberto, setAberto] = useState<number | null>(null);
  const [apontando, setApontando] = useState<{ e: Enfesto; camadas: Record<string, number>; metros: number; responsavel: string; observacoes: string; erro: string } | null>(null);
  const parar = useRef(false);
  const vivo = useRef(true);
  // Trocar de ordem ou de tela no meio do cálculo para o motor.
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; parar.current = true; }; }, []);

  const { plano } = ordem;
  const cortou = plano?.enfestos.some((e) => e.apontamento) ?? false;
  const avisar = (e: unknown) => (vivo.current ? dialogo.avisar(mensagem(e), { perigoso: true }) : undefined);

  const fazerPlano = async () => {
    setFazendo({ enfesto: null, texto: "Montando o plano…" });
    try {
      const { pecas } = await corteApi.molde(ordem.molde.id);
      const nova = await corteApi.gravarPlano(ordem.id, await planejar(ordem, pecas));
      if (vivo.current) { setAberto(null); aoMudar(nova); }
    } catch (e) { await avisar(e); } finally { if (vivo.current) setFazendo(null); }
  };

  const riscar = async (enfestos: Enfesto[]) => {
    if (!plano) return;
    parar.current = false;
    try {
      const { pecas } = await corteApi.molde(ordem.molde.id);
      for (const e of enfestos) {
        if (parar.current) break;
        const inicio = Date.now();
        let melhor: number | null = null;
        const mostrar = () => vivo.current && setFazendo({ enfesto: e.id, texto: `Enfesto ${e.numero}: ${Math.round((Date.now() - inicio) / 1000)} s${melhor ? `, ${n(melhor / 100)} m` : ""}` });
        mostrar();
        const relogio = setInterval(mostrar, 500);
        try {
          const r = await calcularRisco(plano, e, pecas, { tempoMs: tempo * 1000, deveParar: () => parar.current, aoProgredir: (v) => { if (v) melhor = v; } });
          if (!vivo.current) return;
          // O risco novo só entra no lugar do que existe se for mais curto.
          const comprimento = Math.max(...r.posicoes.map((p) => p.y + r.pecas[p.peca]!.altura));
          if (e.risco && comprimento >= e.risco.comprimento - 0.01) {
            await dialogo.avisar(`O cálculo novo deu ${n(comprimento / 100)} m, e o risco guardado tem ${n(e.risco.comprimento / 100)} m. Fica o guardado.`);
          } else {
            aoMudar(await corteApi.gravarRisco(e.id, { origem: "encaixe", ...r }));
          }
        } finally { clearInterval(relogio); }
      }
    } catch (e) { await avisar(e); } finally { if (vivo.current) setFazendo(null); }
  };

  const salvarMao = async (e: Enfesto, posicoes: Posicao[]) => {
    try { aoMudar(await corteApi.gravarRisco(e.id, { origem: "manual", pecas: e.risco!.pecas, posicoes })); } catch (x) { await avisar(x); }
  };

  const apontar = async () => {
    if (!apontando) return;
    const { e, erro: _erro, ...a } = apontando;
    try { const nova = await corteApi.apontar(e.id, a); setApontando(null); aoMudar(nova); }
    catch (x) { setApontando({ ...apontando, erro: mensagem(x) }); }
  };

  const relatorio = async () => {
    try {
      const r = await fetch(`/api/corte/ordens/${ordem.id}/relatorio.pdf`);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Não consegui montar o relatório.");
      baixar(await r.arrayBuffer(), `corte-${ordem.numero}.pdf`);
    } catch (e) { await avisar(e); }
  };
  const exportar = (e: Enfesto, tipo: "plt" | "dxf") => {
    const r = { ...e.risco!, nome: ordem.numero };
    baixar(tipo === "plt" ? riscoParaPLT(r) : riscoParaDXF(r), `corte-${ordem.numero}-enfesto-${e.numero}.${tipo}`);
  };

  const tamanhos = [...new Set(ordem.grade.map((l) => l.tamanho))];
  const cores = [...new Set(ordem.grade.map((l) => l.cor))];
  const q = (cor: string, t: string) => ordem.grade.find((l) => l.cor === cor && l.tamanho === t)?.quantidade ?? 0;
  const contas = plano?.enfestos.map((e) => consumo(plano, e)) ?? [];
  const metros = contas.reduce((s, c) => s + c.metros, 0);
  const estimados = contas.filter((c) => c.estimado).length;
  const unidades = plano?.enfestos.reduce((s, e) => s + somar(e.camadas) * somar(e.composicao), 0) ?? 0;
  const pedidas = ordem.grade.reduce((s, l) => s + l.quantidade, 0);
  const feitos = plano?.enfestos.filter((e) => e.apontamento) ?? [];
  const semRisco = plano?.enfestos.filter((e) => !e.risco) ?? [];

  // Só com tudo cortado dá para dizer o que faltou de verdade.
  const cortadas = (cor: string, t: string) => feitos.reduce((s, e) => s + (e.apontamento!.camadas[cor] || 0) * (e.composicao[t] || 0), 0);
  const faltou = plano && feitos.length === plano.enfestos.length
    ? ordem.grade.map((l) => ({ ...l, falta: l.quantidade - cortadas(l.cor, l.tamanho) })).filter((l) => l.falta > 0) : [];

  const numeros: [string, string][] = plano ? [
    ["Enfestos", String(plano.enfestos.length)],
    ["Unidades", unidades === pedidas ? String(unidades) : `${unidades} (${unidades - pedidas} a mais)`],
    [estimados ? "Tecido (estimado)" : "Tecido", `${n(metros)} m`],
    ["Por unidade", `${n(metros / unidades, 3)} m`],
    ...(plano.tecido.gramatura > 0 ? [["Peso", `${n((metros * plano.tecido.largura * plano.tecido.gramatura) / 100000, 1)} kg`] as [string, string]] : []),
    ...(plano.tecido.precoMetro > 0 ? [["Custo", `R$ ${n(metros * plano.tecido.precoMetro)}`] as [string, string]] : []),
    ...(feitos.length ? [["Gasto real / previsto", `${n(feitos.reduce((s, e) => s + e.apontamento!.metros, 0))} / ${n(feitos.reduce((s, e) => s + consumo(plano, e).metros, 0))} m`] as [string, string]] : []),
  ] : [];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 font-titulo text-xl text-tinta">Ordem {ordem.numero}</h2>
          <p className="m-0 mt-1 text-[13px] text-tinta-fraca">{[ordem.cliente, ordem.referencia, ordem.molde.nome, `${ordem.tecido.nome} (${n(ordem.tecido.larguraUtil, 1)} cm úteis)`, ordem.prazo && `prazo ${ordem.prazo.split("-").reverse().join("/")}`].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex gap-2">
          {plano && <Botao tamanho="pequeno" onClick={() => void relatorio()}>Relatório PDF</Botao>}
          <Botao tamanho="pequeno" disabled={!!fazendo} onClick={aoEditar}>Editar</Botao>
          {!cortou && <Botao tamanho="pequeno" jeito="perigo" disabled={!!fazendo} onClick={aoApagar}>Apagar</Botao>}
        </div>
      </div>

      <table className="mb-5 border-collapse text-[13px] text-tinta">
        <thead className="text-[11.5px] text-tinta-apagada"><tr><th className="pr-6 text-left">Cor</th>{tamanhos.map((t) => <th key={t} className="px-3 text-right">{t}</th>)}<th className="pl-5 text-right">Total</th></tr></thead>
        <tbody>{cores.map((c) => <tr key={c}><td className="border-t border-linha-suave py-1 pr-6">{c}</td>{tamanhos.map((t) => <td key={t} className="border-t border-linha-suave px-3 text-right font-mono">{q(c, t) || "–"}</td>)}<td className="border-t border-linha-suave pl-5 text-right font-mono">{tamanhos.reduce((s, t) => s + q(c, t), 0)}</td></tr>)}</tbody>
      </table>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!cortou && <Botao tamanho="pequeno" jeito={plano ? "secundario" : "primario"} disabled={!!fazendo} onClick={() => void fazerPlano()}>{plano ? "Refazer plano" : "Montar plano de enfesto"}</Botao>}
        {plano && semRisco.length > 0 && <Botao tamanho="pequeno" jeito="primario" disabled={!!fazendo} onClick={() => void riscar(semRisco)}>{semRisco.length === 1 ? "Calcular o risco" : `Calcular ${semRisco.length} riscos`}</Botao>}
        {plano && !plano.enfestos.every((e) => e.apontamento) && (
          <span className="w-36"><Escolha aria-label="Tempo por risco" value={tempo} disabled={!!fazendo} onChange={(e) => setTempo(Number(e.target.value))}>{[10, 20, 60, 180].map((s) => <option key={s} value={s}>{s < 60 ? `${s} s por risco` : `${s / 60} min por risco`}</option>)}</Escolha></span>
        )}
        {fazendo && <span role="status" className="flex items-center gap-3 text-[13px] text-ambar">{fazendo.texto}{fazendo.enfesto && <Botao tamanho="pequeno" onClick={() => { parar.current = true; }}>Parar</Botao>}</span>}
      </div>

      {plano && (
        <>
          <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-2">{numeros.map(([k, v]) => <div key={k}><dt className="text-[11.5px] text-tinta-apagada">{k}</dt><dd className="m-0 font-mono text-[15px] text-tinta">{v}</dd></div>)}</dl>
          {faltou.length > 0 && <p className="mt-0 mb-4 text-[13px] text-atencao">Cortado a menos que o pedido: {faltou.map((l) => `${l.falta} ${l.cor} ${l.tamanho}`).join(", ")}. Abra outra ordem para completar.</p>}
          <div className="flex flex-col gap-2">
            {plano.enfestos.map((e, i) => {
              const c = contas[i]!;
              const visto = aberto === e.id;
              return (
                <section key={e.id} className="rounded-xl border border-linha bg-painel">
                  <button type="button" aria-expanded={visto} onClick={() => setAberto(visto ? null : e.id)} className="grid w-full grid-cols-[90px_1.2fr_1.5fr_1fr_1fr_90px] items-center gap-3 px-4 py-3 text-left text-[13px] text-tinta">
                    <span>Enfesto {e.numero}</span>
                    <span>{lista(e.composicao, (k, v) => `${v}× ${k}`)}</span>
                    <span className="text-tinta-fraca">{somar(e.camadas)} camadas: {lista(e.camadas, (k, v) => `${k} ${v}`)}</span>
                    <span className="font-mono">{c.estimado ? "~" : ""}{n(c.comprimento / 100)} m{e.risco && ` · ${n(e.risco.aproveitamento * 100, 1)}%`}</span>
                    <span className="font-mono">{c.estimado ? "~" : ""}{n(c.metros)} m de tecido</span>
                    <span className={`text-right text-[12px] ${e.apontamento ? "text-certo" : e.risco ? "text-ambar" : "text-tinta-apagada"}`}>{e.apontamento ? "Cortado" : e.risco ? "Riscado" : "Sem risco"}</span>
                  </button>
                  {visto && (
                    <div className="border-t border-linha px-4 py-4">
                      {!e.risco ? <Botao tamanho="pequeno" jeito="primario" disabled={!!fazendo} onClick={() => void riscar([e])}>Calcular o risco</Botao> : (
                        <>
                          <VisorDoRisco plano={plano} tamanhos={tamanhos} risco={e.risco} travado={!!e.apontamento || !!fazendo} aoSalvar={(p) => salvarMao(e, p)} />
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <Botao tamanho="pequeno" onClick={() => exportar(e, "plt")}>PLT para o plotter</Botao>
                            <Botao tamanho="pequeno" onClick={() => exportar(e, "dxf")}>DXF</Botao>
                            {!e.apontamento && <Botao tamanho="pequeno" disabled={!!fazendo} onClick={() => void riscar([e])}>Tentar um risco melhor</Botao>}
                            {!e.apontamento && <Botao tamanho="pequeno" jeito="primario" disabled={!!fazendo} onClick={() => setApontando({ e, camadas: e.camadas, metros: Math.round(c.metros * 100) / 100, responsavel: "", observacoes: "", erro: "" })}>Apontar corte</Botao>}
                            <span className="flex-1" />
                            <span className="text-[12px] text-tinta-apagada">Versão {e.risco.versao}{e.risco.origem === "manual" ? ", à mão" : ""}{e.versoes.length > 1 ? ` (${e.versoes.map((v) => `v${v.versao} ${n(v.comprimento / 100)} m`).join(", ")})` : ""}</span>
                          </div>
                          {e.apontamento && <p className="m-0 mt-3 text-[13px] text-tinta-fraca">Cortado em {new Date(e.apontamento.criadoEm).toLocaleString("pt-BR")}{e.apontamento.responsavel ? ` por ${e.apontamento.responsavel}` : ""}: {lista(e.apontamento.camadas, (k, v) => `${k} ${v}`)} camadas, {n(e.apontamento.metros)} m gastos contra {n(c.metros)} m previstos.{e.apontamento.observacoes ? ` ${e.apontamento.observacoes}` : ""}</p>}
                        </>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          {estimados > 0 && <p className="mt-3 text-[12px] text-tinta-apagada">~ é estimativa pela área das peças. O número certo sai quando o risco é calculado.</p>}
        </>
      )}

      <Modal aberto={!!apontando} aoFechar={() => setApontando(null)} titulo={`Apontar o enfesto ${apontando?.e.numero ?? ""}`} subtitulo="O que saiu da mesa de verdade. Depois de salvo, o enfesto não muda mais."
        rodape={<><Botao larguraCheia onClick={() => setApontando(null)}>Cancelar</Botao><Botao jeito="primario" larguraCheia onClick={() => void apontar()}>Salvar</Botao></>}>
        {apontando && (
          <div className="grid grid-cols-2 gap-3">
            {Object.entries(apontando.camadas).map(([cor, v]) => <Campo key={cor} rotulo={`Camadas de ${cor}`}><Numero inteiro valor={v} aoMudar={(x) => setApontando({ ...apontando, camadas: { ...apontando.camadas, [cor]: x } })} /></Campo>)}
            <Campo rotulo="Metros gastos"><Numero valor={apontando.metros} aoMudar={(x) => setApontando({ ...apontando, metros: x })} /></Campo>
            <Campo rotulo="Responsável"><Texto value={apontando.responsavel} onChange={(x) => setApontando({ ...apontando, responsavel: x.target.value })} /></Campo>
            <Campo rotulo="Observações" className="col-span-2"><Texto value={apontando.observacoes} onChange={(x) => setApontando({ ...apontando, observacoes: x.target.value })} /></Campo>
            {apontando.erro && <p className="col-span-2 m-0 text-[13px] text-alerta">{apontando.erro}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
