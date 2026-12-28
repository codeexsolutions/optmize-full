/**
 * ===========================================================================
 * CORTE — a engenharia do corte têxtil, da ordem ao risco
 * ===========================================================================
 *
 * O caminho é o que a Audaces ensinou à confecção: a modelagem graduada, a
 * ordem por cor e tamanho, o plano de enfesto (que risco, quantas camadas), o
 * risco de cada enfesto, e o consumo previsto contra o real.
 *
 * Tecido aberto, em camadas todas viradas para o mesmo lado: por isso o par
 * espelhado vai inteiro dentro do risco. Tubular e enfesto face a face ainda
 * não existem aqui.
 */
import { useCallback, useEffect, useState } from "react";
import { corteApi, type MoldeNaLista, type Ordem, type OrdemNaLista, type Tecido } from "../api/corte";
import { Botao } from "../casca/Botao";
import { useDialogo } from "../casca/Dialogo";
import { Icone } from "../casca/Icone";
import { mensagem } from "./corte/campos";
import { FormularioDaOrdem } from "./corte/FormularioDaOrdem";
import { Modelagens } from "./corte/Modelagens";
import { OrdemAberta } from "./corte/OrdemAberta";
import { Tecidos } from "./corte/Tecidos";

type Parte = "ordens" | "modelagens" | "tecidos";
const PARTES: { id: Parte; nome: string; icone: string }[] = [
  { id: "ordens", nome: "Ordens", icone: "icones.svg#layers" },
  { id: "modelagens", nome: "Modelagens", icone: "icones.svg#shapes" },
  { id: "tecidos", nome: "Tecidos", icone: "icones.svg#ruler" },
];

const andamento = (o: OrdemNaLista) => (o.situacao === "cortada" ? "Cortada"
  : o.enfestos === 0 ? "Sem plano" : o.cortados > 0 ? `${o.cortados} de ${o.enfestos} cortados` : `${o.riscos} de ${o.enfestos} riscados`);

export function Corte() {
  const dialogo = useDialogo();
  const [parte, setParte] = useState<Parte>("ordens");
  const [ordens, setOrdens] = useState<OrdemNaLista[]>([]);
  const [moldes, setMoldes] = useState<MoldeNaLista[]>([]);
  const [tecidos, setTecidos] = useState<Tecido[]>([]);
  const [ordem, setOrdem] = useState<Ordem | null>(null);
  const [formulario, setFormulario] = useState<{ ordem: Ordem | null } | null>(null);
  const [erro, setErro] = useState("");
  const [pronto, setPronto] = useState(false);

  const recarregar = useCallback(async () => {
    try {
      const [o, m, t] = await Promise.all([corteApi.ordens(), corteApi.moldes(), corteApi.tecidos()]);
      setOrdens(o); setMoldes(m); setTecidos(t); setErro(""); setPronto(true);
    } catch (e) { setErro(mensagem(e)); }
  }, []);
  useEffect(() => { void recarregar(); }, [recarregar]);

  const abrir = async (id: number) => {
    try { setOrdem(await corteApi.ordem(id)); setParte("ordens"); } catch (e) { setErro(mensagem(e)); }
  };
  const mudou = (o: Ordem) => { setOrdem(o); void recarregar(); };
  const apagar = async () => {
    if (!ordem || !await dialogo.confirmar(`A ordem ${ordem.numero}, os planos e os riscos dela são apagados.`, { titulo: "Apagar ordem", confirmar: "Apagar", perigoso: true })) return;
    try { await corteApi.apagarOrdem(ordem.id); setOrdem(null); await recarregar(); } catch (e) { await dialogo.avisar(mensagem(e), { perigoso: true }); }
  };
  const sugestao = String(Math.max(0, ...ordens.map((o) => parseInt(o.numero, 10) || 0)) + 1).padStart(4, "0");
  const falta: Parte | null = moldes.length === 0 ? "modelagens" : tecidos.length === 0 ? "tecidos" : null;

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      <aside className="galeria-lateral flex w-72 shrink-0 flex-col overflow-hidden border-r border-linha">
        <div className="shrink-0 border-b border-linha p-4">
          <h1 className="m-0 mb-3 flex items-center gap-2 font-titulo text-lg text-tinta"><Icone referencia="icones.svg#scissors" className="size-5 text-ambar" />Corte</h1>
          <nav className="flex flex-col gap-1" aria-label="Partes do Corte">
            {PARTES.map((p) => (
              <button key={p.id} type="button" aria-current={parte === p.id ? "page" : undefined} onClick={() => setParte(p.id)}
                className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors ${parte === p.id ? "bg-[var(--accent-soft)] text-ambar" : "text-tinta-fraca hover:bg-[var(--surface-hover)]"}`}>
                <Icone referencia={p.icone} className="size-4" />{p.nome}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <span className="text-[11.5px] text-tinta-apagada">Ordens de corte</span>
          <Botao tamanho="pequeno" jeito="fantasma" disabled={!pronto || !!falta} onClick={() => setFormulario({ ordem: null })}>Nova</Botao>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {pronto && ordens.length === 0 && <p className="m-0 px-2 text-[12px] text-tinta-apagada">Nenhuma ordem ainda.</p>}
          {ordens.map((o) => (
            <button key={o.id} type="button" onClick={() => void abrir(o.id)}
              className={`mb-1 block w-full rounded-lg px-2.5 py-2 text-left ${ordem?.id === o.id && parte === "ordens" ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-hover)]"}`}>
              <span className="flex justify-between gap-2 text-[13px] text-tinta"><span className="truncate">{o.numero}{o.cliente ? ` · ${o.cliente}` : ""}</span><span className="shrink-0 font-mono text-[12px] text-tinta-fraca">{o.unidades} un</span></span>
              <span className="flex justify-between gap-2 text-[11.5px] text-tinta-apagada"><span className="truncate">{o.molde}</span><span className="shrink-0">{andamento(o)}</span></span>
            </button>
          ))}
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {erro && <p role="alert" className="m-4 mb-0 text-[13px] text-alerta">{erro}</p>}
        {parte === "modelagens" && <Modelagens moldes={moldes} recarregar={recarregar} />}
        {parte === "tecidos" && <Tecidos tecidos={tecidos} recarregar={recarregar} />}
        {parte === "ordens" && (ordem
          ? <OrdemAberta key={ordem.id} ordem={ordem} aoMudar={mudou} aoEditar={() => setFormulario({ ordem })} aoApagar={() => void apagar()} />
          : pronto && (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="max-w-sm">
                <p className="m-0 mb-4 text-[14px] text-tinta-fraca">
                  {falta === "modelagens" ? "Comece pela modelagem: importe o molde graduado." : falta === "tecidos" ? "Agora cadastre o tecido: a largura e a gramatura entram na conta." : ordens.length ? "Escolha uma ordem na lista, ou crie uma nova." : "Tudo pronto para a primeira ordem de corte."}
                </p>
                <Botao jeito="primario" onClick={() => (falta ? setParte(falta) : setFormulario({ ordem: null }))}>{falta === "modelagens" ? "Ir para Modelagens" : falta === "tecidos" ? "Ir para Tecidos" : "Nova ordem"}</Botao>
              </div>
            </div>
          ))}
      </main>

      {formulario && <FormularioDaOrdem ordem={formulario.ordem} sugestao={sugestao} moldes={moldes} tecidos={tecidos} aoFechar={() => setFormulario(null)}
        aoGravar={(o) => { setFormulario(null); setParte("ordens"); mudou(o); }} />}
    </div>
  );
}
