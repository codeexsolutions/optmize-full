/**
 * AS MODELAGENS DO CORTE — a biblioteca de moldes (`/api/moldes`) vista daqui, e
 * a importação do molde graduado.
 *
 * Três caminhos de entrada, do mais ao menos completo:
 *   DXF-AAMA            nome, tamanho, quantidade, par e fio vêm do arquivo;
 *   PLT + ADSX          os contornos do PLT, com os nomes e a grade do `.adsx`;
 *   PLT, DXF, SVG, PDF  só os contornos: a pessoa diz o resto.
 * Em todos, nada é gravado sem passar pela conferência.
 */
import { useRef, useState } from "react";
import { corteApi, type MoldeNaLista } from "../../api/corte";
import { Botao, BotaoDeIcone } from "../../casca/Botao";
import { useDialogo } from "../../casca/Dialogo";
import { Icone } from "../../casca/Icone";
import { Modal } from "../../casca/Modal";
import { deitarLaco, moldeDoCorte } from "../../motores/corteAama";
import { caixaDosPontos } from "../../motores/corteGeometria";
import { PALETA } from "../../motores/tamanhos";
import { Campo, mensagem, n, Numero, Texto } from "./campos";
import { pontosDoSvg } from "./calcular";
import { adivinharPapel, AREA_DE_LETRA, lerArquivos, type Laco, type Lido, type Peca } from "./lerMolde";

function Miniatura({ peca, grade }: { peca: Peca; grade: string[] }) {
  const lacos = grade.map((_, i) => peca.porTamanho[String(i)]).map((l, i) => ({ l: l && peca.deitar ? deitarLaco(l) as Laco : l, i })).filter((x) => x.l) as { l: Laco; i: number }[];
  const c = caixaDosPontos(lacos.flatMap((x) => x.l.pontos));
  const lado = Math.max(c.x1 - c.x0, c.y1 - c.y0) || 1;
  const m = lado * 0.06;
  return (
    <svg viewBox={`${(c.x0 + c.x1 - lado) / 2 - m} ${(c.y0 + c.y1 - lado) / 2 - m} ${lado + 2 * m} ${lado + 2 * m}`} className="size-24 shrink-0 rounded-lg bg-[#17181b]" aria-hidden="true">
      {lacos.map((x) => <polygon key={x.i} points={pontosDoSvg(x.l.pontos)} fill="none" stroke={lacos.length === 1 ? "#ddd" : PALETA[x.i % PALETA.length]} strokeWidth={lado / 110} />)}
      {/* O fio: sempre em pé, no comprimento do tecido. */}
      <path d={`M ${(c.x0 + c.x1) / 2} ${c.y0 + (c.y1 - c.y0) * 0.3} V ${c.y0 + (c.y1 - c.y0) * 0.7}`} stroke="#fff" strokeWidth={lado / 70} strokeDasharray={`${lado / 25}`} />
    </svg>
  );
}

export function Modelagens({ moldes, recarregar }: { moldes: MoldeNaLista[]; recarregar: () => Promise<void> }) {
  const dialogo = useDialogo();
  const entrada = useRef<HTMLInputElement>(null);
  const [lido, setLido] = useState<Lido | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const ler = async (arquivos: File[]) => {
    setErro(""); setOcupado(true);
    try {
      const l = await lerArquivos(arquivos);
      setLido(l.letras ? { ...l, avisos: [...l.avisos, `${l.letras} contorno(s) com menos de ${AREA_DE_LETRA} cm² ficaram desmarcados, no fim da lista: costumam ser letras e marcas.`] } : l);
    }
    catch (e) { await dialogo.avisar(mensagem(e), { perigoso: true }); }
    finally { setOcupado(false); }
  };
  const mudarPeca = (i: number, m: Partial<Peca>) => setLido((l) => l && { ...l, pecas: l.pecas.map((p, k) => (k === i ? { ...p, ...m } : p)) });

  const criar = async () => {
    if (!lido) return;
    const grade = lido.grade.map((t) => t.trim());
    const usadas = lido.pecas.filter((p) => p.usar);
    if (!lido.nome.trim()) return setErro("Dê um nome à modelagem.");
    if (grade.some((t) => !t) || new Set(grade).size !== grade.length) return setErro("Cada tamanho precisa de um nome, sem repetir.");
    if (usadas.length === 0) return setErro("Marque pelo menos uma peça.");
    const falta = usadas.find((p) => grade.some((_, i) => !p.porTamanho[String(i)]));
    if (falta && !await dialogo.confirmar(`"${falta.nome}" não tem todos os tamanhos. O corte desses tamanhos sairia sem ela. Criar mesmo assim?`, { titulo: "Peça incompleta", confirmar: "Criar assim" })) return;
    setOcupado(true);
    try {
      await corteApi.criarMolde(moldeDoCorte({
        nome: lido.nome.trim(), tamanhos: grade, base: grade[lido.base]!, origem: lido.origem, papelDe: adivinharPapel as any,
        pecas: usadas.map((p) => ({ ...p, porTamanho: Object.fromEntries(Object.entries(p.porTamanho).map(([i, l]) => [grade[Number(i)], l])) })) as any,
      }));
      setLido(null);
      await recarregar();
    } catch (e) { setErro(mensagem(e)); }
    finally { setOcupado(false); }
  };
  const apagar = async (m: MoldeNaLista) => {
    if (!await dialogo.confirmar(`"${m.nome}" é apagada de vez.`, { titulo: "Apagar modelagem", confirmar: "Apagar", perigoso: true })) return;
    try { await corteApi.apagarMolde(m.id); await recarregar(); } catch (e) { await dialogo.avisar(mensagem(e), { perigoso: true }); }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="m-0 font-titulo text-lg text-tinta">Modelagens</h2>
          <p className="m-0 mt-1 text-[12px] text-tinta-apagada">DXF-AAMA, ou o PLT da Audaces junto com o .adsx do mesmo modelo.</p>
        </div>
        <Botao jeito="primario" tamanho="pequeno" disabled={ocupado} onClick={() => entrada.current?.click()}>{ocupado ? "Lendo…" : "Importar molde"}</Botao>
        <input ref={entrada} type="file" multiple accept=".dxf,.plt,.hpgl,.adsx,.ads,.svg,.pdf" className="hidden" aria-label="Arquivos do molde"
          onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ""; if (l.length) void ler(l); }} />
      </div>
      {moldes.length === 0 && <p className="text-[13px] text-tinta-apagada">Nenhuma modelagem ainda.</p>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
        {moldes.map((m) => {
          let x = 0;
          const pecas = m.previa.map((p) => { const em = x; x += p.largura + 4; return { p, em }; });
          const alto = Math.max(1, ...m.previa.map((p) => p.altura));
          return (
            <div key={m.id} className="flex flex-col gap-2 rounded-xl border border-linha bg-painel p-3">
              <svg viewBox={`-2 -2 ${x + 2} ${alto + 4}`} className="h-24 w-full text-tinta-fraca" aria-hidden="true">
                {pecas.map(({ p, em }, i) => <polygon key={i} transform={`translate(${em} 0)`} points={p.contorno.map((q) => q.join(",")).join(" ")} fill="var(--accent-soft)" stroke="currentColor" strokeWidth={Math.max(x, alto) / 250} />)}
              </svg>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="m-0 truncate text-[13px] text-tinta" title={m.nome}>{m.nome}</p>
                  <p className="m-0 text-[11.5px] text-tinta-apagada">{m.tamanhos.join(" · ")} — {m.pecasPorUnidade} peças por unidade</p>
                </div>
                <BotaoDeIcone title={`Apagar ${m.nome}`} perigoso onClick={() => void apagar(m)}><Icone referencia="icones.svg#trash-2" className="size-4" /></BotaoDeIcone>
              </div>
            </div>
          );
        })}
      </div>

      <Modal aberto={!!lido} aoFechar={() => setLido(null)} titulo="Conferir o molde" subtitulo={lido ? `${lido.origem}: ${lido.pecas.length} peça(s), ${lido.grade.length} tamanho(s). O tracejado é o fio.` : ""} largura={900}
        rodape={<><Botao larguraCheia onClick={() => setLido(null)}>Cancelar</Botao><Botao jeito="primario" larguraCheia disabled={ocupado} onClick={() => void criar()}>Criar modelagem</Botao></>}>
        {lido && (
          <div className="flex flex-col gap-3">
            {lido.avisos.length > 0 && <ul className="m-0 max-h-28 list-disc overflow-y-auto rounded-lg border border-linha bg-painel-suave py-2 pr-3 pl-6 text-[12px] text-atencao">{lido.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}
            <Campo rotulo="Nome da modelagem"><Texto value={lido.nome} onChange={(e) => setLido({ ...lido, nome: e.target.value })} /></Campo>
            <div>
              <span className="text-[11.5px] text-tinta-fraca">Tamanhos, do menor para o maior</span>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {lido.grade.map((t, i) => (
                  <span key={i} className="flex items-center gap-1.5 rounded-lg border border-linha bg-painel-suave px-2">
                    <span className="size-2.5 rounded-full" style={{ background: PALETA[i % PALETA.length] }} />
                    <input type="text" aria-label={`Tamanho ${i + 1}`} value={t} className="h-8 w-14 bg-transparent text-[13px] text-tinta focus:outline-none" onChange={(e) => setLido({ ...lido, grade: lido.grade.map((v, k) => (k === i ? e.target.value : v)) })} />
                  </span>
                ))}
                <Botao tamanho="pequeno" jeito="fantasma" onClick={() => { const todas = lido.pecas.every((p) => p.deitar); setLido({ ...lido, pecas: lido.pecas.map((p) => ({ ...p, deitar: !todas })) }); }}>Girar o fio de todas</Botao>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {lido.pecas.map((p, i) => {
                const achados = Object.keys(p.porTamanho).length;
                const l = p.porTamanho[String(lido.base)] ?? Object.values(p.porTamanho)[0]!;
                return (
                  <div key={i} className={`flex gap-3 rounded-xl border p-2 ${achados < lido.grade.length ? "border-atencao" : "border-linha"} ${p.usar ? "" : "opacity-45"}`}>
                    <Miniatura peca={p} grade={lido.grade} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex items-center gap-2">
                        <input type="checkbox" checked={p.usar} aria-label={`Usar ${p.nome}`} onChange={(e) => mudarPeca(i, { usar: e.target.checked })} />
                        <Texto value={p.nome} aria-label="Nome da peça" onChange={(e) => mudarPeca(i, { nome: e.target.value })} />
                        <span className="w-14 shrink-0"><Numero inteiro valor={p.quantidade} aria-label="Quantidade por unidade" aoMudar={(v) => mudarPeca(i, { quantidade: Math.max(1, v) })} /></span>
                      </div>
                      <div className="flex items-center gap-3 text-[12px] text-tinta-fraca">
                        <label className="flex items-center gap-1.5"><input type="checkbox" disabled={p.quantidade < 2} checked={p.espelhar && p.quantidade >= 2} onChange={(e) => mudarPeca(i, { espelhar: e.target.checked })} />Par espelhado</label>
                        <button type="button" className="text-ambar hover:underline" onClick={() => mudarPeca(i, { deitar: !p.deitar })}>Girar o fio</button>
                      </div>
                      <span className="font-mono text-[11px] text-tinta-apagada">{n(p.deitar ? l.altura : l.largura, 1)} × {n(p.deitar ? l.largura : l.altura, 1)} cm{achados < lido.grade.length ? ` · ${achados} de ${lido.grade.length} tamanhos` : ""}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            {erro && <p className="m-0 text-[13px] text-alerta">{erro}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
