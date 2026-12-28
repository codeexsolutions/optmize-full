/**
 * ===========================================================================
 * CASCA — a moldura que fica de pé enquanto as telas passam
 * ===========================================================================
 *
 * As abas no alto, o cabeçalho embaixo delas, a tela da rota no miolo. Não sabe o que
 * é molde, encaixe ou projeto: só qual linha da tabela de rotas está aberta.
 *
 * Ela é a rota-mãe do `react-router`, e não um componente que o `App` desenha
 * por fora. A diferença importa: o `<Outlet/>` troca só o miolo, então o menu
 * e o cabeçalho não são remontados a cada navegação — e, mais importante, o
 * `<Producao/>` abaixo continua montado o tempo todo.
 *
 * ---------------------------------------------------------------------------
 * POR QUE A PRODUÇÃO MORA AQUI, E NÃO NUMA ROTA
 * ---------------------------------------------------------------------------
 *
 * O editor de produção (Moldes, Projetos, Encaixe, Cor) guarda em memória as
 * artes já lidas — imagens decodificadas, máscaras de silhueta, o resultado do
 * último encaixe. Isso é trabalho de minutos, e desmontá-lo ao trocar de tela
 * jogaria tudo fora. Então ele fica montado sempre e se esconde quando não é a
 * vez dele; as rotas daquelas quatro telas não desenham nada por conta própria
 * (ver `App.tsx`).
 *
 * Quando as três telas imperativas virarem React de verdade, o que sobra deste
 * arranjo é a memória — que passa a ser estado num provedor, e este `hidden`
 * some junto com o `controlador.js`.
 */

import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { Menu } from "./Menu";
import { Entrar } from "../telas/Entrar";
import { encerrarEntrada, tocarAbertura, tocarSaida } from "../telas/Entrada";
import { Espera } from "../telas/Espera";
import { CobrancaDoDia10 } from "./CobrancaDoDia10";
import { ProvedorDeEscopos } from "./Escopos";
import { useSessao } from "./usuario";
import { ProvedorDeDialogo } from "./Dialogo";
import { Cabecalho, ProvedorDoEspacoDoCabecalho } from "./Cabecalho";
import { Producao } from "../producao/Producao";
import { adiantarTelas, TELAS, useTelaAtual, type NomeDeTela } from "../rotas";

export function Casca() {
  const tela = useTelaAtual();

  // A tela nova entra pelo lado em que ela está no menu, para a troca ser vista.
  // Sem esmaecer: partir do transparente mostrava o fundo escuro, e piscava.
  const miolo = useRef<HTMLDivElement>(null);
  const telaDeAntes = useRef(tela.nome);
  useLayoutEffect(() => {
    const lugar = (nome: NomeDeTela) => TELAS.findIndex((t) => t.nome === nome);
    const lado = Math.sign(lugar(tela.nome) - lugar(telaDeAntes.current));
    telaDeAntes.current = tela.nome;
    if (!lado || !miolo.current?.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    miolo.current.animate(
      [{ transform: `translateX(${lado * 32}px)` }, { transform: "none" }],
      { duration: 240, easing: "cubic-bezier(.2, .8, .2, 1)" });
  }, [tela.nome]);
  const navegar = useNavigate();
  /** O espaço à direita do cabeçalho, onde as telas põem abas e ações. */
  const [espacoDoCabecalho, setEspacoDoCabecalho] = useState<HTMLElement | null>(null);

  const irPara = (nome: NomeDeTela) => navegar(`/${nome}`);

  /*
   * ===========================================================================
   * AS TELAS DE BANCADA: SEM CABEÇALHO E SEM FOLGA
   * ===========================================================================
   *
   * Duas telas não são documento, são BANCADA — uma coluna de um lado, a área
   * de trabalho do outro, as duas medindo-se pela janela:
   *
   *   ENCAIXE    a lista de peças e a mesa do risco;
   *   PROJETOS   a árvore de clientes e o projeto aberto.
   *
   * Num arranjo desses o cabeçalho cobra 57px de altura para repetir a palavra
   * que o menu já mostra acesa, e a folga em volta rouba mais 30 de cada lado
   * — com ela, a coluna da esquerda pareceria um cartão solto no meio da tela
   * em vez da lateral que ela é.
   *
   * Sem os dois, o que sobra para a bancada é a janela inteira, sem `calc()`
   * nenhum. E sem rolagem de página: o que não couber é problema de quem está
   * dentro — a lista rola sozinha, a mesa se ajusta —, nunca da página.
   *
   * Era assim na casca antiga, para o Encaixe
   * (`.producao[data-tela="encaixe"] .pageheader`, em producao.css).
   */
  // Quem está usando. Lido UMA vez aqui e passado adiante — ver a prop
  // `usuario` do Menu para por que a barra não lê sozinha.
  const sessao = useSessao();

  /*
    A ENTRADA SE ABRE QUANDO JÁ HÁ O QUE REVELAR.

    O login toca a passagem e só então pede a sessão; esta é a outra ponta:
    com o programa (ou a espera do pagamento) já desenhado atrás, a camada
    cresce e dissolve. Um quadro depois do efeito, e não no efeito, para o
    navegador ter pintado a tela nova antes de a camada começar a sair. Ver
    `telas/Entrada.tsx`.
  */
  const dentro = sessao.estado === "dentro" || sessao.estado === "bloqueado";

  // As outras telas chegam com o programa parado: o primeiro clique numa delas
  // não mostra mais o "Abrindo…" no lugar da tela.
  useEffect(() => {
    if (sessao.estado !== "dentro") return;
    const espera = window.setTimeout(() => void adiantarTelas().catch(() => {}), 2500);
    return () => window.clearTimeout(espera);
  }, [sessao.estado]);

  const nomeDeQuemEntrou = sessao.usuario?.nome ?? "";
  useEffect(() => {
    if (!dentro) return;
    /*
      O PROGRAMA ACABOU DE ABRIR, JÁ LOGADO: a mesma entrada do login, por
      cima da tela que está montando atrás. Ela se fecha sozinha no fim; se a
      passagem já estava no ar (veio do login), fecha como sempre.
    */
    if (tocarAbertura(nomeDeQuemEntrou)) return;
    const quadro = requestAnimationFrame(() => encerrarEntrada());
    return () => cancelAnimationFrame(quadro);
    // O nome fica de fora de propósito: trocar de nome depois não reabre nada.
  }, [dentro]);

  /**
   * Sair da conta, já confirmado.
   *
   * QUEM PERGUNTA É O MENU, e não esta função — e a divisão tem um motivo
   * mecânico: o diálogo da casca é lido por `useDialogo()`, que só funciona
   * DENTRO do `<ProvedorDeDialogo>`. Esta função mora no componente que
   * RENDERIZA o provedor, então daqui o contexto ainda não existe. O menu está
   * dentro dele e pergunta sem dificuldade nenhuma.
   */
  async function sair() {
    /*
      A SAÍDA TOCA JUNTO COM O PEDIDO ao servidor, e a sessão só é relida
      quando os dois terminaram: o "Até logo" cobre a troca do programa pelo
      login, e o login fecha a camada assim que aparece (ver
      `telas/Entrada.tsx`).
    */
    const passagem = tocarSaida(sessao.usuario?.nome ?? "");
    try {
      await fetch("/api/sessao/sair", { method: "POST" });
    } finally {
      await passagem;
      // Mesmo se o pedido falhar, relê: o estado da tela tem de acompanhar o
      // do servidor, e é ele quem manda.
      sessao.recarregar();
    }
  }

  const bancada = tela.nome === "encaixe" || tela.nome === "projetos"
    || tela.nome === "reposicao" || tela.nome === "digitalizar"
    || tela.nome === "corte";

  /*
   * ===========================================================================
   * O PORTÃO DA CONTA
   * ===========================================================================
   *
   * Desde 2026-09-21 o Optmize pede conta para abrir.
   *
   * "carregando" não desenha nada, e é de propósito: a resposta de
   * `/api/sessao/eu` vem do servidor local e chega em milissegundos, mas
   * piscar a tela de entrar na cara de quem já entrou é pior do que meio
   * segundo de tela vazia.
   *
   * ISTO, SOZINHO, NÃO SERIA SEGURANÇA: é a TELA que se esconde. A trava de
   * verdade é a de `servidor/server.js`, que não deixa `/api/*` responder sem
   * a conta liberada nesta máquina — a tela só acompanha o que ela decide.
   */
  if (sessao.estado === "carregando") return null;

  if (sessao.estado === "fora") return <Entrar aoEntrar={sessao.recarregar} aviso={sessao.aviso} />;

  /*
    O TERCEIRO ESTADO: entrou, e ainda não pode trabalhar.

    Antes eram dois — fora e dentro —, e quem cadastrava num plano pago
    entrava e via o programa inteiro com a assinatura pendente, enquanto a
    tela de cadastro prometia o contrário. Quem decide é o backend; esta linha
    só obedece.
  */
  if (sessao.estado === "bloqueado" && sessao.acesso) {
    return (
      <Espera
        acesso={sessao.acesso}
        nome={sessao.usuario?.nome ?? ""}
        aoConferir={sessao.conferir}
        aoSair={sair}
      />
    );
  }

  /*
   * O provedor do diálogo envolve a casca inteira: a caixa de confirmar e a de
   * perguntar são de quem estiver na frente, e uma tela não deveria precisar
   * montar a sua para poder perguntar alguma coisa.
   */
  return (
    /*
      OS ESCOPOS ENVOLVEM TUDO porque duas peças precisam deles e elas estão
      em lugares distantes: o MENU, para pôr o cadeado, e a ROTA, para trocar
      a tela pelo aviso. Passar por propriedade atravessaria meia dúzia de
      componentes que não têm nada com plano nenhum.
    */
    <ProvedorDeEscopos escopos={sessao.acesso?.escopos ?? null}>
    <ProvedorDeDialogo>
    <ProvedorDoEspacoDoCabecalho value={espacoDoCabecalho}>
    <div data-tela={tela.nome} className="app-react flex h-screen flex-col overflow-hidden bg-fundo font-texto text-tinta antialiased">
      <Menu usuario={sessao.usuario} aoSair={sair} />

      {/*
        A casca ocupa a janela e não rola. O cabeçalho fica parado no alto e o
        que sobra é do miolo — assim uma tela que precise da altura toda a
        recebe pronta, em vez de descontar o topo numa conta de viewport.
      */}
      {/*
        A TARJA DAS ÚLTIMAS 12 HORAS SEM CONTATO. Sem ela, o programa
        trancaria de surpresa no meio de um pedido; com ela, há um expediente
        inteiro para alguém olhar a internet. Ver `tarja()` em sessao.js.
      */}
      {sessao.tarja && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-70 max-w-[min(92vw,640px)] -translate-x-1/2 rounded-[9px] border border-atencao/50 bg-painel px-4 py-2.5 text-center text-sm text-tinta shadow-lg shadow-black/40"
        >
          {sessao.tarja}
        </div>
      )}

      <main className="pagina-aurora flex min-h-0 flex-1 flex-col overflow-hidden">
        {!bancada && <Cabecalho tela={tela} refDoEspaco={setEspacoDoCabecalho} />}

        {/*
          O miolo é uma COLUNA de altura total. Quem rola, no caso comum, é a
          tela lá dentro: o cartão marcado com `preencher` cresce até o pé da
          janela e corre por dentro.

          O `overflow-y-auto` continua aqui como rede: tela sem cartão que
          preenche (as de leitura corrida, como Macros) flui como sempre fluiu
          e rola a página. Sem ele, uma tela mais alta que a janela seria
          cortada sem barra nenhuma.

          A diferença aparece numa lista comprida: rolando a página, o título e
          o filtro sobem e somem; rolando o cartão, eles ficam parados e só a
          lista corre. Num painel que fica aberto o dia inteiro num monitor da
          produção, é a segunda coisa que se espera.
        */}
        <div
          ref={miolo}
          className={[
            "flex min-h-0 flex-1 flex-col",
            bancada
              ? "overflow-hidden"
              // O respiro do corpo das páginas do Flow (`PAGE_PAD`), alinhado à esquerda.
              : "overflow-y-auto px-4 py-3 lg:px-6 lg:py-4",
          ].join(" ")}
        >
          {/*
            As telas da rota vão DENTRO da `Producao`, e não ao lado dela: é lá
            que mora o provedor da ponte com o controlador imperativo, e a tela
            de Projetos ainda precisa dele para levar um trabalho ao Encaixe. O
            que a `Producao` desenha por conta própria continua escondido
            quando a tela da vez não é dela.

            O `<Suspense>` é a espera das telas que chegam sob demanda (ver o
            `lazy` em `rotas.ts`). É uma linha de texto e não um esqueleto da
            tela: o pedaço baixa em milésimos numa máquina da fábrica, e um
            desenho piscando ali chamaria mais atenção do que a troca de tela.
          */}
          <Producao pagina={tela.nome} irPara={irPara}>
            <Suspense fallback={<p className="p-6 text-sm text-tinta-apagada">Abrindo {tela.rotulo}…</p>}>
              <Outlet />
            </Suspense>
          </Producao>
        </div>
      </main>
      {/*
        A COBRANÇA DO DIA 10: por cima do programa, sem trancar nada. Ver
        `CobrancaDoDia10.tsx` — só o dono paga; o operador não vê.
      */}
      {sessao.acesso?.cobrar && sessao.usuario?.papel === "dono" && (
        <CobrancaDoDia10 aoConferir={sessao.conferir} />
      )}
    </div>
    </ProvedorDoEspacoDoCabecalho>
    </ProvedorDeDialogo>
    </ProvedorDeEscopos>
  );
}
