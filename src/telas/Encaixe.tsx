/** Estrutura React; listas e canvas são controlados pelo módulo de produção. */
import { memo } from "react";
import { BotaoComoUsarDa } from "../casca/ComoUsar";
import { BotaoRelatorioDoEncaixe } from "./RelatorioDoEncaixe";
import { BotaoDiagnosticoDoEncaixe } from "./DiagnosticoDoEncaixe";
export const Encaixe = memo(function Encaixe() { return <><div className="page h-full" data-page="encaixe">



<div className="bancada-encaixe flex flex-col gap-3 tela:min-h-0 tela:flex-1 tela:flex-row">



<aside className="bancada-coluna flex max-h-[60vh] w-full shrink-0 flex-col overflow-hidden rounded-xl border border-linha bg-painel tela:max-h-none tela:w-80">



<div className="barra-bancada flex shrink-0 items-center justify-between gap-2 border-b border-linha bg-painel-suave">

<span className="flex min-w-0 items-baseline gap-2">

<span className="eyebrow shrink-0">
{"Arquivos"}
</span>

<span id="encaixe-contagem" className="truncate font-mono text-[10px] text-tinta-apagada">
{"0 · 0 cóp."}
</span>

</span>


</div>



<div id="encaixe-qtd-lote" className="hidden shrink-0 items-center gap-1.5 border-b border-linha px-3 py-1.5">

<label htmlFor="encaixe-qtd-todas" className="shrink-0 text-[10px] text-tinta-apagada">
{"Qtd de cada"}
</label>

<input type="number" id="encaixe-qtd-todas" min="1" step="1" placeholder="40" className="w-14! shrink-0 rounded border border-linha bg-painel px-1! py-0.5! text-center font-mono text-[11px] text-tinta focus:border-[var(--accent-line)] focus:outline-none" />

<button type="button" id="btn-encaixe-qtd-todas" className="btn secondary btn-sm flex-1 whitespace-nowrap">
{"Aplicar em todas"}
</button>

</div>

<div id="encaixe-aviso-cor" className="hidden">

</div>



<div id="encaixe-barra-grupo" className="hidden shrink-0 items-center gap-1.5 border-b border-linha bg-painel-suave px-3 py-1.5">

<span id="encaixe-grupo-conta" className="min-w-0 flex-1 truncate text-[10px] text-tinta-apagada">

</span>

<button type="button" id="btn-encaixe-marcar-todas" className="btn secondary btn-sm" title="Marcar todas as peças">
{"Todas"}
</button>

<button type="button" id="btn-encaixe-criar-grupo" className="btn secondary btn-sm">
{"Criar grupo"}
</button>

<button type="button" id="btn-encaixe-tirar-grupo" className="btn secondary btn-sm hidden">
{"Desagrupar"}
</button>

<button type="button" id="btn-encaixe-limpar-selecao" className="btn-x" title="Limpar a seleção">
{"×"}
</button>

</div>

{/*
  O GIRO DAS PEÇAS MARCADAS: a peça que pode girar 90° no meio das que seguem
  o sentido do tecido. Aparece junto com a barra de cima (ver `giroNoLote`,
  em producao/controlador.js).
*/}
<div id="encaixe-giro-lote" className="hidden shrink-0 items-center gap-1 border-b border-linha bg-painel-suave px-3 py-1.5" role="group" aria-label="Giro das peças marcadas">

<span className="shrink-0 text-[10px] text-tinta-apagada">
{"Giro"}
</span>

<button type="button" data-giro-lote="livre" aria-pressed="false" className="btn secondary btn-sm flex-1 whitespace-nowrap px-1! text-[10px]!" title="Pode girar 90°: deita e levanta para caber melhor">
{"Gira 90°"}
</button>

<button type="button" data-giro-lote="180" aria-pressed="false" className="btn secondary btn-sm flex-1 whitespace-nowrap px-1! text-[10px]!" title="Só vira de cabeça para baixo: continua no mesmo eixo do tecido">
{"Só 180°"}
</button>

<button type="button" data-giro-lote="fixa" aria-pressed="false" className="btn secondary btn-sm flex-1 whitespace-nowrap px-1! text-[10px]!" title="Não gira: segue o sentido do tecido">
{"Não gira"}
</button>

<button type="button" data-giro-lote="padrao" aria-pressed="false" className="btn secondary btn-sm flex-1 whitespace-nowrap px-1! text-[10px]!" title="Volta a seguir o giro escolhido no Optmizar">
{"Padrão"}
</button>

</div>

<div id="encaixe-pecas-body" className="min-h-0 flex-1 overflow-y-auto">

</div>



<div className="shrink-0 space-y-2.5 border-t border-linha p-3">

<p id="encaixe-error" className="hint error hidden m-0!">

</p>

<div id="encaixe-resumo-lateral" className="hidden rounded-xl border border-linha bg-painel-suave p-3">

</div>

{/* O Optmizar na largura inteira e na altura do "Entrar" da entrada (50px):
    é o botão mais apertado da tela, e espremido ao lado dos outros dois ele
    ficava do tamanho de um botão qualquer. */}
<button id="btn-encaixar" className="btn primary min-h-[50px]! w-full justify-center text-[15px]!">
{"Optmizar"}
</button>

<div className="flex items-stretch gap-2">

{/* Com encaixe na tela o botão de cima vira Complementar. Quem juntou mais
    peças à lista e quer refazer o risco inteiro usa este, que só aparece
    nessa hora (ver `atualizarBotaoPrincipal`, em producao/controlador.js). */}
<button id="btn-optmizar-de-novo" className="btn secondary hidden shrink-0 px-3!" type="button" title="Optmizar de novo, refazendo o encaixe com todas as peças da lista" aria-label="Optmizar de novo">
<svg className="size-[15px]" viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#refresh-cw">

</use>
</svg>
</button>

{/* Os três sempre à vista: Optmizar, Arquivos e a lixeira. A lixeira nasce
    desligada e só acende quando há arquivo na lista (ver
    `atualizarPainelDoTrabalho`, em producao/controlador.js). */}
<label className="btn secondary file-label mt-0! min-w-0 flex-1 justify-center gap-1.5 px-3!" title="Adicionar arquivos">
<svg className="size-[15px]" viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#file-plus">

</use>
</svg>
{"Arquivos"}
<input type="file" id="encaixe-files" accept="image/*,.tif,.tiff,.dxf,.plt,.hpgl,.svg,.pdf" multiple={true} className="hidden" />
</label>

<button id="btn-limpar-pecas" className="btn secondary shrink-0 px-3!" type="button" disabled={true} title="Limpar a lista" aria-label="Limpar a lista">

<svg className="size-[15px]" viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#trash-2">

</use>
</svg>

</button>

</div>

</div>

</aside>



<section className="bancada-mesa flex min-h-[60vh] min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-linha bg-painel tela:min-h-[380px]">



<div className="barra-bancada flex shrink-0 items-center gap-3 border-b border-linha bg-painel-suave">

{/* As áreas de trabalho, em abas: quem desenha é o controlador (ver "AS ÁREAS DE TRABALHO"). */}
<div id="encaixe-areas" className="encaixe-areas" role="toolbar" aria-label="Áreas de trabalho">

</div>

<p id="encaixe-andamento" className="hint hidden m-0! min-w-0 truncate">

</p>






<span className="ml-auto flex shrink-0 items-center gap-0.5">

<BotaoDiagnosticoDoEncaixe />

<BotaoRelatorioDoEncaixe />

<BotaoComoUsarDa nome="encaixe" className="mr-2" />

<button id="btn-zoom-menos" className="grid size-7 place-items-center rounded-md text-tinta-fraca transition-colors hover:bg-painel hover:text-tinta" type="button" title="Diminuir zoom">

<svg className="size-[14px]" viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#zoom-out">

</use>
</svg>

</button>

<button id="btn-zoom-ajustar" className="w-12 rounded-md py-1 text-center font-mono text-[11px] text-tinta-fraca transition-colors hover:bg-painel hover:text-tinta" type="button" title="Voltar ao tamanho que cabe na tela">
{"100%"}
</button>

<button id="btn-zoom-mais" className="grid size-7 place-items-center rounded-md text-tinta-fraca transition-colors hover:bg-painel hover:text-tinta" type="button" title="Aumentar zoom">

<svg className="size-[14px]" viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#zoom-in">

</use>
</svg>

</button>

</span>

</div>



<div className="relative min-h-0 flex-1">

<div id="encaixe-resultado" className="peer absolute inset-0 hidden flex flex-col overflow-hidden p-3">

<div className="encaixe-canvas-wrap relative">

<canvas id="encaixe-canvas" className="cursor-crosshair">

</canvas>

</div>

</div>



{/*
    A MESA VAZIA — o rolo desenhado antes de existir trabalho.

    Fica ENTRE o risco e o cartão de convite, de propósito: o risco de verdade
    o cobre quando existe (os dois são `absolute inset-0`, e quem vem depois no
    HTML fica por cima — mas o risco só aparece quando deixa de ser `hidden`,
    e aí esta camada já está escondida pela mesma regra), e o cartão flutua por
    cima dele, que é como o painel web faz: o convite não esconde a mídia.

    Quem a acende é a mesma regra de `producao.css` que acende o cartão — ver
    lá o porquê do `!important`. Quem a DESENHA é o `controlador.js`.
*/}
<div className="mesa-midia pointer-events-none absolute inset-0 hidden place-items-center p-3">
<canvas id="encaixe-canvas-vazio">
</canvas>
</div>

<div id="encaixe-mesa-dica" role="button" tabIndex={0} aria-label="Escolher os arquivos do encaixe" title="Clique para escolher os arquivos" className="mesa-dica absolute inset-0 hidden cursor-pointer place-items-center p-6 outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent-line)]">

{/* O CONVITE É UMA ÁREA MARCADA NA PRÓPRIA MESA, e não um cartão por cima
    dela: fundo transparente (a grade aparece), contorno tracejado e as marcas
    de corte nos cantos, como a região de corte riscada no tecido. Ver
    `.mesa-convite` em producao.css. */}
<div className="mesa-convite max-w-sm p-6 text-center">
<span aria-hidden="true" className="mesa-convite-corte mesa-convite-corte-1" />
<span aria-hidden="true" className="mesa-convite-corte mesa-convite-corte-2" />
<span aria-hidden="true" className="mesa-convite-corte mesa-convite-corte-3" />
<span aria-hidden="true" className="mesa-convite-corte mesa-convite-corte-4" />

<span className="mesa-vazia-selo mx-auto grid size-12 place-items-center rounded-xl border border-linha text-tinta-apagada">

<svg className="size-[22px]" viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#blocks">

</use>
</svg>

</span>

<p className="mt-3 mb-0 font-titulo text-base  text-tinta">
{"Arraste seus arquivos aqui"}
</p>

<p className="mt-1 mb-0 text-[0.8rem]  text-ambar">
{"ou clique para escolher"}
</p>

<p className="mt-2 mb-0 text-[0.72rem] leading-relaxed text-tinta-apagada">
{"DXF, PLT, SVG, PDF, PNG ou JPG. Quantidade no nome: "}
<span className="font-mono">
{"frente 5x.png"}
</span>
</p>

</div>

</div>



<section id="encaixe-carregamento" className="encaixe-carregamento hidden" aria-live="polite" aria-busy="false">

<div className="encaixe-loading-caixa">


{/* O poço: as peças caem e vão fechando o risco. É decoração, e por isso
    `aria-hidden` — quem não vê a tela recebe o andamento pelo texto e pela
    barra, que ficam logo abaixo. */}
<div className="encaixe-tetris" aria-hidden="true">
<span >
</span>
<span >
</span>
<span >
</span>
<span >
</span>
<span >
</span>
<span >
</span>
<span >
</span>
</div>

<div className="encaixe-loading-topo">

<div className="encaixe-loading-copy">

<span className="eyebrow" id="encaixe-loading-etapa">
{"Calculando o encaixe"}
</span>

<strong id="encaixe-loading-titulo">
{"Preparando as peças"}
</strong>

<p id="encaixe-loading-detalhe">
{"Aguarde enquanto o sistema organiza o trabalho."}
</p>

</div>

<div className="encaixe-loading-tempo">

<span >
{"Tempo"}
</span>

<strong id="encaixe-loading-tempo">
{"0,0 s"}
</strong>

</div>

</div>

<div className="encaixe-loading-barra" role="progressbar" aria-label="Andamento do encaixe" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>

<span id="encaixe-loading-fill">

</span>

</div>

<div className="encaixe-loading-rodape">

<div className="encaixe-loading-infos">

<span id="encaixe-loading-pecas">
{"0 peças no trabalho"}
</span>

<span className="encaixe-prioridade-badge">
{"Outras telas pausadas"}
</span>

</div>

<button id="btn-parar-busca" className="btn btn-sm btn-finalizar" type="button" title="Encerra a procura e fica com o melhor encaixe achado até aqui">
{"Finalizar"}
</button>

</div>

</div>

</section>

</div>



<div className="flex shrink-0 items-center gap-4 border-t border-linha bg-painel-suave px-3 py-1.5">

<div className="encaixe-stats" id="encaixe-stats">

</div>

<button id="btn-exportar" className="btn primary ml-auto inline-flex h-11 items-center gap-2 px-6! text-[15px]!" type="button" title="PDF em tamanho real, para imprimir e cortar na medida certa" disabled>

<svg className="size-[18px]" viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#file-down">

</use>
</svg>

<span id="btn-exportar-rotulo">
{"Exportar"}
</span>

</button>

</div>



<div className="mesa-rodape shrink-0 border-t border-linha px-3 py-1.5">

<p id="encaixe-sobras" className="hint error hidden m-0! mb-1.5">

</p>

<p id="encaixe-guardado-aviso" className="aviso-guardado hidden">

</p>

</div>

</section>

</div>



{/*
  O MODAL DO EXPORTAR (pedido do dono, 2026-10-27): o PDF de um trabalho
  grande leva minutos, e com só o rótulo do botão mudando o cliente achava que
  tinha travado — clicava de novo, fechava o programa. Aqui cada etapa aparece
  com o número de verdade (artes enviadas, peças no PDF, MB gravados) e o
  pedido de esperar. Quem preenche é `producao/controlador.js`
  ("O ANDAMENTO DO EXPORTAR").
*/}
<div id="modal-exportar" className="modal-fundo modal-animado hidden" role="dialog" aria-modal="true" aria-labelledby="exportar-titulo" aria-describedby="exportar-detalhe">

<div className="modal modal-ajustes modal-exportar">

<div className="ajustes-topo">
<span className="ajustes-selo" aria-hidden="true">
<svg viewBox="0 0 24 24" id="exportar-selo-icone">
<use href="icones.svg#file-down">
</use>
</svg>
</span>
<span className="ajustes-topo-texto">
<h3 id="exportar-titulo">
{"Gerando o PDF"}
</h3>
<p id="exportar-subtitulo">
{"Em tamanho real, com as artes originais"}
</p>
</span>
</div>

<div className="ajustes-corpo exportar-corpo">

<div className="exportar-numero" aria-live="polite">
<span id="exportar-por-cento">{"0"}</span>
<small >{"%"}</small>
</div>

<div className="exportar-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-labelledby="exportar-titulo">
<span id="exportar-barra-cheia" style={{ width: "0%" }}>
</span>
</div>

<p id="exportar-detalhe" className="exportar-detalhe">
{"Começando…"}
</p>

<ol className="exportar-etapas">
<li data-etapa="preparar" data-estado="pendente"><i aria-hidden="true"></i>{"Lendo as artes das peças"}<span className="exportar-etapa-pc"></span></li>
<li data-etapa="enviar" data-estado="pendente"><i aria-hidden="true"></i>{"Enviando as artes"}<span className="exportar-etapa-pc"></span></li>
<li data-etapa="montar" data-estado="pendente"><i aria-hidden="true"></i>{"Montando o PDF peça por peça"}<span className="exportar-etapa-pc"></span></li>
<li data-etapa="gravar" data-estado="pendente"><i aria-hidden="true"></i>{"Gravando o arquivo"}<span className="exportar-etapa-pc"></span></li>
</ol>

<div id="exportar-aviso" className="exportar-aviso">
<svg viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#hourglass">
</use>
</svg>
<span >
<b >{"Aguarde, está andando."}</b>
{" Não feche o Optmize nem clique em Exportar de novo. Trabalho grande leva alguns minutos — enquanto o número acima subir, está tudo certo."}
</span>
</div>

<p id="exportar-tempo" className="exportar-tempo">
{"Tempo: 0:00"}
</p>

</div>

<div className="ajustes-rodape">
<button type="button" id="btn-exportar-fechar" className="btn primary hidden">
{"Fechar"}
</button>
</div>

</div>

</div>


<div id="modal-ajustes" className="modal-fundo modal-animado hidden" role="dialog" aria-modal="true" aria-labelledby="modal-ajustes-titulo">

<div className="modal modal-ajustes">

<div className="ajustes-topo">

<span className="ajustes-selo" aria-hidden="true">

<svg viewBox="0 0 24 24">
<use href="icones.svg#zap">

</use>
</svg>

</span>

<span className="ajustes-topo-texto">

<h3 id="modal-ajustes-titulo">
{"Optmizar"}
</h3>

<p id="ajustes-contagem">
{"0 arquivos · 0 peças no encaixe"}
</p>

</span>

<button type="button" id="btn-fechar-ajustes" className="ajustes-x" title="Fechar" aria-label="Fechar">

<svg viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#x">

</use>
</svg>

</button>

</div>

<div className="ajustes-corpo">

{/* Largura e os dois espaçamentos na MESMA linha, em três colunas iguais. */}
<div className="campo-trio">

<label className="campo-medida">

<span className="campo-rotulo">
{"Largura de mídia"}
</span>

<span className="campo-caixa">

<input type="number" id="encaixe-largura" min="10" step="1" defaultValue="160" />

<span className="campo-unidade">
{"cm"}
</span>

</span>

</label>

<label className="campo-medida">

<span className="campo-rotulo">
{"Espaçamento X"}
</span>

<span className="campo-caixa">

<input type="number" id="encaixe-espaco" min="0" max="10" step="0.1" defaultValue="0.5" />

<span className="campo-unidade">
{"cm"}
</span>

</span>

</label>

<label className="campo-medida">

<span className="campo-rotulo">
{"Espaçamento Y"}
</span>

<span className="campo-caixa">

<input type="number" id="encaixe-espaco-y" min="0" max="10" step="0.1" defaultValue="0.5" />

<span className="campo-unidade">
{"cm"}
</span>

</span>

</label>

</div>

{/*
  CONTORNO EM VOLTA DAS PEÇAS (pedido do dono, 2026-11-16): uma faixa preta
  desta grossura colada por fora de cada peça. Sai na mesa e no PDF, e o
  encaixe reserva o espaço dela. 0 ou vazio = sem contorno. Ver
  motores/bordaDaPeca.js.
*/}
{/*
  A COR DO CONTORNO fica na mesma linha da grossura, num seletor próprio
  (o mesmo `.jeito` do Complementar, em versão compacta). Só as cores da
  lista (`CORES_DA_BORDA`, em motores/bordaDaPeca.js). Quem abre, fecha e
  marca a escolhida é producao/controlador.js ("A COR DO CONTORNO"), pelo
  `data-borda-cor`.
*/}
<div className="campo-bloco" title="Faixa em volta de cada peça. Sai impressa e o encaixe reserva o espaço dela. 0 = sem contorno.">

<label htmlFor="encaixe-borda" className="campo-rotulo">
{"Contorno"}
</label>

<div className="flex items-center gap-2">

<span className="campo-caixa min-w-0 flex-1">

<input type="number" id="encaixe-borda" min="0" max="20" step="0.5" defaultValue="0" placeholder="0" />

<span className="campo-unidade">
{"mm"}
</span>

</span>

<div className="jeito jeito-cor" id="borda-cor-caixa">
<button type="button" id="borda-cor-botao" className="jeito-botao" aria-haspopup="listbox" aria-expanded="false" aria-label="Cor do contorno: Preto">
<span id="borda-cor-amostra" className="cor-amostra" aria-hidden="true" style={{ background: "#000000" }}></span>
<span className="jeito-texto"><b id="borda-cor-nome">{"Preto"}</b></span>
<svg className="jeito-seta" viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#chevron-down"></use></svg>
</button>
<ul className="jeito-lista" id="borda-cor-lista" role="listbox" aria-label="Cor do contorno">
{[
  { nome: "Preto", cor: "#000000" },
  { nome: "Azul", cor: "#0047FF" },
  { nome: "Vermelho", cor: "#E00000" },
  { nome: "Verde limão", cor: "#32CD32" },
  { nome: "Branco", cor: "#FFFFFF" },
].map(({ nome, cor }) => (
<li key={cor} role="option" className="jeito-opcao" data-borda-cor={cor} data-nome={nome} aria-selected={cor === "#000000" ? "true" : "false"} tabIndex={-1}>
<span className="cor-amostra" aria-hidden="true" style={{ background: cor }}></span>
<span className="jeito-texto"><b>{nome}</b></span>
<svg className="jeito-marca" viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#check"></use></svg>
</li>
))}
</ul>
</div>

</div>

</div>






<div className="campo-bloco">

<span className="campo-rotulo">
{"Economia de tecido"}
</span>

<div className="giro-escolha" role="group" aria-label="Economia de tecido">

<button type="button" className="giro-op" data-giro="livre" aria-pressed="false">

<svg viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#rotate-cw">

</use>
</svg>

<b >
{"Máxima"}
</b>

<small >
{"gira 90°"}
</small>

</button>

<button type="button" className="giro-op" data-giro="180" aria-pressed="true">

<svg viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#flip-vertical">

</use>
</svg>

<b >
{"Equilibrada"}
</b>

<small >
{"vira 180°"}
</small>

</button>

</div>

{/*
  SENTIDO ÚNICO: a peça não gira no encaixe e sai toda apontando para o mesmo
  lado. O "A" mostra para onde vai o alto da arte. Por baixo é o giro "fixa"
  do seletor oculto, mais o giro antes do encaixe de cada peça (ver
  `aplicarSentido`, em producao/controlador.js).
*/}
<span className="campo-rotulo sentido-rotulo">
{"Sentido único"}
</span>

<div className="giro-escolha" role="group" aria-label="Sentido único">

<button type="button" className="giro-op sentido-op" data-sentido="0" aria-pressed="false" aria-label="Sentido único: A para cima">
<span className="sentido-a" aria-hidden="true">{"A"}</span>
<small >
{"para cima"}
</small>
</button>

<button type="button" className="giro-op sentido-op" data-sentido="90" aria-pressed="false" aria-label="Sentido único: A para a direita">
<span className="sentido-a" aria-hidden="true" style={{ transform: "rotate(90deg)" }}>{"A"}</span>
<small >
{"para a direita"}
</small>
</button>

<button type="button" className="giro-op sentido-op" data-sentido="180" aria-pressed="false" aria-label="Sentido único: A para baixo">
<span className="sentido-a" aria-hidden="true" style={{ transform: "rotate(180deg)" }}>{"A"}</span>
<small >
{"para baixo"}
</small>
</button>

<button type="button" className="giro-op sentido-op" data-sentido="270" aria-pressed="false" aria-label="Sentido único: A para a esquerda">
<span className="sentido-a" aria-hidden="true" style={{ transform: "rotate(-90deg)" }}>{"A"}</span>
<small >
{"para a esquerda"}
</small>
</button>

</div>

<select id="encaixe-giro-todas" className="campo-oculto" tabIndex={-1} aria-hidden="true" defaultValue="180">

<option value="livre">
{"Máxima"}
</option>

<option value="180">
{"Equilibrada"}
</option>

<option value="fixa">
{"Sentido único"}
</option>

</select>

</div>

<div className="campo-par">

<label className="campo-medida">

<span className="campo-rotulo">
{"Bancada"}
</span>

<span className="campo-caixa">

<input type="number" id="encaixe-comprimento" min="0" step="1" placeholder="sem limite" />

<span className="campo-unidade">
{"cm"}
</span>

</span>

</label>

<label className="campo-medida">

<span className="campo-rotulo">
{"Tempo de procura"}
</span>

<span className="campo-caixa">

<input type="number" id="encaixe-tempo" min="0.5" max="15" step="0.5" defaultValue="5" />

<span className="campo-unidade">
{"min"}
</span>

</span>

<span className="campo-dica">
{"Recomendado: 5 a 8,3 min"}
</span>

</label>

</div>

</div>



<div className="ajustes-rodape">

<button type="button" id="btn-ajustes-optmizar" className="btn primary">

<svg viewBox="0 0 24 24" aria-hidden="true">
<use href="icones.svg#zap">

</use>
</svg>
{"\n                  Optmizar\n                "}
</button>

</div>

</div>

</div>


{/* O COMPLEMENTO: depois do encaixe, o Optmizar vira Complementar e abre
    esta caixa. Ela mede o espaço que sobrou, procura na Galeria e nas peças
    do próprio encaixe o que cabe ali, e a pessoa escolhe quantas de cada.
    Quem preenche a lista e faz a conta é producao/controlador.js. */}
<div id="modal-complemento" className="modal-fundo modal-animado hidden" role="dialog" aria-modal="true" aria-labelledby="modal-complemento-titulo">
<div className="modal modal-ajustes modal-complemento">
<div className="ajustes-topo">
<span className="ajustes-selo" aria-hidden="true">
<svg viewBox="0 0 24 24"><use href="icones.svg#puzzle"></use></svg>
</span>
<span className="ajustes-topo-texto">
<h3 id="modal-complemento-titulo">{"Complementar"}</h3>
</span>
<button type="button" id="btn-fechar-complemento" className="ajustes-x" title="Fechar" aria-label="Fechar">
<svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#x"></use></svg>
</button>
</div>
<div className="ajustes-corpo">
{/* O JEITO, num seletor próprio (o <select> do sistema não anima):
    COMPLETAR ATÉ otimiza de novo com as peças novas, sem nunca passar da
    metragem de agora; PREENCHER só encaixa nos vãos, sem otimizar de novo.
    Quem abre, fecha e escolhe é producao/controlador.js. */}
{/* O seletor e o "Até … m" na MESMA linha: o campo só aparece no Completar. */}
<div className="complemento-linha">
<div className="jeito" id="complemento-jeito-caixa">
<span className="campo-rotulo">{"Como"}</span>
<button type="button" id="complemento-jeito-botao" className="jeito-botao" aria-haspopup="listbox" aria-expanded="false">
<span className="jeito-icone"><svg viewBox="0 0 24 24" aria-hidden="true"><use id="complemento-jeito-icone" href="icones.svg#zap"></use></svg></span>
<span className="jeito-texto">
<b id="complemento-jeito-nome">{"Completar até"}</b>
<small id="complemento-jeito-desc">{"Otimiza de novo, sem passar da metragem que você definir"}</small>
</span>
<svg className="jeito-seta" viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#chevron-down"></use></svg>
</button>
<ul className="jeito-lista" id="complemento-jeito-lista" role="listbox" aria-label="Como complementar">
<li role="option" className="jeito-opcao" data-jeito="completar" data-icone="zap" aria-selected="true" tabIndex={-1}>
<span className="jeito-icone"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#zap"></use></svg></span>
<span className="jeito-texto"><b>{"Completar até"}</b><small>{"Otimiza de novo, sem passar da metragem que você definir"}</small></span>
<svg className="jeito-marca" viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#check"></use></svg>
</li>
<li role="option" className="jeito-opcao" data-jeito="preencher" data-icone="puzzle" aria-selected="false" tabIndex={-1}>
<span className="jeito-icone"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#puzzle"></use></svg></span>
<span className="jeito-texto"><b>{"Preencher"}</b><small>{"Só os vãos, sem mexer no que já está posto"}</small></span>
<svg className="jeito-marca" viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#check"></use></svg>
</li>
</ul>
<input type="hidden" id="complemento-jeito" defaultValue="completar" />
</div>
{/* ATÉ QUANTO: a metragem do Completar, definida por quem usa. Nasce com a
    de agora; o resultado nunca passa dela. No Preencher fica desativado. */}
<label className="campo-medida complemento-ate" id="complemento-ate">
<span className="campo-rotulo">{"Até"}</span>
<span className="campo-caixa">
<input type="number" id="complemento-meta" min="0.01" step="0.01" />
<span className="campo-unidade">{"m"}</span>
</span>
</label>
</div>
<p id="complemento-estado" className="complemento-estado hidden"></p>
{/* DE ONDE VÊM AS PEÇAS, em abas: a Galeria ou as do próprio Encaixe. As
    quantidades sugeridas já vêm nos campos das duas; a aba só filtra a lista. */}
<div className="fonte-linha">
<div id="complemento-fonte" className="fonte" role="tablist" aria-label="De onde vêm as peças">
<span className="fonte-pilula" aria-hidden="true"></span>
<button type="button" role="tab" className="fonte-aba" data-fonte="galeria" aria-selected="true">
<svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#image"></use></svg>
{"Galeria"}<i id="complemento-conta-galeria">{"0"}</i>
</button>
<button type="button" role="tab" className="fonte-aba" data-fonte="encaixe" aria-selected="false">
<svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#blocks"></use></svg>
{"Encaixe"}<i id="complemento-conta-encaixe">{"0"}</i>
</button>
</div>
{/* Refaz a lista do que cabe — a mesma procura de quando o modal abre. */}
<button type="button" id="btn-complemento-atualizar" className="fonte-atualizar" title="Procurar de novo o que cabe" aria-label="Procurar de novo o que cabe">
<svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#refresh-cw"></use></svg>
</button>
</div>
<ul id="complemento-lista" className="complemento-lista hidden"></ul>
</div>
<div className="ajustes-rodape complemento-rodape">
<button type="button" id="btn-complemento-desfazer" className="btn secondary hidden">
<svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#rotate-ccw"></use></svg>
{"Desfazer"}
</button>
<button type="button" id="btn-complemento-aplicar" className="btn primary" disabled={true}>
<svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#puzzle"></use></svg>
<span id="btn-complemento-aplicar-rotulo">{"Completar"}</span>
</button>
</div>
</div>
</div>
</div></>; });
