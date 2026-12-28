/**
 * OS AJUSTES DO PADRÃO DE TRABALHO: mídia, spots, cores e linearização, os
 * mesmos do TheoryRip e com o desenho da janela dele, deitada. Nada vale antes
 * do Salvar. Não tem véu atrás: o encaixe continua à vista, e a janela sai da
 * frente arrastando pelo título, minimizada ou maximizada, como a do programa.
 *
 * O padrão guarda só o que a pessoa mudou; o que não mudou segue o de fábrica
 * da máquina escolhida (`fabrica`, no catálogo do motor).
 */

import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { CurvaDaTinta } from "./CurvaDaTinta";
import { useDialogo } from "./Dialogo";
import { Icone } from "./Icone";
import { JanelaSolta } from "./JanelaSolta";
import type { AjustesDoRip, CoberturaDoRip } from "../api/encaixe";
import { comMaquina, padraoAtual, padraoNovo, useSaidaDoRip, type Padrao } from "../estado/saidaDoRip";

const ABAS = [
  ["Mídia", "icones.svg#scroll"], ["Spots", "icones.svg#droplets"], ["Cores", "icones.svg#palette"], ["Linearização", "icones.svg#chart-spline"],
] as const;
const TINTAS = [["cyan", "Ciano"], ["magenta", "Magenta"], ["yellow", "Amarelo"], ["black", "Preto"]] as const;
const INTENCOES = [
  ["perceptual", "Perceptual"], ["relative", "Colorimétrico relativo"], ["saturation", "Saturação"], ["absolute", "Colorimétrico absoluto"],
] as const;

export function JanelaDoPadrao({ aoFechar }: { aoFechar: () => void }) {
  const { padroes, catalogo, erro, carregar, salvar, excluir, puxarPerfil } = useSaidaDoRip();
  const { confirmar } = useDialogo();
  const [p, setP] = useState<Padrao>(() => padraoAtual(useSaidaDoRip.getState()));
  const [aba, setAba] = useState<(typeof ABAS)[number][0]>("Mídia");
  const [recado, setRecado] = useState<string | null>(null);
  useEffect(() => { void carregar(); }, [carregar]);

  const guardado = padroes.find((x) => x.id === p.id);
  const mudou = JSON.stringify(guardado) !== JSON.stringify(p);
  const maquina = catalogo?.modos.find((m) => m.id === p.modo);
  const a: AjustesDoRip | null = maquina ? { ...maquina.fabrica, ...p.ajustes } : null;
  const ajustar = (novo: Partial<AjustesDoRip>) => setP({ ...p, ajustes: { ...p.ajustes, ...novo } });

  // Escolheram outro na barra: a janela acompanha, se não houver nada por salvar aqui.
  const emUso = useSaidaDoRip(padraoAtual);
  const visto = useRef(emUso);
  useEffect(() => {
    if (visto.current !== emUso && !mudou) setP(emUso);
    visto.current = emUso;
  }, [emUso, mudou]);

  /** Trocar de padrão joga fora o que não foi salvo: pergunta antes. */
  const trocar = async (outro: Padrao) => {
    if (mudou && !(await confirmar(`"${p.nome || "Padrão sem nome"}" tem mudanças que não foram salvas. Deixar sem salvar?`))) return;
    setRecado(null);
    setP(outro);
  };
  const guardar = () => {
    const nome = p.nome.trim();
    if (!nome) return setRecado("Dê um nome ao padrão.");
    if (padroes.some((x) => x.id !== p.id && x.nome.toLowerCase() === nome.toLowerCase())) return setRecado("Já existe um padrão com esse nome.");
    salvar({ ...p, nome });
    aoFechar();
  };
  const tirar = async () => {
    if (guardado && !(await confirmar(`Excluir o padrão "${guardado.nome}"?`))) return;
    if (guardado) excluir(p.id);
    setP(padraoAtual(useSaidaDoRip.getState()));
  };
  const puxar = async (e: ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    setRecado("Conferindo o perfil…");
    try {
      const icc = await puxarPerfil(arquivo);
      setP((agora) => comMaquina(agora, { icc }));
      setRecado(null);
    } catch (falha) {
      setRecado((falha as Error).message);
    }
  };

  const perfis = catalogo?.perfis ?? [];
  const perfil = perfis.find((x) => x.caminho === p.icc);
  const grupos = [...new Set(perfis.map((x) => x.grupo))];
  const perfilDeCor = (
    <Etapa n={1} titulo="Perfil ICC da impressora">
      <select className="seletor-campo" aria-label="Perfil ICC da impressora" value={p.icc ?? ""} onChange={(e) => setP(comMaquina(p, { icc: e.target.value || null }))}>
        <option value="">Sem perfil</option>
        {p.icc && !perfil && <option value={p.icc}>{`${p.icc.split(/[\\/]/).at(-1)} (não está neste computador)`}</option>}
        {grupos.map((grupo) => (
          <optgroup key={grupo} label={grupo}>
            {perfis.filter((x) => x.grupo === grupo).map((x) => <option key={x.caminho} value={x.caminho}>{x.nome}</option>)}
          </optgroup>
        ))}
      </select>
      <label className="seletor-campo padrao-puxar">
        <Icone referencia="icones.svg#folder-open" className="size-[15px]" />
        Puxar perfil
        <input type="file" accept=".icc,.icm" onChange={(e) => void puxar(e)} />
      </label>
    </Etapa>
  );

  const corpo = (): ReactNode => {
    if (!catalogo) return <p>{erro ? "O motor ainda não abriu. Feche e abra o Optmize." : "Abrindo o motor…"}</p>;
    if (aba === "Mídia") {
      return (
        <>
          <Etapa n={1} titulo="Máquina">
            <select className="seletor-campo" aria-label="Máquina" value={p.modo} onChange={(e) => setP(comMaquina(p, { modo: e.target.value }))}>
              {catalogo.modos.map((m) => <option key={m.id} value={m.id}>{`${m.nome} (.${m.extensao})`}</option>)}
            </select>
            {maquina && <p className="padrao-dica">{maquina.extensao === "prt" ? `Arquivo do PrintExp, até ${(maquina.larguraMm / 10).toLocaleString("pt-BR")} cm de largura.` : "Imagem para outro RIP abrir."}</p>}
          </Etapa>
          <Etapa n={2} titulo="Mídia">
            <Campo rotulo="Largura da mídia"><Numero nome="Largura da mídia" unidade="cm" valor={p.largura} min={10} max={2000} vazio="a do Encaixe" mudar={(largura) => setP({ ...p, largura })} /></Campo>
            {a && (
              <label className="padrao-marca">
                <input type="checkbox" checked={a.mirror} onChange={(e) => ajustar({ mirror: e.target.checked })} />
                Espelhar no arquivo da impressora
              </label>
            )}
          </Etapa>
          <Etapa n={3} titulo="Encaixe">
            <Campo rotulo="Espaçamento X"><Numero nome="Espaçamento X" unidade="cm" valor={p.espacoX} min={0} max={10} passo={0.1} vazio="o do Encaixe" mudar={(espacoX) => setP({ ...p, espacoX })} /></Campo>
            <Campo rotulo="Espaçamento Y"><Numero nome="Espaçamento Y" unidade="cm" valor={p.espacoY} min={0} max={10} passo={0.1} vazio="o do Encaixe" mudar={(espacoY) => setP({ ...p, espacoY })} /></Campo>
          </Etapa>
        </>
      );
    }
    if (!a || !maquina) return <p>Esta máquina não está mais no motor. Escolha outra em Mídia.</p>;
    if (aba === "Spots") {
      return (
        <>
          <Etapa n={1} titulo="CMYK">
            {TINTAS.map(([cor, nome], i) => (
              <Tinta key={cor} cor={cor} nome={nome} valor={a.limits[i] ?? 1} mudar={(v) => ajustar({ limits: a.limits.map((x, n) => (n === i ? v : x)) as AjustesDoRip["limits"] })} />
            ))}
          </Etapa>
          {maquina.branco && <Etapa n={2} titulo="Branco"><Cobertura cor="white" nome="Branco" valor={a.white} mudar={(white) => ajustar({ white })} /></Etapa>}
          {maquina.verniz && <Etapa n={maquina.branco ? 3 : 2} titulo="Verniz"><Cobertura cor="varnish" nome="Verniz" valor={a.varnish} mudar={(varnish) => ajustar({ varnish })} /></Etapa>}
          {!maquina.branco && !maquina.verniz && <Etapa n={2} titulo="Branco e verniz"><p className="padrao-dica">Esta máquina não leva branco nem verniz. Troque a máquina em Mídia.</p></Etapa>}
        </>
      );
    }
    const calibrado = !!perfil?.curvas[p.modo];
    if (aba === "Cores") {
      return (
        <>
          {perfilDeCor}
          <Etapa n={2} titulo="Conversão das cores">
            {calibrado ? <p className="padrao-dica">Este perfil tem a calibração medida da máquina, que já define a conversão.</p> : (
              <select className="seletor-campo" aria-label="Conversão das cores" value={a.intent} onChange={(e) => ajustar({ intent: e.target.value })}>
                {INTENCOES.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
              </select>
            )}
          </Etapa>
          <Etapa n={3} titulo="Limite de tinta">
            <Campo rotulo="Soma de C, M, Y e K">
              <Numero nome="Limite de tinta" unidade="%" valor={Math.round(a.totalLimit * 1000) / 10} min={50} max={400} mudar={(v) => ajustar({ totalLimit: (v ?? 400) / 100 })} />
            </Campo>
            <p className="padrao-dica">400% deixa sair tudo o que o perfil pede.</p>
          </Etapa>
        </>
      );
    }
    const tintas = [...TINTAS, ...(maquina.branco ? [["white", "Branco"] as const] : []), ...(maquina.verniz ? [["varnish", "Verniz"] as const] : [])];
    return (
      <>
        {perfilDeCor}
        <Etapa n={2} titulo="Linearização" largo>
          <CurvaDaTinta
            key={`${p.id}${p.modo}${p.icc}`}
            tintas={tintas}
            fabrica={perfil?.curvas[p.modo] ?? maquina.fabrica.curves}
            curvas={p.ajustes.curves ?? []}
            mudar={(curves) => ajustar({ curves })}
          />
        </Etapa>
      </>
    );
  };

  return (
    <JanelaSolta titulo="Padrão de trabalho" aoFechar={aoFechar}>
      <div className="padrao-topo">
        <Campo rotulo="Padrão">
          <select className="seletor-campo" aria-label="Padrão" value={p.id} onChange={(e) => { const outro = padroes.find((x) => x.id === e.target.value); if (outro) void trocar(outro); }}>
            {padroes.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            {!guardado && <option value={p.id}>Padrão novo</option>}
          </select>
        </Campo>
        <Campo rotulo="Nome">
          <input key={p.id} className="seletor-campo" aria-label="Nome do padrão" autoFocus={!guardado} maxLength={60} value={p.nome} placeholder="DTF UV brilho, sublimação…" onChange={(e) => { setRecado(null); setP({ ...p, nome: e.target.value }); }} />
        </Campo>
        {/* O novo começa igual ao que está aberto. */}
        <button type="button" className="seletor-campo" onClick={() => void trocar({ ...p, id: padraoNovo("").id, nome: "" })}>
          <Icone referencia="icones.svg#plus" className="size-[15px]" />
          Adicionar
        </button>
        <button type="button" className="seletor-campo" title="Excluir este padrão" aria-label="Excluir este padrão" disabled={!!guardado && padroes.length < 2} onClick={() => void tirar()}>
          <Icone referencia="icones.svg#trash-2" className="size-[15px]" />
        </button>
      </div>

      <div className="padrao-abas-altas" role="tablist" aria-label="Ajustes do padrão">
        {ABAS.map(([nome, icone]) => (
          <button key={nome} type="button" role="tab" aria-selected={nome === aba} onClick={() => setAba(nome)}>
            <Icone referencia={icone} className="size-[22px]" />
            {nome}
          </button>
        ))}
      </div>
      <div className="padrao-corpo" role="tabpanel" aria-label={aba}>{corpo()}</div>

      <footer>
        <span role="status">{recado}</span>
        <button type="button" className="seletor-campo" onClick={aoFechar}>Cancelar</button>
        <button type="button" className="seletor-campo principal" onClick={guardar}>Salvar</button>
      </footer>
    </JanelaSolta>
  );
}

/** Uma etapa dos ajustes; elas ficam lado a lado. */
export function Etapa({ n, titulo, largo, children }: { n: number; titulo: string; largo?: boolean; children: ReactNode }) {
  return (
    <section aria-label={titulo} className={`padrao-etapa${largo ? " larga" : ""}`}>
      <h3><span aria-hidden="true">{n}</span>{titulo}</h3>
      {children}
    </section>
  );
}

export function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return <div className="padrao-campo"><span>{rotulo}</span>{children}</div>;
}

/** O número vale enquanto se digita; ao sair do campo, volta para dentro da faixa. */
export function Numero({ nome, unidade, valor, min, max, passo = 1, vazio, mudar }: {
  nome: string; unidade: string; valor: number | null; min: number; max: number; passo?: number;
  /** O que o campo vazio quer dizer; sem isto, ele não pode ficar vazio. */
  vazio?: string;
  mudar: (v: number | null) => void;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  const lido = (t: string) => (t.trim() === "" || !Number.isFinite(+t) ? null : Math.min(max, Math.max(min, +t)));
  return (
    <span className="seletor-campo padrao-numero">
      <input
        type="number"
        aria-label={`${nome}, em ${unidade}`}
        min={min}
        max={max}
        step={passo}
        placeholder={vazio}
        value={texto ?? valor ?? ""}
        onChange={(e) => {
          setTexto(e.target.value);
          const v = lido(e.target.value);
          if (v !== null || vazio) mudar(v);
        }}
        onBlur={() => setTexto(null)}
      />
      {unidade}
    </span>
  );
}

function Tinta({ cor, nome, rotulo = nome, valor, mudar }: { cor: string; nome: string; rotulo?: string; valor: number; mudar: (v: number) => void }) {
  return (
    <div className="padrao-tinta" data-tinta={cor}>
      <span>{rotulo}</span>
      <input type="range" min={0} max={100} aria-label={nome} value={Math.round(valor * 100)} style={{ "--cheio": `${valor * 100}%` } as React.CSSProperties} onChange={(e) => mudar(+e.target.value / 100)} />
      <Numero nome={nome} unidade="%" valor={Math.round(valor * 1000) / 10} min={0} max={100} mudar={(v) => mudar((v ?? 0) / 100)} />
    </div>
  );
}

function Cobertura({ cor, nome, valor, mudar }: { cor: string; nome: string; valor: CoberturaDoRip; mudar: (v: CoberturaDoRip) => void }) {
  return (
    <>
      <Tinta cor={cor} nome={nome} rotulo="Tinta" valor={valor.level} mudar={(level) => mudar({ ...valor, level })} />
      <Campo rotulo="Cobertura">
        <select className="seletor-campo" aria-label={`Cobertura do ${nome.toLowerCase()}`} value={valor.mode} onChange={(e) => mudar({ ...valor, mode: e.target.value as CoberturaDoRip["mode"] })}>
          <option value="solid">Arte inteira</option>
          <option value="density">Opacidade da arte</option>
          <option value="objects">Áreas marcadas</option>
        </select>
      </Campo>
      <Campo rotulo="Recuo"><Numero nome={`Recuo do ${nome.toLowerCase()}`} unidade="mm" valor={valor.choke} min={-5} max={20} passo={0.01} mudar={(v) => mudar({ ...valor, choke: v ?? 0 })} /></Campo>
    </>
  );
}
