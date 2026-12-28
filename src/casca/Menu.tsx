/**
 * O MENU DO PROGRAMA — as abas ao lado do nome, na barra da janela.
 *
 * Até 2026-12-27 isto era uma barra lateral; o dono pediu as telas em cima, e
 * depois na mesma linha do nome. No navegador (desenvolvimento) não há barra
 * da janela, e o menu é uma linha no alto da página.
 *
 * À esquerda, as telas de trabalho, na ordem de `src/rotas.ts` (este arquivo
 * não sabe o que é molde ou encaixe: só desenha a tabela). À direita, o que
 * não é trabalho: tema, Sobre, Configurações, a empresa e Sair.
 *
 * Cada aba é um `<NavLink>`, um `<a>` de verdade: mostra o endereço ao
 * passar por cima e é anunciada como link por um leitor de tela. Quem marca a
 * aberta é o próprio router. Numa janela estreita os ícones das abas saem
 * primeiro; se ainda faltar lugar, a linha corre para o lado.
 */

import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, NavLink } from "react-router-dom";
import { lugarDoMenu, naJanela } from "./BarraDaJanela";
import { Icone } from "./Icone";
import { usePadraoDeTrabalho } from "./PadraoDeTrabalho";
import { iniciais, type Usuario } from "./usuario";
import { GRUPOS, telasDoGrupo, type Tela } from "../rotas";
import { VENDIDOS_A_PARTE, useEscopos, useForaDoPlano } from "./Escopos";
import { useTema } from "../estado/tema";
import { useRisco } from "../estado/risco";
import { RIP_LIGADO } from "../estado/saidaDoRip";
import { RelatorioDoEncaixe } from "../telas/RelatorioDoEncaixe";

const JanelaDoRisco = lazy(() => import("../telas/corte/JanelaDoRisco").then((m) => ({ default: m.JanelaDoRisco })));

/** O traço da tela aberta desliza do nome antigo para o novo (pedido do dono, 2026-12-28). */
function useTracoQueDesliza() {
  const lista = useRef<HTMLElement>(null);
  const antes = useRef<{ aba: Element; x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const aba = lista.current?.querySelector<HTMLElement>(".aba.aberta");
    const de = antes.current;
    if (!aba) { antes.current = null; return; }
    if (de?.aba === aba) return;
    const agora = { aba, x: aba.offsetLeft, w: aba.offsetWidth };
    antes.current = agora;
    if (!de || !agora.w || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    aba.animate([
      { opacity: 1, transformOrigin: "0 0", transform: `translateX(${de.x - agora.x}px) scaleX(${de.w / agora.w})` },
      { opacity: 1, transformOrigin: "0 0", transform: "none" },
    ], { duration: 260, easing: "cubic-bezier(.3, .8, .3, 1)", pseudoElement: "::after" });
  });
  return lista;
}

interface Props {
  /**
   * Quem está usando, vindo de cima: a casca já lê a sessão, e um segundo hook
   * faria um segundo pedido para saber a mesma coisa. `null` é ninguém logado.
   */
  usuario: Usuario | null;
  /** Sai da conta, direto, sem perguntar (pedido do dono em 2026-10-21). */
  aoSair: () => void;
}

/** O que cada papel lê no balão da conta. */
const PAPEL: Record<string, string> = {
  dono: "Usuário master",
  admin: "Administrador",
  operador: "Funcionário",
  leitor: "Consulta",
};

const classeDaAcao = ({ isActive }: { isActive: boolean }) => `aba-acao${isActive ? " aberta" : ""}`;

export function Menu({ usuario, aoSair }: Props) {
  /*
    O QUE NÃO ESTÁ NO PLANO NEM APARECE. Sem resposta sobre o plano (`null`),
    tudo aparece: não esconder o programa de quem pagou.

    A exceção é o que se vende à parte (`VENDIDOS_A_PARTE`): aparece com o
    cadeado, porque a tela trancada é onde se compra. Escondida, ninguém
    chegaria lá.
  */
  const escopos = useEscopos();
  const noPlano = (tela: Tela) => !tela.escopo || escopos === null || escopos.includes(tela.escopo)
    || VENDIDOS_A_PARTE.has(tela.escopo);
  const telas = GRUPOS.flatMap((grupo) => telasDoGrupo(grupo.nome)).filter(noPlano);

  useLocation(); // trocou de tela: o traço anda
  const lista = useTracoQueDesliza();
  const padrao = usePadraoDeTrabalho();
  const risco = useRisco((e) => e.aberta);
  const [relatorio, setRelatorio] = useState(false);
  const menu = (
    <header className="abas-do-programa">
      <nav ref={lista} aria-label="Telas" className="abas-lista">
        {telas.map((tela) => <Aba key={tela.nome} tela={tela} />)}
      </nav>

      {RIP_LIGADO && padrao.seletor}

      <div className="abas-acoes">
        <BotaoDoTema />
        <NavLink to="/sobre" title="Sobre o Optmize e suporte" aria-label="Sobre e suporte" className={classeDaAcao}>
          <Icone referencia="icones.svg#life-buoy" className="size-[17px]" />
        </NavLink>
        <button type="button" onClick={() => setRelatorio(true)} title="Relatório: contorno contra quadrado no período" aria-label="Relatório" className="aba-acao">
          <Icone referencia="icones.svg#file-text" className="size-[17px]" />
        </button>
        <NavLink to="/conta" title="Configurações" aria-label="Configurações" className={classeDaAcao}>
          <Icone referencia="icones.svg#settings" className="size-[17px]" />
        </NavLink>

        {/* A EMPRESA em primeiro, e não a pessoa: quem compra é a empresa. */}
        {usuario && (
          <>
            <span
              className="abas-conta"
              title={[usuario.empresa, usuario.nome, PAPEL[usuario.papel] || "Conectado"].filter(Boolean).join(" · ")}
            >
              {usuario.logo ? (
                <img src={usuario.logo} alt="" className="size-7 shrink-0 rounded-lg bg-white object-contain p-0.5" />
              ) : (
                <span aria-hidden="true" className="menu-avatar grid size-7 shrink-0 place-items-center rounded-lg text-[11px] text-ambar-tinta">
                  {iniciais(usuario.empresa || usuario.nome)}
                </span>
              )}
              <span className="abas-conta-nome">{usuario.empresa || usuario.nome}</span>
            </span>
            <button type="button" onClick={aoSair} title="Sair da conta" aria-label="Sair da conta" className="aba-acao sair">
              <Icone referencia="icones.svg#log-out" className="size-[17px]" />
            </button>
          </>
        )}
      </div>
    </header>
  );
  return <>{naJanela() ? createPortal(menu, lugarDoMenu) : menu}{padrao.janela}{risco && <Suspense><JanelaDoRisco key={risco.area} aberta={risco} /></Suspense>}{relatorio && <RelatorioDoEncaixe aoFechar={() => setRelatorio(false)} />}</>;
}

/**
 * CLARO OU ESCURO, num clique. O ícone é o tema que está valendo; o clique
 * troca para o outro, com o círculo de `estado/tema.ts` saindo do botão. No
 * modo "Sistema" vale o que o Windows está mostrando agora, e o clique passa a
 * fixar o oposto.
 */
function BotaoDoTema() {
  const modo = useTema((e) => e.modo);
  const escolher = useTema((e) => e.escolher);
  const escuro = modo === "sistema" ? document.documentElement.dataset.tema !== "claro" : modo === "escuro";
  const dica = escuro ? "Mudar para o tema claro" : "Mudar para o tema escuro";

  return (
    <button
      type="button"
      onClick={(e) => escolher(escuro ? "claro" : "escuro", { x: e.clientX, y: e.clientY })}
      title={dica}
      aria-label={dica}
      className="aba-acao"
    >
      <Icone referencia={escuro ? "icones.svg#moon" : "icones.svg#sun"} className="size-[17px]" />
    </button>
  );
}

/**
 * Uma aba. Componente por causa do cadeado: saber se a tela está no plano é
 * pergunta de hook (`useForaDoPlano`), e hook não se chama dentro de um `map`.
 */
function Aba({ tela }: { tela: Tela }) {
  const trancada = useForaDoPlano(tela);
  return (
    <NavLink
      draggable={false}
      to={`/${tela.nome}`}
      title={`${tela.rotulo} — ${trancada ? "não está no seu plano" : tela.apoioMenu}`}
      className={({ isActive }) => `aba${isActive ? " aberta" : ""}${trancada ? " trancada" : ""}`}
    >
      {trancada && <Icone referencia="icones.svg#lock" className="aba-icone" />}
      <span>{tela.rotulo}</span>
    </NavLink>
  );
}
