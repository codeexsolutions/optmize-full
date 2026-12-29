/**
 * A JANELA DO RISCO (pedido do dono, 2026-12-28): a mesma moldura do Padrão de
 * trabalho. À esquerda, o tecido, as cores e a mesa; à direita, o corte simulado,
 * deitado na mesa e na cor do tecido, conforme se preenche. O risco de verdade é montado na mesa do Encaixe.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useLocation } from "react-router-dom";
import type { P, PecaDoRisco, Posicao } from "../../api/corte";
import { encaixeApi } from "../../api/encaixe";
import { Campo, Etapa, Numero } from "../../casca/JanelaDoPadrao";
import { JanelaSolta } from "../../casca/JanelaSolta";
import { coresPedidas, pedidoNovo, useRisco, type Abertura, type AjustesDoRisco, type CorDoRisco, type Fio, type PecaDaLista, type PedidoDoRisco } from "../../estado/risco";
import { areaDoContorno, pontoNoTecido } from "../../motores/corteGeometria";
import { copiasNoEnfesto } from "../../motores/cortePlano";
import { desenharMesaDeCorte, escalaDaMesa, REGUA_DA_MESA } from "../../motores/desenhoDoEncaixe";
import { calcularPlano, planejarNaMesa, PONTA_DO_ENFESTO, repartirNaMesa, simularRisco, somar, type EnfestoPlanejado } from "./calcular";
import { mensagem, n } from "./campos";

/** A cor do tecido pelo nome que a pessoa escreveu; a que não se conhece ganha uma da vez. */
const CORES: [RegExp, string][] = [
  [/pret/, "#26262a"], [/branc|cru|off/, "#f2f0ea"], [/marinho/, "#1d2c55"], [/azul/, "#2f6fd6"], [/vermelh/, "#d23b35"], [/vinho|bord/, "#6d1f33"],
  [/verde/, "#2f9a55"], [/amarel|mostarda/, "#e6b820"], [/laranj/, "#ee7a22"], [/rosa|pink/, "#ea6fa8"], [/rox|lil/, "#7d4fc4"], [/marrom|caf/, "#6b4630"],
  [/bege|areia|nude/, "#d8c3a0"], [/cinza|mescla|chumbo/, "#8a8d93"],
];
const DA_VEZ = ["#4f8fd9", "#d98b4f", "#6fae7a", "#b06fae", "#c9b458", "#5fb0b0"];
const semAcento = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const tintaDa = (nome: string, i: number, escolhida?: string) => escolhida ?? CORES.find(([r]) => r.test(semAcento(nome)))?.[1] ?? DA_VEZ[i % DA_VEZ.length]!;

/** O sentido do fio de cada peça: a seta mostra para onde vai o alto do molde. */
const FIOS: [Fio, string, string][] = [["vira", "↕", "Pode virar 180°"], ["0", "↑", "Só para cima"], ["90", "→", "Só para a direita"], ["180", "↓", "Só para baixo"], ["270", "←", "Só para a esquerda"]];
function EscolhaDoFio({ rotulo, valor, mudar }: { rotulo: string; valor: Fio | null; mudar: (v: Fio) => void }) {
  const dela = FIOS.find(([v]) => v === valor);
  return (
    <span className="risco-fio" title={dela?.[2] ?? "Cada peça tem o seu"}>
      <b aria-hidden="true">{dela?.[1] ?? "várias"}</b>
      <select aria-label={rotulo} value={valor ?? ""} onChange={(e) => mudar(e.target.value as Fio)}>
        {!dela && <option value="" disabled>várias</option>}
        {FIOS.map(([v, seta, nome]) => <option key={v} value={v}>{`${seta}  ${nome}`}</option>)}
      </select>
    </span>
  );
}

interface Simulado { pecas: (PecaDoRisco & { cor: string; sentido: Fio })[]; posicoes: Posicao[]; comprimento: number; aproveitamento: number; largura: number }

/** As peças de um enfesto; sem ele, a lista como está. */
const pecasDe = (lista: PecaDaLista[], enfesto: Pick<EnfestoPlanejado, "composicao" | "partes"> | null) => lista
  .map((p) => ({ ...p, copias: enfesto ? copiasNoEnfesto(p.qtd, p.tamanho, enfesto) : p.qtd }))
  .filter((p) => p.copias > 0)
  .map((p) => ({ nome: p.nome, papel: null, tamanho: p.tamanho, quantidade: p.qtd, copias: p.copias, largura: p.largura, altura: p.altura, contorno: p.contorno, furos: p.furos, piques: [], fio: [], sentido: p.fio, cor: p.cor }));

export function JanelaDoRisco({ aberta }: { aberta: Abertura }) {
  const { fechar, mudar } = useRisco();
  const pedido = useRisco((s) => s.pedidos[aberta.area]) ?? PADRAO;
  const mudarPedido = (m: Partial<PedidoDoRisco>) => mudar(aberta.area, { ...pedido, ...m });
  const [a, setA] = useState<AjustesDoRisco>(aberta.ajustes);
  const ajustar = (m: Partial<AjustesDoRisco>) => setA((x) => ({ ...x, ...m }));

  // Saiu do Encaixe: a janela sai junto.
  const { pathname } = useLocation();
  const nasceu = useRef(pathname);
  useEffect(() => { if (pathname !== nasceu.current) fechar(); }, [pathname, fechar]);

  const { pecas, tamanhos, enfesto } = aberta;
  const cores = useMemo(() => (enfesto ? [] : coresPedidas(pedido, tamanhos)), [enfesto, pedido, tamanhos]);
  const [plano, setPlano] = useState<EnfestoPlanejado[] | null>(null);
  const [qual, setQual] = useState(0);
  const [sim, setSim] = useState<Simulado | null>(null);
  const [erro, setErro] = useState("");
  const [calculando, setCalculando] = useState(true);
  const [corDaVez, setCorDaVez] = useState("");
  const fila = useRef<Promise<unknown>>(Promise.resolve());

  // O PLANO: que tamanhos vão em cada risco, e quantas folhas de cada cor.
  const corDaLista = pedido.cores[0]?.nome.trim() || "Cor 1";
  const chaveDoPlano = JSON.stringify([cores.length ? cores : corDaLista, a.largura, pedido.folhas, pecas.map((p) => [p.id, p.qtd, p.tamanho, p.largura, p.altura, p.fio]), a.mesa, a.mesa ? [a.espaco, a.espacoY] : null]);
  const [planoDe, setPlanoDe] = useState("");
  useEffect(() => {
    let vivo = true;
    setCalculando(true);
    const espera = setTimeout(async () => {
      try {
        const pedidoDoPlano = { cores: cores.map((c) => c.nome), tamanhos, quantidades: Object.fromEntries(cores.map((c) => [c.nome, c.quantidades])) };
        const areas = Object.fromEntries(tamanhos.map((t) => [t, pecas.filter((p) => p.tamanho === t).reduce((s, p) => s + p.qtd * areaDoContorno(p.contorno), 0)]));
        const opcoes = { larguraUtil: a.largura, maxCamadas: pedido.folhas, perdaDePonta: PONTA_DO_ENFESTO };
        const medir = (e: Pick<EnfestoPlanejado, "composicao" | "partes">, cabe: number) => {
          const vez = fila.current.then(async () => {
            if (!vivo) return null;
            const r = await simularRisco(pecasDe(pecas, e), { largura: a.largura, folga: Math.max(a.espaco, a.espacoY), tempoMs: 1200, basta: cabe, deveParar: () => !vivo });
            return r && r.comprimento;
          });
          fila.current = vez.catch(() => {});
          return vez;
        };
        const novo = cores.length === 0
          // Não deu para repartir: fica a lista inteira, e o aviso de que passa da mesa.
          ? enfesto || !a.mesa ? null : await repartirNaMesa(pecas, corDaLista, pedido.folhas, { larguraUtil: a.largura, perdaDePonta: PONTA_DO_ENFESTO, comprimentoDaMesa: a.mesa }, medir).catch(() => null)
          : a.mesa ? await planejarNaMesa(pedidoDoPlano, areas, { ...opcoes, comprimentoDaMesa: a.mesa }, (composicao, cabe) => medir({ composicao }, cabe))
            : await calcularPlano(pedidoDoPlano, areas, { ...opcoes, comprimentoDaMesa: null });
        if (!vivo) return;
        setErro(""); setPlano(novo); setQual(0); setPlanoDe(chaveDoPlano);
      } catch (e) { if (vivo) { setErro(mensagem(e)); setPlano(null); setSim(null); setCalculando(false); setPlanoDe(""); } }
    }, 350);
    return () => { vivo = false; clearTimeout(espera); };
  }, [chaveDoPlano]);

  // O RISCO de cada enfesto, numa busca curta. Uma de cada vez: o motor é um só.
  const daVez = plano?.[qual] ?? null;
  const camadas = enfesto?.camadas ?? daVez?.camadas ?? {};
  useEffect(() => {
    if (planoDe !== chaveDoPlano) return;
    let vivo = true;
    setCalculando(true);
    fila.current = fila.current.then(async () => {
      if (!vivo) return;
      try {
        const doRisco = pecasDe(pecas, daVez);
        if (!doRisco.length) throw new Error("Nenhuma peça para cortar.");
        const larga = doRisco.find((p) => p.largura > a.largura);
        if (larga) throw new Error(`${larga.nome} tem ${n(larga.largura, 1)} cm e não cabe na largura do tecido.`);
        const r = await simularRisco(doRisco, { largura: a.largura, folga: Math.max(a.espaco, a.espacoY), tempoMs: 1200, deveParar: () => !vivo });
        if (vivo && r) { setErro(""); setSim({ ...r, pecas: doRisco, largura: a.largura }); }
      } catch (e) { if (vivo) { setErro(mensagem(e)); setSim(null); } } finally { if (vivo) setCalculando(false); }
    });
    return () => { vivo = false; };
  }, [planoDe, chaveDoPlano, qual, a.espaco, a.espacoY]);

  // O TEMPO medido nesta máquina; o que a pessoa digitar fica.
  const copias = pecasDe(pecas, daVez).reduce((s, p) => s + p.copias, 0);
  const [recomendado, setRecomendado] = useState<number | null>(null);
  const tempoDigitado = useRef(false);
  useEffect(() => {
    let vivo = true;
    if (copias) encaixeApi.tempoRecomendado(copias, pecas.length, a.largura).then((r) => {
      if (!vivo || !r) return;
      setRecomendado(r.segundos / 60);
      if (r.faltam <= 0 && !tempoDigitado.current) ajustar({ minutos: r.segundos / 60 });
    }, () => {});
    return () => { vivo = false; };
  }, [copias, pecas.length, a.largura]);

  const nomes = Object.keys(camadas);
  const tintas: Record<string, string> = Object.fromEntries(nomes.map((nome, i) => {
    const pedida = cores.findIndex((c) => c.nome === nome);
    return [nome, tintaDa(nome, pedida < 0 ? i : pedida, (cores.length || enfesto ? cores[pedida] : pedido.cores[0])?.tinta)];
  }));
  const naMesa = nomes.includes(corDaVez) ? corDaVez : nomes[0];
  const iguais = aberta.pecas.every((p) => p.qtd === aberta.pecas[0]?.qtd);

  const meio = aberta.pecas.length > 7 ? Math.ceil(aberta.pecas.length / 2) : aberta.pecas.length;
  const partes = [aberta.pecas.slice(0, meio), aberta.pecas.slice(meio)].filter((p) => p.length);

  const trocarCor = (i: number, m: Partial<CorDoRisco>) => mudarPedido({ cores: pedido.cores.map((c, k) => (k === i ? { ...c, ...m } : c)) });
  const totalDa = (c: CorDoRisco) => tamanhos.reduce((s, t) => s + (c.quantidades[t] || 0), 0);
  const folha = sim ? (sim.comprimento + 2 * PONTA_DO_ENFESTO) / 100 : 0;
  const passaDaMesa = !!sim && a.mesa > 0 && folha * 100 > a.mesa + 0.01;
  const pronto = !erro && planoDe === chaveDoPlano;

  return (
    <JanelaSolta titulo={enfesto ? enfesto.nome : "Risco"} medida={[1240, 730]} aoFechar={fechar}>
      <div className="risco-corpo">
        <div className="risco-pedido">
          {!enfesto && (
            <label className="risco-todas risco-nome-do-tecido">Tecido
              <input className="seletor-campo" aria-label="Tecido" autoComplete="off" value={pedido.tecido} placeholder="Malha algodão" onChange={(e) => mudarPedido({ tecido: e.target.value })} />
            </label>
          )}
          <Etapa n={1} titulo="Peças">
            <div className="risco-todas">
              <label>Quantidade de cada
                <Quantos className="seletor-campo" rotulo="Quantidade de cada, para todas" valor={iguais ? aberta.pecas[0]?.qtd ?? null : null} vazio="várias" mudar={(qtd) => aberta.mudarPeca(aberta.pecas.map((p) => p.id), { qtd })} />
              </label>
              <label>Fio de todas
                <EscolhaDoFio rotulo="Sentido do fio, para todas" valor={aberta.pecas.every((p) => p.fio === aberta.pecas[0]?.fio) ? aberta.pecas[0]?.fio ?? null : null} mudar={(fio) => aberta.mudarPeca(aberta.pecas.map((p) => p.id), { fio })} />
              </label>
            </div>
            <div className={`risco-grade risco-pecas${partes.length > 1 ? " duas" : ""}`}>
              {partes.map((parte, k) => <table key={k}>
                <thead><tr><th>Peça</th><th>Tam.</th><th title="Sentido do fio">Fio</th><th>Qtd.</th></tr></thead>
                <tbody>
                  {parte.map((p) => (
                    <tr key={p.id}>
                      <td><span className="risco-nome">
                        <svg viewBox={`0 0 ${p.largura} ${p.altura}`} aria-hidden="true"><path fill={p.cor} d={`M${p.contorno.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join("L")}Z`} /></svg>
                        <input key={p.nome} autoComplete="off" maxLength={40} defaultValue={p.nome} aria-label={`Nome da peça ${p.nome}`} onBlur={(e) => { const nome = e.target.value.trim(); if (nome && nome !== p.nome) aberta.mudarPeca([p.id], { nome }); }} />
                      </span></td>
                      <td><input key={p.tamanho} autoComplete="off" maxLength={8} defaultValue={p.tamanho === "único" ? "" : p.tamanho} placeholder="único" aria-label={`Tamanho de ${p.nome}`} onBlur={(e) => { const t = e.target.value.trim(); if ((t.toUpperCase() || "único") !== p.tamanho) aberta.mudarPeca([p.id], { tamanho: t }); }} /></td>
                      <td><EscolhaDoFio rotulo={`Sentido do fio de ${p.nome}`} valor={p.fio} mudar={(fio) => aberta.mudarPeca([p.id], { fio })} /></td>
                      <td><Quantos rotulo={`Quantidade de ${p.nome}`} valor={p.qtd} mudar={(qtd) => aberta.mudarPeca([p.id], { qtd })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>)}
            </div>
          </Etapa>
          {!enfesto && (
            <Etapa n={2} titulo="Roupas de cada cor">
              <div className="risco-grade">
                <table>
                  <thead><tr><th>Cor</th>{tamanhos.map((t) => <th key={t}>{t === "único" ? "Roupas" : t}</th>)}{tamanhos.length > 1 && <th>Total</th>}{pedido.cores.length > 1 && <th />}</tr></thead>
                  <tbody>
                    {pedido.cores.map((c, i) => (
                      <tr key={i}>
                        <td><span className="risco-nome"><input type="color" title="Cor na mesa" aria-label={`Cor na mesa de ${c.nome || `Cor ${i + 1}`}`} value={tintaDa(c.nome, i, c.tinta)} onChange={(e) => trocarCor(i, { tinta: e.target.value })} /><input autoComplete="off" value={c.nome} placeholder="Nome da cor" aria-label={`Cor ${i + 1}`} onChange={(e) => trocarCor(i, { nome: e.target.value })} /></span></td>
                        {tamanhos.map((t) => (
                          <td key={t}><input inputMode="numeric" value={c.quantidades[t] || ""} placeholder="0" aria-label={`${c.nome || `Cor ${i + 1}`} ${t}`}
                            onChange={(e) => trocarCor(i, { quantidades: { ...c.quantidades, [t]: Math.min(99999, Number(e.target.value.replace(/\D/g, ""))) } })} /></td>
                        ))}
                        {tamanhos.length > 1 && <td className="risco-total">{totalDa(c)}</td>}
                        {pedido.cores.length > 1 && <td className="risco-tirar"><button type="button" title="Tirar esta cor" aria-label={`Tirar a cor ${c.nome || i + 1}`} onClick={() => mudarPedido({ cores: pedido.cores.filter((_, k) => k !== i) })}>×</button></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button type="button" className="risco-mais" onClick={() => mudarPedido({ cores: [...pedido.cores, { nome: "", quantidades: {} }] })}>+ Cor</button>
              </div>
            </Etapa>
          )}
        </div>

        <div className="risco-simula" aria-label="Mesa de corte">
          {plano && plano.length > 1 && (
            <div className="risco-abas" role="radiogroup" aria-label="Enfesto">
              {plano.map((_, i) => <button key={i} type="button" role="radio" aria-checked={i === qual} onClick={() => setQual(i)}>{`Enfesto ${i + 1}`}</button>)}
            </div>
          )}
          <h3>Mesa de corte</h3>
          <div className="risco-tecido">
              <Campo rotulo="Largura da mesa"><Numero nome="Largura da mesa" unidade="cm" valor={a.largura} min={10} max={2000} mudar={(v) => ajustar({ largura: v ?? 160 })} /></Campo>
              <Campo rotulo="Comprimento da mesa"><Numero nome="Comprimento da mesa" unidade="cm" valor={a.mesa || null} min={20} max={10000} vazio="sem limite" mudar={(v) => ajustar({ mesa: v ?? 0 })} /></Campo>
              {!enfesto && <Campo rotulo="Máximo de folhas"><Numero nome="Máximo de folhas" unidade="folhas" valor={pedido.folhas} min={1} max={500} mudar={(v) => mudarPedido({ folhas: Math.floor(v ?? 50) })} /></Campo>}
              <Campo rotulo="Espaçamento X"><Numero nome="Espaçamento X" unidade="cm" valor={a.espaco} min={0} max={10} passo={0.1} mudar={(v) => ajustar({ espaco: v ?? 0 })} /></Campo>
              <Campo rotulo="Espaçamento Y"><Numero nome="Espaçamento Y" unidade="cm" valor={a.espacoY} min={0} max={10} passo={0.1} mudar={(v) => ajustar({ espacoY: v ?? 0 })} /></Campo>
              <Campo rotulo={recomendado ? `Tempo (ideal ${n(recomendado, recomendado % 1 ? 1 : 0)})` : "Tempo"}><Numero nome="Tempo de procura" unidade="min" valor={a.minutos} min={0.1} max={15} passo={0.5} mudar={(v) => { tempoDigitado.current = true; ajustar({ minutos: v ?? 1 }); }} /></Campo>
          </div>
          <div className="risco-mesa" data-calculando={calculando ? "" : undefined}>
            <Mesa sim={sim} largura={a.largura} tinta={naMesa ? tintas[naMesa]! : null} />
            {(erro || !sim) && <p role="status">{erro || "Montando o risco…"}</p>}
          </div>
          {nomes.length > 0 && (
            <div className="risco-folhas" role="radiogroup" aria-label="Cor na mesa">
              {nomes.map((cor) => (
                <button key={cor} type="button" role="radio" aria-checked={cor === naMesa} onClick={() => setCorDaVez(cor)} style={{ "--folha": tintas[cor] } as CSSProperties}>
                  <i className="risco-cor" />
                  <span title={cor}>{cor}</span>
                  <span className="risco-pilha" aria-hidden="true">{Array.from({ length: Math.min(camadas[cor]!, 60) }, (_, i) => <i key={i} />)}</span>
                  <span>{`${camadas[cor]} ${camadas[cor] === 1 ? "folha" : "folhas"}${sim ? `, ${n(camadas[cor]! * folha)} m` : ""}`}</span>
                </button>
              ))}
            </div>
          )}
          {passaDaMesa && !calculando && (
            <p className="risco-passa" role="status">
              {`Com as pontas, dá ${n(folha)} m e passa da mesa de ${n(a.mesa / 100)} m. ${enfesto || plano ? "Refaça o pedido com menos peças por risco." : "Não deu para dividir esta lista em partes iguais que caibam na mesa. Ponha em cada peça só o que vai numa roupa, e o total em Roupas de cada cor."}`}
            </p>
          )}
          {plano?.[0]?.partes && !passaDaMesa && !calculando && (
            <p className="risco-dividido" role="status">{`A lista inteira passa da mesa de ${n(a.mesa / 100)} m. Dividi em ${plano.length} enfestos de ${pedido.folhas} ${pedido.folhas === 1 ? "folha" : "folhas"}.`}</p>
          )}
          {sim && (
            <p className="risco-numeros">
              <span>Comprimento <b>{n(sim.comprimento / 100)} m</b></span>
              <span>Aproveitamento <b>{n(sim.aproveitamento * 100, 1)}%</b></span>
              {somar(camadas) > 0 && <span>Tecido gasto no enfesto <b>{n(somar(camadas) * folha)} m</b></span>}
            </p>
          )}
        </div>
      </div>

      <footer>
        <span />
        <button type="button" className="seletor-campo" onClick={fechar}>Cancelar</button>
        <button type="button" className="seletor-campo principal" disabled={!pronto} onClick={() => {
          mudar(aberta.area, pedido);
          aberta.montar(a, plano, pedido.tecido.trim());
        }}>{plano && plano.length > 1 ? `Montar ${plano.length} enfestos` : "Montar risco"}</button>
      </footer>
    </JanelaSolta>
  );
}
const PADRAO = pedidoNovo();

/** Um número inteiro na célula; vazio no meio da digitação não vale, e ao sair volta. */
function Quantos({ rotulo, valor, vazio, className, mudar }: { rotulo: string; valor: number | null; vazio?: string; className?: string; mudar: (v: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  return (
    <input className={className} inputMode="numeric" autoComplete="off" aria-label={rotulo} placeholder={vazio} value={texto ?? valor ?? ""}
      onChange={(e) => { const t = e.target.value.replace(/\D/g, "").slice(0, 4); setTexto(t); if (Number(t) >= 1) mudar(Number(t)); }}
      onBlur={() => setTexto(null)} />
  );
}

/** Texto claro em peça escura, e o contrário. */
const escura = (cor: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16)); return r! * 0.3 + g! * 0.59 + b! * 0.11 < 130; };

/**
 * A MESA DE CORTE: o risco deitado na mesma mesa do Encaixe, com todas as peças na
 * cor do tecido da vez. A roda do mouse dá zoom, arrastar (a mesa ou a barra) anda, dois cliques voltam.
 */
function Mesa({ sim, largura, tinta }: { sim: Simulado | null; largura: number; tinta: string | null }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const [vista, setVista] = useState({ zoom: 1, x: 0, y: 0 });
  const [medida, setMedida] = useState(0);
  const arrasto = useRef<{ x: number; y: number } | null>(null);
  const larga = sim?.largura ?? largura;
  const comprimento = sim?.comprimento ?? 0;
  /** O quanto dá para andar, do começo do risco até um pouco depois do fim. */
  const presa = (v: { zoom: number; x: number; y: number }) => {
    const c = tela.current!;
    const px = escalaDaMesa(c.clientHeight, larga) * v.zoom;
    const [w, h] = [c.clientWidth - REGUA_DA_MESA, c.clientHeight - REGUA_DA_MESA];
    return { ...v, x: Math.min(0, Math.max(w - comprimento * px - 40, v.x)), y: Math.min(0, Math.max(h - larga * px, v.y)) };
  };
  const prender = useRef(presa);
  prender.current = presa;
  // Risco novo: volta ao começo.
  useEffect(() => { setVista((v) => prender.current(v)); }, [sim]);

  useEffect(() => {
    const c = tela.current!;
    const olho = new ResizeObserver(() => setMedida((m) => m + 1));
    olho.observe(c);
    const tema = () => setMedida((m) => m + 1);
    window.addEventListener("optmize:tema", tema);
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      const [px, py] = [e.clientX - r.left - REGUA_DA_MESA, e.clientY - r.top - REGUA_DA_MESA];
      setVista((v) => {
        const zoom = Math.min(12, Math.max(0.2, v.zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
        const k = zoom / v.zoom;
        return prender.current({ zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
      });
    };
    c.addEventListener("wheel", roda, { passive: false });
    return () => { olho.disconnect(); window.removeEventListener("optmize:tema", tema); c.removeEventListener("wheel", roda); };
  }, []);

  useEffect(() => {
    const c = tela.current!;
    desenharMesaDeCorte(c, {
      larguraTecido: larga, zoom: vista.zoom, anda: vista, papel: getComputedStyle(c).color,
      pintar: (ctx: CanvasRenderingContext2D, px: number) => {
        for (const pos of sim?.posicoes ?? []) {
          const peca = sim!.pecas[pos.peca]!;
          const cor = tinta ?? peca.cor;
          // Deitado como no Encaixe: o comprimento para a direita, a largura de baixo para cima.
          const tracar = (pontos: P[]) => {
            pontos.forEach((q, i) => { const t = pontoNoTecido(q, peca, pos); ctx[i ? "lineTo" : "moveTo"](t.y * px, (larga - t.x) * px); });
            ctx.closePath();
          };
          const traco = !cor.startsWith("#") || !escura(cor) ? "rgb(0 0 0 / .65)" : "rgb(255 255 255 / .7)";
          ctx.beginPath(); tracar(peca.contorno);
          ctx.fillStyle = cor; ctx.fill();
          ctx.strokeStyle = traco; ctx.lineWidth = 1; ctx.stroke();
          ctx.beginPath(); peca.furos.forEach(tracar);
          ctx.lineWidth = 0.6; ctx.stroke();
          if (peca.tamanho !== "único") {
            const letra = Math.min(16, Math.min(peca.largura, peca.altura) * px * 0.4);
            if (letra >= 7) {
              ctx.font = `600 ${letra}px "Inter Variable", "Segoe UI", sans-serif`;
              ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = traco;
              ctx.fillText(peca.tamanho, (pos.y + peca.altura / 2) * px, (larga - pos.x - peca.largura / 2) * px);
            }
          }
        }
      },
    });
  }, [sim, largura, tinta, vista, medida]);

  const soltar = () => { arrasto.current = null; };
  // A barra: quanto do risco está à vista, e onde.
  const c = tela.current;
  const total = c ? comprimento * escalaDaMesa(c.clientHeight, larga) * vista.zoom + 40 : 0;
  const cabe = c ? c.clientWidth - REGUA_DA_MESA : 1;
  const deLado = useRef(0);
  return (<>
    <canvas ref={tela} role="img" aria-label={sim ? `Risco com ${sim.posicoes.length} peças em ${n(sim.comprimento / 100)} metros` : "Mesa vazia"}
      onPointerDown={(e: PointerEvent<HTMLCanvasElement>) => { if (e.button > 1) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); arrasto.current = { x: e.clientX - vista.x, y: e.clientY - vista.y }; }}
      onPointerMove={(e) => { const d = arrasto.current; if (d) { const [x, y] = [e.clientX - d.x, e.clientY - d.y]; setVista((v) => presa({ ...v, x, y })); } }}
      onPointerUp={soltar} onPointerCancel={soltar} onDoubleClick={() => setVista({ zoom: 1, x: 0, y: 0 })} />
    <div className={`mesa-barra${total <= cabe ? " cheia" : ""}`} data-eixo="x" aria-hidden="true"
      style={{ "--de": `${(-vista.x / total) * 100}%`, "--tamanho": `${(cabe / total) * 100}%` } as CSSProperties}
      onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); deLado.current = e.clientX; }}
      onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const andou = (e.clientX - deLado.current) * (total / e.currentTarget.clientWidth); deLado.current = e.clientX; setVista((v) => presa({ ...v, x: v.x - andou })); }} />
  </>);
}
