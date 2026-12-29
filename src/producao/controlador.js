/**
 * Integração dos editores existentes ao ciclo de vida React.
 * Domínio importado de src/nucleo; estado privado por montagem, sem scripts globais.
 * As listas e o canvas são ilhas imperativas: não devem receber children dinâmicos React.
 */
import { moldeParaImagem, ehArquivoDeMolde, lerMoldeVetorial } from "../motores/moldes";
import { ehArquivoPDF, lerArteDoPDF } from "../motores/pdfParaArte";
import { COR_CMYK, diagnosticoDeCorDoArquivo } from "../motores/corDoArquivo";
import { prepararArteParaONavegador } from "../api/arte";
import { REDE_VERSAO_FEATURES, vetorDoTrabalho } from "../motores/encaixeRede";
import { consumoNoQuadrado, quadradoParaComparar } from "../motores/consumoNoQuadrado";
import { assinaturaDoTrabalho,
  midiaConsumida, aproveitamentoDaMidia, metragemPelaCaixa,
  prepararComplemento, analisarComplemento, complementarNosVaos } from "../motores/encaixeMotor";
import { buscarMelhorEncaixeEmParalelo, derrubarPool } from "../motores/encaixeParalelo";
import { limitesInferiores } from "../motores/limitesInferiores";
import { recusarPorSobreposicao } from "../motores/encaixeSobreposicao";
import {
  conferirEncaixePelaArte, pecasDaConferencia, recadoDaConferencia,
} from "../motores/conferenciaDaArte";
import { giroPelaProporcao, grade, pecaSemGiro, rotacaoBaseDe } from "../motores/encaixeMascara";
import { mascarasDaPeca } from "../motores/pecaNaGrade";
import { assentarAsLargas, cabeNaMidia, resultadoSemBusca } from "../motores/encaixeLargas";
import { prepararMascarasEmParalelo, tirarFundoEmParalelo, derrubarPoolPrepara } from "../motores/encaixePrepara";
import { formatarNumero, formatarMetros, formatarCm, formatarSegundos, formatarPorcento, formatarM2 } from "../utils/numero";
import {
  PPCM_PADRAO, medidasDoArquivo, pixelsPorCmDoArquivo,
} from "../motores/medidaDoArquivo";
import { lerQuantidadeDoNome } from "../motores/nomeDeArquivo";
import {
  bancadasDoResultado, cortesEntreBancadas, desenharEncaixe, desenharMidiaVazia, escalaDaMesa, REGUA_DA_MESA,
  alcanceDoRascunho, desenharRascunho, prepararMiniaturas, prepararPrevias, previaDaArte,
} from "../motores/desenhoDoEncaixe";
import { padraoAtual, useSaidaDoRip } from "../estado/saidaDoRip";
import { adiantarArtesSemFundo, arteDesenhadaDaPeca, chaveDaArte, giroDaPosicao, prepararArtes, tirarFundoDosArquivos } from "../motores/exportarEncaixe";
import { ladoDaPrevia } from "../motores/resolucaoDaArte";
import {
  chaveDoTrabalho, encaixeApi, pecasParaGuardar, posicoesParaGuardar, traduzirIndicesDoGuardado,
  posicoesGuardadasValidas,
} from "../api/encaixe";
import { coresDePeca } from "../utils/coresDePeca";
import { carregarImagem } from "../utils/arquivoDeImagem";
import { respirarNaTela } from "../utils/respirar";
import { criarEscopo } from "./escopo";
import {
  arquivoDoRisco, cruzamentosDoRisco, ehArquivoDeCorte, ehGabarito, gabaritoDe, lerMoldeDeCorte, moldeNaMedida, montarRisco, nomeDoMolde,
} from "./risco";
import { PONTA_DO_ENFESTO } from "../telas/corte/calcular";
import { copiasNoEnfesto } from "../motores/cortePlano";
import { useRisco } from "../estado/risco";
import { ordenarTamanhos } from "../motores/corteAama";
import {
  corDoPedido, marcaParaOPdf, marcarLote, marcasDoRisco, pedidoDe, pedidosDaReposicao,
  renomearPedido, temVariosPedidos, ultimoPedido,
} from "./pedidos";
import { normalizarSigla, siglaDaPeca } from "../motores/siglaDoPedido";
import { bordaDoCampo, comBorda, contornoVetorialDaBorda, corDaBorda } from "../motores/bordaDaPeca";
export function montarProducao(raiz, irPara) {
const escopo = criarEscopo(raiz);
try {
const { document, window, setTimeout, clearTimeout, setInterval, clearInterval, requestAnimationFrame, URL, fetch } = escopo;
const escapeHtml = texto => String(texto ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
/*
 * Fechar no clique no véu só quando o clique COMEÇOU e TERMINOU nele. Quem
 * aperta dentro de um campo, arrasta para selecionar e solta lá fora gera um
 * `click` no véu (o ancestral comum dos dois pontos) — e a caixa fechava no
 * meio da seleção. É o `useCliqueNoVeu` da casca, sem React.
 */
const fecharNoVeu = (veu, aoFechar) => {
  let comecouNoVeu = false;
  escopo.ouvir(veu, "mousedown", (e) => { comecouNoVeu = e.target === veu; });
  escopo.ouvir(veu, "click", (e) => {
    const foraDeVerdade = comecouNoVeu && e.target === veu;
    comecouNoVeu = false;
    if (foraDeVerdade) aoFechar();
  });
};
/**
 * ===========================================================================
 * UI — a caixa de diálogo do sistema
 * ===========================================================================
 *
 * Mais `escapeHtml`, no fim do arquivo: o que toda tela usa antes de jogar
 * texto de fora dentro de um `innerHTML`.
 *
 * Substitui `alert`, `confirm` e `prompt` do navegador por uma caixa que
 * combina com o resto da tela. Três portas:
 *
 *   `uiAlert(texto)`     avisa e espera o "Entendi";
 *   `uiConfirm(texto)`   pergunta sim/não e devolve `true`/`false`;
 *   `uiPergunta({...})`  pede um texto e devolve o que foi escrito, ou `null`.
 *
 * As três devolvem promessa, então quem chama escreve `await` e lê o resultado
 * na linha seguinte, sem callback.
 *
 * Existe um motivo além do visual: as caixas nativas **travam a página
 * inteira** enquanto estão abertas, o que atrapalha qualquer coisa rodando em
 * segundo plano — e o Encaixe passa minutos calculando.
 */


  const backdrop = document.getElementById("ui-dialog");
  const dialog = backdrop.querySelector(".ui-dialog");
  const title = document.getElementById("ui-dialog-title");
  const message = document.getElementById("ui-dialog-message");
  const kicker = document.getElementById("ui-dialog-kicker");
  const icon = document.getElementById("ui-dialog-icon");
  const cancel = document.getElementById("ui-dialog-cancel");
  const confirm = document.getElementById("ui-dialog-confirm");
  const campo = document.getElementById("ui-dialog-input");
  let finish = null;
  let fechamento = null;

  function close(result) {
    if (!finish || fechamento !== null) return;
    backdrop.classList.add("closing");
    fechamento = setTimeout(() => {
      fechamento = null;
      backdrop.classList.add("hidden");
      backdrop.classList.remove("closing");
      document.body.classList.remove("dialog-open");
      if (finish) finish(result);
      finish = null;
    }, 140);
  }

  function open(options) {
    if (fechamento !== null) clearTimeout(fechamento);
    fechamento = null;
    if (finish) finish(false);
    backdrop.classList.remove("closing");
    // O campo de texto só aparece quando a caixa está perguntando alguma coisa.
    campo.classList.toggle("hidden", !options.campo);
    campo.value = options.valor || "";
    campo.placeholder = options.exemplo || "";
    title.textContent = options.title;
    message.textContent = options.message;
    kicker.textContent = options.kicker;
    icon.textContent = options.danger ? "!" : "✓";
    dialog.classList.toggle("danger-dialog", !!options.danger);
    cancel.classList.toggle("hidden", !options.cancel);
    confirm.textContent = options.confirmText || "Entendi";
    confirm.className = `btn ${options.danger ? "danger" : "primary"}`;
    backdrop.classList.remove("hidden");
    document.body.classList.add("dialog-open");
    requestAnimationFrame(() => (options.campo ? campo.select() : confirm.focus()));
    return new Promise((resolve) => { finish = resolve; });
  }

  /*
   * O ALERTA DO PROGRAMA, QUANDO ELE ESTÁ LÁ.

   * A caixa daqui é a antiga, desenhada à mão no `#ui-dialog`. O alerta novo
   * (`casca/Alerta.tsx`, no desenho do CodeEx Flow) deixa uma ponte em
   * `window.__alertaOptmize`, e as três portas abaixo passam por ela — a
   * mesma caixa do resto do programa. A antiga fica só de reserva, para o dia
   * em que este editor rodar fora da casca.
   */
  const alertaNovo = () => window.__alertaOptmize;

  const uiConfirm = (text, options = {}) => alertaNovo()
    ? alertaNovo().mostrar({
      tipo: options.danger !== false ? "aviso" : "pergunta",
      titulo: options.title || "Confirmar ação",
      kicker: options.kicker,
      texto: text,
      confirmar: options.confirmText || "Confirmar",
      cancelavel: true,
      perigoso: options.danger !== false,
    }).then((r) => r.confirmado)
    : open({
    title: options.title || "Confirmar ação",
    message: text,
    kicker: options.kicker || "CONFIRMAÇÃO",
    confirmText: options.confirmText || "Confirmar",
    cancel: true,
    danger: options.danger !== false
  });
  const uiAlert = (text, options = {}) => alertaNovo()
    ? alertaNovo().mostrar({
      tipo: options.danger ? "erro" : "aviso",
      titulo: options.title || "Atenção",
      kicker: options.kicker,
      texto: text,
    }).then(() => true)
    : open({
    title: options.title || "Atenção",
    message: text,
    kicker: options.kicker || "AVISO DO SISTEMA",
    confirmText: "Entendi",
    cancel: false,
    danger: !!options.danger
  });

  /**
   * Pergunta que espera um texto de volta: devolve o que foi escrito, ou null
   * se a pessoa desistir.
   */
  const uiPergunta = (options = {}) => alertaNovo()
    ? alertaNovo().perguntar(options.titulo || "Digite", options.texto || undefined, {
      kicker: options.kicker,
      confirmar: options.confirmar || "Confirmar",
      cancelavel: options.cancelavel !== false,
      campo: { valor: options.valor, exemplo: options.exemplo },
    })
    : open({
    title: options.titulo || "Digite",
    message: options.texto || "",
    kicker: options.kicker || "",
    confirmText: options.confirmar || "Confirmar",
    cancel: options.cancelavel !== false,
    danger: false,
    campo: true,
    valor: options.valor,
    exemplo: options.exemplo,
  }).then((ok) => (ok ? campo.value.trim() : null));

  escopo.ouvir(cancel, "click", () => close(false));
  escopo.ouvir(confirm, "click", () => close(true));
  // Enter no campo vale como clicar em confirmar.
  escopo.ouvir(campo, "keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); close(true); }
  });
  fecharNoVeu(backdrop, () => { if (!cancel.classList.contains("hidden")) close(false); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !backdrop.classList.contains("hidden") && !cancel.classList.contains("hidden")) close(false);
  });

/**
 * Tela de Encaixe: recebe as imagens das peças, a largura do rolo de tecido e
 * monta o encaixe automaticamente, calculando consumo em metros e
 * aproveitamento — a mesma ideia do Audaces Encaixe / eCut.
 *
 * Nesta primeira versão cada peça é tratada como um retângulo (largura x altura).
 * O encaixe pelo contorno real (peças irregulares, arquivos DXF/PLT/SVG) entra
 * depois: a função encaixar() é o único ponto que precisa trocar, porque o
 * resto da tela só consome a lista de posições que ela devolve.
 *
 * Tudo roda no navegador — as imagens não sobem para o servidor.
 */

// ==================== A FOLGA ENTRE PEÇAS ====================

/**
 * A folga pedida, em centímetro — a unidade dos dois campos e a do encaixe.
 *
 * A tela pergunta o vão em X e em Y separados, que é como a produção fala:
 * o vão de lado e o vão no sentido do rolo são decisões diferentes.
 *
 * O motor, porém, ainda engorda a peça por um DISCO de raio único (ver
 * `grade()` e o disco em encaixe-mascara.js) — um vão diferente por eixo
 * pediria engordar por uma elipse, o que muda a máscara, o caminho em WASM
 * e os testes da bancada. Enquanto isso não existe, vale o MAIOR dos dois.
 *
 * Maior e não menor, e não a média: folga a mais gasta um tiquinho de
 * tecido, folga a menos estraga o corte. É a mesma regra que a `grade()`
 * já segue quando não consegue a folga exata.
 *
 * A tela AVISAVA quando os dois números diferiam. O aviso saiu em
 * 2026-09-21, a pedido, e com ele saiu o único lugar que contava isto a quem
 * usa: hoje os dois campos aceitam números diferentes e o encaixe usa o
 * maior, sem dizer nada.
 */
function folgaPedida() {
  const x = Math.max(0, Number(encaixeEspacoInput.value) || 0);
  const y = Math.max(0, Number(encaixeEspacoYInput?.value) || 0);
  return Math.max(x, y);
}

// ==================== ELEMENTOS ====================

const encaixeLarguraInput = document.getElementById("encaixe-largura");
const encaixeEspacoInput = document.getElementById("encaixe-espaco");
const encaixeEspacoYInput = document.getElementById("encaixe-espaco-y");
// O contorno em volta das peças, em mm (ver motores/bordaDaPeca.js).
const encaixeBordaInput = document.getElementById("encaixe-borda");
const bordaPedida = () => bordaDoCampo(encaixeBordaInput?.value);
/*
 * A COR DO CONTORNO: uma das opções do seletor do modal (`data-borda-cor`),
 * só as cores de `CORES_DA_BORDA`. Preto até alguém escolher outra. O
 * seletor é o mesmo `.jeito` do Complementar: abre no clique, fecha ao
 * escolher, no Esc ou ao clicar fora; as setas andam entre as opções.
 */
const bordaCorCaixa = document.getElementById("borda-cor-caixa");
const bordaCorBotao = document.getElementById("borda-cor-botao");
const bordaCorLista = document.getElementById("borda-cor-lista");
let corDaBordaEscolhida = corDaBorda();
function marcarCorDaBorda() {
  let escolhida = null;
  document.querySelectorAll("[data-borda-cor]").forEach((opcao) => {
    const e = corDaBorda(opcao.dataset.bordaCor) === corDaBordaEscolhida;
    opcao.setAttribute("aria-selected", String(e));
    if (e) escolhida = opcao;
  });
  if (!escolhida || !bordaCorBotao) return;
  const nome = escolhida.dataset.nome || corDaBordaEscolhida;
  document.getElementById("borda-cor-nome").textContent = nome;
  document.getElementById("borda-cor-amostra").style.background = escolhida.dataset.bordaCor;
  bordaCorBotao.setAttribute("aria-label", `Cor do contorno: ${nome}`);
}
function escolherCorDaBorda(cor, { aoVivo = true } = {}) {
  corDaBordaEscolhida = corDaBorda(cor);
  marcarCorDaBorda();
  if (aoVivo) recolorirContornoDoEncaixe();
}
/*
 * Trocar a cor vale NA HORA para o encaixe que está na mesa: a cor não muda a
 * forma da peça, então não há o que optmizar de novo. Cada peça posta ganha a
 * imagem com a faixa na cor nova e a mesa é redesenhada; o PDF já sai com a
 * cor do `item.bordaCor`. Só mexe na peça que ainda é a mesma arte da lista.
 */
function recolorirContornoDoEncaixe() {
  const r = ultimoResultado;
  if (!r || !(r.bordaMm > 0) || !Array.isArray(r.posicoes)) return;
  const cor = corDaBordaEscolhida;
  if (r.bordaCor === cor) return;
  for (const pos of r.posicoes) {
    const peca = pecasEncaixe[pos.item?.indice];
    if (!peca || !pos.item.imgSemBorda || peca.img !== pos.item.imgSemBorda) continue;
    const embrulho = comBorda(peca, r.bordaMm, cor);
    if (embrulho === peca) continue;
    pos.item.img = embrulho.img;
    pos.item.bordaCor = cor;
  }
  r.bordaCor = cor;
  redesenharEncaixe();
}
function abrirCorDaBorda(abrir) {
  if (!bordaCorCaixa) return;
  bordaCorCaixa.classList.toggle("aberto", abrir);
  bordaCorBotao.setAttribute("aria-expanded", String(abrir));
  if (abrir) {
    const atual = bordaCorLista.querySelector('[aria-selected="true"]');
    (atual || bordaCorLista.firstElementChild).focus();
  }
}
const encaixeComprimentoInput = document.getElementById("encaixe-comprimento");
const encaixeTempoInput = document.getElementById("encaixe-tempo");
const COMPRIMENTO_DO_BLOCO_CM = 500;
const META_DE_APROVEITAMENTO_DO_BLOCO = 0.95;
const encaixeGiroTodasSelect = document.getElementById("encaixe-giro-todas");
/*
 * Para onde vai o alto da arte no SENTIDO ÚNICO (o giro "fixa" do seletor
 * acima): 0 para cima, 90 para a direita, 180 para baixo, 270 para a
 * esquerda. Só vale com o
 * seletor em "fixa" — ver `aplicarSentido`.
 */
let sentidoUnico = 0;
const SENTIDOS = [0, 90, 180, 270];
const encaixeQtdTodas = document.getElementById("encaixe-qtd-todas");
/*
 * O JEITO DE ENCAIXAR E A UNIDADE DO MOLDE SAÍRAM DO CONFERE DO OPTMIZAR.
 *
 * Os dois eram seletores na caixa que abre antes de calcular, e os dois
 * ficam sempre no automático: o encaixe escolhe entre contorno e caixa por
 * conta própria (e fica com o melhor), e a unidade de um DXF/PLT sai do
 * próprio arquivo. Um seletor que só servia para piorar o resultado quando
 * mexido por engano não tinha por que estar ali.
 */
const MODO_DE_ENCAIXE = "auto";
const UNIDADE_DO_MOLDE = null;
const encaixeGuardadoAviso = document.getElementById("encaixe-guardado-aviso");
const encaixeFilesInput = document.getElementById("encaixe-files");
const btnOptmizarDeNovo = document.getElementById("btn-optmizar-de-novo");
// Há leitura de arquivos em curso. Declarado aqui, e não junto do relógio do
// carregamento lá embaixo, porque `atualizarPainelDoTrabalho` o lê para
// decidir a lixeira — e ela pode rodar antes de o código chegar lá.
let carregamentoAtivo = false;
/** Arquivos que chegaram com um trabalho rodando; entram quando ele acabar (ver `seguirFila`). */
let filaDeArquivos = [];
/** As folhas do que está sendo lido agora: `{ nome, pecas }` por arquivo; `null` fora da leitura. */
let chegando = null;
/**
 * O `optmizar` já marcou a rodada seguinte (a conferência pediu, ou a busca
 * quebrou e vai pela caixa). Entre uma e outra não há carregamento ativo, e a
 * fila não pode se meter ali.
 */
let rodadaMarcada = false;
/** O encaixe guardado que o aviso "Usar o melhor de antes" oferece agora (ver `ofertaAindaServe`). */
let ofertaDoGuardado = null;
const encaixePecasBody = document.getElementById("encaixe-pecas-body");
const modalPeca = document.getElementById("modal-peca");
const modalPecaCorpo = document.getElementById("modal-peca-corpo");
const encaixeContagem = document.getElementById("encaixe-contagem");
const encaixeNumeros = document.getElementById("encaixe-numeros");
const encaixeError = document.getElementById("encaixe-error");
const btnEncaixar = document.getElementById("btn-encaixar");
const btnEncaixarRotulo = document.getElementById("btn-encaixar-rotulo"); // só o texto: o ícone fica
const btnPararBusca = document.getElementById("btn-parar-busca");
const encaixeAndamento = document.getElementById("encaixe-andamento");
const encaixeCarregamento = document.getElementById("encaixe-carregamento");
const encaixeLoadingTitulo = document.getElementById("encaixe-loading-titulo");
const encaixeLoadingTempo = document.getElementById("encaixe-loading-tempo");
const encaixeLoadingPc = document.getElementById("encaixe-loading-pc");
const encaixeLoadingFill = document.getElementById("encaixe-loading-fill");
const encaixeLoadingBarra = encaixeCarregamento.querySelector(".encaixe-loading-barra");
const encaixeResultado = document.getElementById("encaixe-resultado");
const encaixeStats = document.getElementById("encaixe-stats");
const encaixeResumo = document.getElementById("encaixe-resumo");
const encaixeSobras = document.getElementById("encaixe-sobras");
const encaixeCanvas = document.getElementById("encaixe-canvas");
const encaixeCanvasVazio = document.getElementById("encaixe-canvas-vazio");
const btnExportar = document.getElementById("btn-exportar");
const btnExportarRotulo = document.getElementById("btn-exportar-rotulo");
const btnRipar = document.getElementById("btn-ripar");
/** Exportar e Ripar mandam o risco para a produção: os dois travam e soltam juntos. */
function travarSaidas(travada) {
  if (btnExportar) btnExportar.disabled = travada;
  if (btnRipar) btnRipar.disabled = travada;
}
const ROTULO_EXPORTAR = "Exportar";

// Cada peça: { id, nome, src, img, pxW, pxH, largura, altura, qtd, giro }
// largura/altura em centímetros; `giro` diz como ela pode virar (ver giroPadrao).
let pecasEncaixe = [];
let proximoIdPeca = 1;
let ultimoResultado = null;
/* Para o "Desfazer" do complemento: o risco e a lista de antes. Mora aqui, e
   não junto do resto do complemento, porque `guardarResultado` o zera. */
let antesDoComplemento = null;

/* A lista é só de molde (PLT, DXF)? Então o trabalho é um risco de corte. */
const emRisco = () => pecasEncaixe.length > 0 && pecasEncaixe.every((p) => p.molde);

/* As áreas que são um enfesto do pedido: `{ numero, tecido, camadas: { cor: folhas } }`. */
const enfestos = new Map();
const folhasDoEnfesto = (e) => Object.entries(e.camadas).map(([cor, n]) => `${cor} ${n} ${n === 1 ? "folha" : "folhas"}`).join(", ");
const nomeDoEnfesto = (e) => [`Enfesto ${e.numero}`, e.tecido, folhasDoEnfesto(e)].filter(Boolean).join(" · ");

/* Há encaixe na tela que dá para complementar? É o que vira o Optmizar. No
   risco não: as artes da Galeria não se misturam com molde. */
const podeComplementar = () => !!ultimoResultado && !ultimoResultado.sobreposto
  && ultimoResultado.posicoes.length > 0 && !emRisco();

/** O botão principal diz o que o clique vai fazer. */
function atualizarBotaoPrincipal() {
  const complementar = podeComplementar();
  const risco = emRisco();
  btnEncaixarRotulo.textContent = risco ? "Risco" : complementar ? "Complementar" : "Optmizar";
  document.getElementById("btn-encaixar-icone").setAttribute("href", risco ? "icones.svg#scissors" : "icones.svg#puzzle");
  btnEncaixar.title = risco ? "Montar o risco de corte com os moldes da lista" : complementar
    ? "Pôr peças nos espaços que sobraram, sem mexer no encaixe"
    : "";
  document.querySelector(".encaixe-pe-acoes").toggleAttribute("data-risco", risco);
  // Refazer o risco inteiro continua à mão: a pessoa pode ter juntado mais
  // peças depois do encaixe, e o Complementar só mexe nos vãos.
  btnOptmizarDeNovo.classList.toggle("hidden", !complementar);
}

/**
 * Guarda (ou joga fora) o risco atual — e acende ou apaga o Exportar com ele.
 *
 * O botão nasce apagado e só liga quando existe encaixe feito: exportar é
 * exportar ALGUMA COISA, e antes do cálculo não há o que sair. Ele estava
 * sempre aceso, e clicar nele com a mesa vazia abria um menu cujos três itens
 * não faziam nada — cada um deles começa com `if (!ultimoResultado) return`.
 * Um botão que não recusa o clique, só o ignora, ensina a pessoa a desconfiar
 * da tela.
 *
 * Todo lugar que mexe no risco passa por aqui, e é por isso que isto é uma
 * função e não uma atribuição solta: risco perdido (peça removida, grupo
 * mudado, lista limpa) tem que apagar o botão junto, e um `= null` esquecido
 * num canto deixaria o Exportar aceso prometendo um risco que já não existe.
 */
/*
 * O GUARDA DA SOBREPOSIÇÃO MORA AQUI, e por isso ele é inescapável.
 *
 * Todo encaixe que a tela passa a ter — o da busca e o retomado do banco —
 * entra por esta função, porque é ela que acende o Exportar. Então conferir
 * aqui é conferir TODO caminho, inclusive um que venha a ser escrito depois.
 *
 * Travar é não acender o botão. Não é um aviso ao lado de um botão aceso:
 * exportar é o que manda o risco para a produção, e um encaixe com peça em
 * cima de peça não pode sair nem por engano nem por insistência. O risco fica
 * na tela de propósito — é olhando o desenho que se vê o que aconteceu.
 *
 * Ver `motores/encaixeSobreposicao.js` para a conta e para o porquê de ela ser
 * por coluna em vez de pintar o rolo.
 */
/**
 * A metragem que este encaixe daria PELA CAIXA, em centímetros de mídia — a
 * régua da economia (ver `metragemPelaCaixa`, em motores/encaixeMotor.js).
 *
 * Fica guardada no próprio resultado. Quem encaixou já a mediu ANTES da busca;
 * o encaixe retomado do banco e o desfazer do complemento chegam sem ela, e
 * são medidos aqui na primeira vez que alguém pergunta.
 *
 * As peças são as do risco (`posicoes[].item`), e não as da tabela: é o mesmo
 * trabalho, peça por peça, encaixado das duas maneiras. Com peça fora do
 * tecido não há comparação honesta, e a resposta é `null`.
 */
function midiaPelaCaixa(r) {
  if (!r) return null;
  if (r.midiaCaixa !== undefined) return r.midiaCaixa;
  r.midiaCaixa = null;
  if (r.naoEncaixadas.length > 0 || r.posicoes.length === 0) return null;
  const itens = r.posicoes.map((p) => p.item).filter(Boolean);
  r.midiaCaixa = medirPelaCaixa(itens, r.larguraTecido, r.folgaPedida || 0, r.comprimentoBancada || 0);
  return r.midiaCaixa;
}

function medirPelaCaixa(itens, larguraTecido, espaco, comprimentoBancada) {
  const alturaMax = itens.reduce((soma, it) => soma + Math.max(it.largura, it.altura) + espaco, 0);
  try {
    return metragemPelaCaixa(itens, { larguraTecido, espaco, alturaMax, comprimentoBancada });
  } catch (erro) {
    // A régua da economia nunca pode derrubar o encaixe: sem ela, só não há
    // o que comparar.
    console.warn("[encaixe] não deu para medir pela caixa:", erro);
    return null;
  }
}

/*
 * `semJanela`: trava igual, mas não abre a janela. É a busca que pede (ver
 * `optmizar`): ela pode refazer o encaixe sozinha quando a conferência pela
 * arte recusa, e a janela de um problema que já está sendo consertado só
 * ensina a pessoa a fechar janela sem ler. Quando não refaz, ela mesma abre
 * a janela com o motivo, uma vez, no fim.
 */
function guardarResultado(valor, { semJanela = false } = {}) {
  // O passo vem em cada posição, nos dois caminhos: `posicoesDasColocacoes` o
  // escreve na busca e `usarEncaixeGuardado` o escreve na retomada. Não há
  // fallback a inventar aqui — posição sem passo é encaixe que não dá para
  // conferir, e é o próprio guarda que recusa esse caso.
  const recusa = valor ? recusarPorSobreposicao(valor) : null;
  if (recusa) {
    valor.sobreposto = recusa;
    if (!semJanela) mostrarErroEncaixe(recusa, "aviso");
  }
  ultimoResultado = valor;
  // A segunda trava, pela arte, começa já: ela é assíncrona e o Exportar fica
  // apagado até ela responder (ver `conferirPelaArte`).
  if (valor && !recusa) conferirPelaArte(valor, semJanela);
  // Todo risco novo começa sem o que desfazer; o complemento guarda o dele
  // logo depois de chamar aqui.
  antesDoComplemento = null;
  // Durante a busca o botão diz "Procurando…"; quem o devolve é o fim dela.
  if (!btnEncaixar.disabled) atualizarBotaoPrincipal();
  if (!btnExportar) return valor;
  travarSaidas(!valor || !!producaoTravada());
  return valor;
}

/*
 * A SEGUNDA TRAVA: A ARTE, E NÃO A MÁSCARA.
 *
 * A de cima confere as máscaras — a mesma grade que o encaixe usou. Se a
 * leitura da arte errou, as duas erram juntas e ela diz "limpo": foi assim que
 * a produção viu peça dentro de peça com a trava apagada (2026-09-25). Esta
 * pinta a ARTE de cada par de vizinhas como a tela e o PDF a pintam e confere
 * sobreposição e folga ali (ver `motores/conferenciaDaArte.js`).
 *
 * Mora aqui pelo mesmo motivo da outra: todo risco passa por `guardarResultado`
 * — a busca, o guardado retomado, o complemento. Enquanto ela não responde, o
 * Exportar fica apagado e as saídas recusam (`producaoTravada`).
 *
 * `valor.conferido` é a promessa: a busca espera por ela antes de guardar o
 * recorde, e refaz o encaixe quando ela falha (ver `optmizar`).
 */
function conferirPelaArte(valor, semJanela = false) {
  const folga = folgaPedida();
  valor.conferencia = { estado: "conferindo" };
  const travar = (motivo) => {
    valor.sobreposto = motivo;
    if (!semJanela) mostrarErroEncaixe(motivo, "aviso");
    /*
     * Aqui chamava `fecharMenuExportar()`, do menu de exportar que saiu quando
     * o Encaixe passou a exportar só em PDF. A função não existia mais: a trava
     * quebrava, a busca caía no `catch` do `optmizar` e o encaixe era refeito
     * pela caixa (as peças em quadrados) sempre que a conferência pela arte
     * achava peça encostando em peça. Corrigido em 2026-10-21.
     */
    travarSaidas(true);
    redesenharRisco();
  };
  valor.conferido = conferirEncaixePelaArte(valor, { folga, deveParar: () => ultimoResultado !== valor })
    .then((res) => {
      if (res.parado || ultimoResultado !== valor) return res;
      valor.conferencia = { estado: res.ok ? "ok" : "falhou", folga, ...res };
      if (!res.ok) travar(recadoDaConferencia(valor, res, folga));
      else travarSaidas(!!producaoTravada());
      return res;
    })
    .catch((erro) => {
      // Conferência que quebrou não destrava nada: o que não foi olhado não sai.
      console.error("[encaixe] a conferência pela arte falhou:", erro);
      if (ultimoResultado !== valor) return null;
      valor.conferencia = { estado: "falhou", ok: false, sobrepostos: [], curtos: [] };
      travar("A conferência pela arte não terminou "
        + `(${erro && erro.message ? erro.message : erro}). O Exportar ficou travado — refaça o encaixe.`);
      return null;
    });
}

/*
 * A TRAVA TAMBÉM NA AÇÃO, E NÃO SÓ NO BOTÃO.
 *
 * Apagar o Exportar seria suficiente se o botão fosse o único caminho, e ele
 * não é: as três saídas (PNG, PDF, imprimir) começam com `if (!ultimoResultado)
 * return` e mais nada, e o fim de uma exportação reacende o botão com um
 * `disabled = false` seco, sem consultar nada. Basta uma exportação terminar
 * depois de o risco ter sido trocado por um sobreposto para o botão voltar
 * aceso em cima de um encaixe travado.
 *
 * Então a recusa mora aqui e é consultada em cada saída. Botão apagado é
 * conveniência; isto é a trava.
 */
function producaoTravada() {
  if (!ultimoResultado) return null;
  if (ultimoResultado.sobreposto) return ultimoResultado.sobreposto;
  if (ultimoResultado.conferencia && ultimoResultado.conferencia.estado === "conferindo") {
    return "Ainda conferindo o encaixe pela arte — um instante.";
  }
  return null;
}

/** Recusa a saída e repete o motivo na tela. `true` quando travou. */
function recusouPorTrava() {
  const motivo = producaoTravada();
  if (!motivo) return false;
  mostrarErroEncaixe(motivo, "aviso");
  travarSaidas(true);
  return true;
}

// Uma vez que a pessoa mexe no campo "Procurar por" com a própria mão, ele é
// dela: parar de sugerir sozinho, senão trocar de tamanho de lote no meio do
// ajuste manual apagaria o que ela acabou de escrever.
let tempoAjustadoPeloUsuario = false;
// Digitado com ESTA lista de peças na tela: aí nem a recomendação passa por cima.
let tempoDigitadoAgora = false;
escopo.ouvir(encaixeTempoInput, "input", () => { tempoAjustadoPeloUsuario = true; tempoDigitadoAgora = true; });

// Paleta usada para diferenciar as peças no desenho (uma cor por imagem).
const CORES_PECA = coresDePeca();

// Outra largura de mídia é outro trabalho: a recomendação acompanha.
/** O padrão de trabalho traz a largura e o espaçamento dele, quando os tem. Só ao escolher ou salvar: abrir o programa não mexe em nada. */
function vestirPadrao(padrao) {
  for (const [campo, valor] of [[encaixeLarguraInput, padrao.largura], [encaixeEspacoInput, padrao.espacoX], [encaixeEspacoYInput, padrao.espacoY]]) {
    if (!campo || valor === null || Number(campo.value) === valor) continue;
    campo.value = String(valor);
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    campo.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
escopo.aoSair(useSaidaDoRip.subscribe((agora, antes) => {
  const novo = padraoAtual(agora);
  if (novo !== padraoAtual(antes)) vestirPadrao(novo);
}));
escopo.ouvir(encaixeLarguraInput, "change", () => { void recomendarTempo(); if (folhasNaMesa.length) redesenharMesaVazia(); });

// ==================== ERROS ====================

/**
 * Mostra um problema do Encaixe.
 *
 * Passa pelo alerta do programa (`casca/Alerta.tsx`): era uma linha vermelha
 * embaixo da tabela, fácil de não ver com a mesa do risco ocupando a tela.
 * `tipo` é "aviso" para o que a pessoa resolve na hora (um campo vazio, uma
 * peça grande demais) e "erro" para o que deu errado de verdade.
 */
function mostrarErroEncaixe(msg, tipo = "erro") {
  const alerta = window.__alertaOptmize;
  if (alerta) {
    encaixeError.classList.add("hidden");
    void alerta.mostrar({
      tipo,
      titulo: tipo === "aviso" ? "Atenção" : "Não deu certo no encaixe",
      texto: msg,
    });
    return;
  }
  encaixeError.textContent = msg;
  encaixeError.classList.remove("hidden");
}
function limparErroEncaixe() {
  encaixeError.classList.add("hidden");
}

// ==================== MEDIDA E FUNDO DA IMAGEM ====================

/**
 * Até onde vale a pena carregar a arte.
 *
 * Só a prévia e o cálculo são reduzidos. O arquivo original fica na peça e
 * é reaberto na exportação, para preservar seus pixels na impressão.
 */
function ladoDeTrabalho(cm) {
  return ladoDaPrevia(cm);
}

// Teto de arquivos abertos ao mesmo tempo. Ver `juntasNaLeitura`.
const LEITURA_MAX_JUNTAS = 3;


// ==================== ENTRADA DAS PEÇAS ====================

/**
 * Muita arte já chega com a quantidade no próprio nome do arquivo
 * ("frente 5x.png", "x3 manga.png", "costas-12x.png"). Aqui esse número é
 * lido e vira a quantidade da peça, para não ter que digitar peça por peça.
 *
 * O cuidado é não confundir quantidade com medida: "camisa 30x40.png" é
 * tamanho, não 30 peças. Por isso o "x" da quantidade não pode ter número
 * dos dois lados — é isso que separa "5x" de "30x40".
 */
/**
 * Carrega uma arte em PNG/JPG.
 *
 * A medida em centímetros vem da resolução gravada no arquivo (o dpi), e não
 * de um valor digitado: é a única informação do arquivo que diz o tamanho de
 * verdade. Quando o arquivo não traz essa informação, vale 300 dpi — o padrão
 * de arte para impressão — e a linha na tabela avisa que foi suposto.
 *
 * O fundo em volta da arte é apagado aqui, antes de tudo: assim a mesma
 * imagem serve para o encaixe, para o desenho e para o PDF sem a moldura
 * branca em volta.
 */
/**
 * A primeira metade: abre o arquivo e decodifica a imagem, sem tocar no fundo.
 *
 * A separação existe para o fundo poder ser tirado de todos os arquivos de uma
 * vez, nos workers, em vez de um por um aqui na tela.
 */
async function lerImagemCrua(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ppcmDoArquivo = pixelsPorCmDoArquivo(bytes);
  // Bitmap, e não <img> com data URL: a arte de impressão passa de 29
  // megapixels, e num <img> a decodificação cai na thread da tela no primeiro
  // `drawImage` — 1,2 a 1,8 s por arquivo, travando a página. O endereço vem
  // do próprio arquivo, para a miniatura da tabela ter o que mostrar.
  const endereco = URL.createObjectURL(file);
  const ppcm = ppcmDoArquivo || PPCM_PADRAO;
  // O teto sai da medida real da arte: os centímetros dela vezes o dpi que o
  // PDF consegue imprimir. Sem as medidas no cabeçalho não há teto, e o
  // arquivo entra inteiro como antes.
  const m = medidasDoArquivo(bytes);
  const teto = m ? ladoDeTrabalho(Math.max(m.largura, m.altura) / ppcm) : 0;
  const img = await criarBitmapOuImagem(file, endereco, teto)
    .catch(() => { throw new Error(`"${file.name}" não parece ser uma imagem válida.`); });
  // De onde o worker que tira o fundo tira a MESMA arte: o arquivo e as mesmas
  // opções de redução (ver `opcoesDaReducao`). Mandar o bitmap custava ~50 ms
  // de tela parada por arte, que é o Chrome copiando os pixels no postMessage.
  // Só vale se a página abriu mesmo um bitmap por esse caminho — o `<img>` de
  // reserva não dá a garantia de pixel igual, e aí vai o bitmap como antes.
  const fonteDoFundo = typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap
    ? { blob: file, opcoes: opcoesDaReducao(m, teto), largura: img.width, altura: img.height }
    : null;
  return {
    file, img, endereco, ppcm, ppcmDoArquivo, fonteDoFundo, teto,
    pxOriginal: m || { largura: img.naturalWidth || img.width, altura: img.naturalHeight || img.height },
  };
}

/**
 * A segunda metade: com o fundo já resolvido, monta a peça.
 *
 * `semFundo` é o que o preparo devolveu — `null` quando não havia fundo para
 * tirar, e nesse caso a imagem original é que vale.
 */
async function montarPecaDaImagem(cru, semFundo, imagemPronta = null) {
  const { file, ppcm, ppcmDoArquivo } = cru;
  // `imagemPronta` é o bitmap que a leitura já decodificou, quando ele ainda
  // está vivo — é o caminho de quando a peça entra na tabela antes de o fundo
  // sair, e é o que evita decodificar 30 megapixels de novo só para a linha
  // aparecer.
  //
  // Sem ele: com recorte, vale o blob que o worker devolveu (é pequeno); sem
  // recorte, o bitmap original já foi transferido ao worker e fechado, então
  // refaz-se do próprio arquivo.
  const img = imagemPronta
    || (semFundo
      ? await criarBitmapOuImagem(semFundo.blob, semFundo.src)
      : await criarBitmapOuImagem(file, cru.endereco));
  // O desenho usa os pixels do bitmap; a miniatura da tabela é um <img> e
  // precisa de um endereço. Mesma arte, dois caminhos.
  const endereco = semFundo ? semFundo.src : cru.endereco;

  const doNome = lerQuantidadeDoNome(file.name.replace(/\.[^.]+$/, ""));
  const dpi = Math.round(ppcm * 2.54);
  return {
    id: proximoIdPeca++,
    nome: doNome.nome,
    src: endereco,
    arquivoOriginal: file,
    fundoNaExportacao: semFundo ? "auto" : null,
    miniatura: await miniaturaDaArte(img),
    img,
    pxW: img.naturalWidth || img.width,
    pxH: img.naturalHeight || img.height,
    // A medida vem do ARQUIVO, não do bitmap: ele pode ter sido decodificado
    // reduzido (ver `ladoDeTrabalho`), e medir o reduzido daria uma peça menor
    // do que ela é. Foi exatamente esse erro, por outra causa, que fazia uma
    // camiseta de 49,3 cm entrar como 15,2 cm.
    //
    // E vem EXATA, sem arredondar: o PDF imprime a arte na medida da peça, e o
    // 0,1 cm de antes chegava ao tecido — até 0,5 mm a mais ou a menos, cada
    // lado para um lado (medido em 2026-10-05). Quem arredonda é só a tela.
    largura: cru.pxOriginal.largura / ppcm,
    altura: cru.pxOriginal.altura / ppcm,
    qtd: doNome.qtd,
    qtdDoArquivo: doNome.veioDoArquivo,
    giro: giroPadrao(),
    contorno: "auto", // "auto" lê a silhueta da arte; "caixa" usa o retângulo
    origem: `${dpi} dpi${ppcmDoArquivo ? "" : " (suposto)"}${semFundo ? " · fundo removido" : ""}`,
  };
}

/**
 * Carrega um PDF de arte: a página desenhada vira UMA peça, com a arte
 * inteira e a medida exata que o arquivo declara.
 *
 * O PDF já entrava aqui antes, mas pelo caminho do molde vetorial — e lá ele
 * era lido como MARCADOR, o que quebrava o trabalho em dezenas de peças (uma
 * por contorno fechado do desenho) e descartava a arte, porque daquele caminho
 * só sai geometria. Ver o cabeçalho de `pdfParaArte.js` para o estrago inteiro.
 *
 * Daqui pra frente a peça é indistinguível de uma que veio de PNG: mesma
 * miniatura, mesmo `contorno: "auto"` lendo a silhueta, mesmo encaixe. Duas
 * coisas só é que são melhores, e as duas vêm de o PDF medir em pontos:
 *
 *   - a largura e a altura em centímetros são exatas, sem o `(suposto)` que a
 *     imagem sem dpi no cabeçalho carrega;
 *   - não há fundo para tirar. A página foi desenhada com fundo transparente,
 *     então a silhueta já nasce certa e a peça não passa pelo `tirarFundoDepois`.
 */
async function lerArtePDFdoArquivo(file) {
  const arte = await lerArteDoPDF(file, { tetoDeLado: ladoDeTrabalho });

  const avisos = [];
  if (arte.paginas > 1) {
    avisos.push(`o arquivo tem ${arte.paginas} páginas; entrou só a primeira, que é a arte da peça.`);
  }

  const doNome = lerQuantidadeDoNome(file.name.replace(/\.[^.]+$/, ""));
  const peca = {
    id: proximoIdPeca++,
    nome: doNome.nome,
    src: arte.endereco,
    pdfOriginal: file,
    miniatura: await miniaturaDaArte(arte.bitmap),
    img: arte.bitmap,
    pxW: arte.bitmap.width,
    pxH: arte.bitmap.height,
    // A página do PDF, exata: ver a medida da arte em `montarPecaDaImagem`.
    largura: arte.larguraCm,
    altura: arte.alturaCm,
    qtd: doNome.qtd,
    qtdDoArquivo: doNome.veioDoArquivo,
    giro: giroPadrao(),
    contorno: "auto", // "auto" lê a silhueta da arte; "caixa" usa o retângulo
    // Sem "(suposto)": o dpi aqui é o que a página foi desenhada, e o tamanho
    // em centímetros veio do próprio PDF.
    origem: `PDF · ${Math.round(arte.ppcm * 2.54)} dpi · tamanho da página`,
  };
  return { pecas: [peca], avisos };
}

// Quem sabe abrir cada formato é o `moldes.js`; aqui só interessa saber se o
// arquivo é vetorial (a leitura em si passa por `lerMoldeVetorial`).

const ehMoldeVetorial = (file) => ehArquivoDeMolde(file);

/** O PLT ou DXF: uma linha por peça de cada tamanho, com o contorno exato guardado em `molde`. */
async function lerPecasDeCorte(file, gabarito) {
  const lido = await lerMoldeDeCorte(file, gabarito).catch((e) => { throw new Error(`"${file.name}": ${e.message}`); });
  if (!lido.pecas.length) throw new Error(`"${file.name}": não achei nenhuma peça fechada no arquivo.`);
  const pecas = [];
  for (const molde of lido.pecas) {
    const imagem = moldeParaImagem(molde, CORES_PECA[(pecasEncaixe.length + pecas.length) % CORES_PECA.length], { justo: true });
    const img = await carregarImagem(imagem.src);
    pecas.push({
      id: proximoIdPeca++,
      nome: nomeDoMolde(molde),
      src: imagem.src,
      miniatura: await miniaturaDaArte(img),
      img,
      pxW: imagem.pxW,
      pxH: imagem.pxH,
      largura: molde.largura,
      altura: molde.altura,
      qtd: molde.quantidade,
      qtdDoArquivo: false,
      giro: "180",
      contorno: "auto",
      origem: lido.origem,
      molde,
    });
  }
  return { pecas, avisos: lido.avisos };
}

/**
 * Carrega um molde vetorial (o SVG; PLT e DXF são do risco, acima): cada peça fechada do arquivo vira
 * uma linha na tabela, já com a medida real em centímetros que veio do
 * desenho — não precisa digitar largura. O molde é desenhado numa imagem de
 * fundo transparente, então daqui pra frente ele segue o mesmo caminho de um
 * PNG recortado.
 */
async function lerMoldesDoArquivo(file) {
  const unidade = UNIDADE_DO_MOLDE;
  // Sempre "marcador": cada peça fechada do arquivo vira uma linha da tabela.
  // Havia um seletor aqui para ler o arquivo como UMA peça só ("inteiro"), e ele
  // saiu da tela de Encaixe — quem chega aqui com um DXF/PLT está trazendo um
  // molde para encaixar, e nesse caso a resposta é sempre esta. A tela de Moldes
  // continua com a escolha, que é onde ela quer dizer alguma coisa.
  const modo = "marcador";
  const lido = await lerMoldeVetorial(file, unidade, modo);

  if (lido.erro) throw new Error(`"${file.name}": ${lido.erro}`);
  if (!lido.moldes.length) throw new Error(`"${file.name}": não achei nenhuma peça fechada no arquivo.`);

  const novas = [];
  for (const molde of lido.moldes) {
    const cor = CORES_PECA[(pecasEncaixe.length + novas.length) % CORES_PECA.length];
    const imagem = moldeParaImagem(molde, cor);
    const img = await carregarImagem(imagem.src);
    const doNome = lerQuantidadeDoNome(molde.nome);
    novas.push({
      id: proximoIdPeca++,
      nome: doNome.nome,
      src: imagem.src,
      miniatura: await miniaturaDaArte(img),
      img,
      pxW: imagem.pxW,
      pxH: imagem.pxH,
      // O desenho do molde, exato: o PDF estica a imagem dele até esta caixa.
      largura: molde.largura,
      altura: molde.altura,
      qtd: doNome.qtd,
      qtdDoArquivo: doNome.veioDoArquivo,
      giro: giroPadrao(),
      contorno: "auto",
      origem: `${lido.formato} · ${lido.unidade}`,
    });
  }
  return { pecas: novas, avisos: lido.avisos };
}

/**
 * Traz as peças de um molde guardado para a tela de Encaixe.
 *
 * O molde chega como contorno em centímetros; aqui ele vira desenho e entra
 * como peça, com a quantidade já multiplicada pelo tanto de peças prontas. As
 * peças são acrescentadas, não trocadas: dá para juntar dois moldes no mesmo
 * tecido, que é o que se faz quando sobra espaço no rolo.
 */
async function mandarMoldeParaOEncaixe(nomeDoMolde, tamanho, pecas, unidades) {
  if (carregamentoAtivo) throw new Error("Aguarde o trabalho atual terminar antes de enviar mais peças.");

  // Vários tamanhos de uma vez são vários envios, e todos caem no mesmo pedido.
  const pedido = ultimoPedido(pecasEncaixe);

  const totalAntes = pecasEncaixe.length;
  iniciarCarregamentoArquivos(pecas.length, "molde salvo");
  btnEncaixar.disabled = true;

  try {
    for (let indice = 0; indice < pecas.length; indice++) {
      const p = pecas[indice];
      atualizarCarregamentoArquivo(indice, pecas.length, p.nome || p.papel || `peça ${indice + 1}`);
      await respirarNaTela();

      const cor = CORES_PECA[pecasEncaixe.length % CORES_PECA.length];
      // A peça pode chegar com a arte já colocada dentro do contorno; quando não
      // chega, vale o contorno pintado, que é o bastante para calcular o encaixe.
      const desenho = p.desenho || moldeParaImagem(
        { contorno: p.contorno, furos: p.furos || [], largura: p.largura, altura: p.altura }, cor);
      const img = await carregarImagem(desenho.src);

      pecasEncaixe.push({
        id: proximoIdPeca++,
        nome: `${p.nome || p.papel}${p.estampa ? ` · ${p.estampa}` : ""}`,
        src: desenho.src,
        img,
        pxW: desenho.pxW,
        pxH: desenho.pxH,
        largura: p.largura,
        altura: p.altura,
        qtd: Math.max(1, p.quantidade * unidades),
        qtdDoArquivo: false,
        giro: giroPadrao(),
        contorno: "auto",
        origem: `molde ${nomeDoMolde} · ${tamanho} · ${p.papel}`
          + (p.estampa ? ` · estampa ${p.estampa}` : "")
          + (p.arte ? ` · arte ${p.arte}` : ""),
      });
      concluirCarregamentoArquivo(indice, pecas.length);
    }
    marcarLote(pecasEncaixe, totalAntes, pedido);
    renderPecasEncaixe();
    const adicionadas = pecasEncaixe.length - totalAntes;
    finalizarCarregamento("concluido", {
      etapa: "Arquivos prontos",
      titulo: "Peças enviadas para o Encaixe",
      detalhe: `${adicionadas} peça${adicionadas === 1 ? " foi preparada" : "s foram preparadas"} e já pode fazer o encaixe.`,
    });
  } catch (err) {
    finalizarCarregamento("com-erro", {
      etapa: "Falha no envio",
      titulo: "Não foi possível preparar as peças",
      detalhe: err.message || "Revise o molde e tente novamente.",
    });
    throw err;
  } finally {
    btnEncaixar.disabled = false;
  }
}

/**
 * As opções com que a arte é decodificada reduzida, ou `undefined` quando ela
 * entra inteira. Uma conta só, a partir das medidas do cabeçalho: a página
 * decodifica com elas, e o worker que tira o fundo decodifica o mesmo arquivo
 * com as MESMAS — e aí os pixels saem idênticos (conferido byte a byte, nas
 * duas qualidades), sem a página precisar mandar o bitmap.
 */
function opcoesDaReducao(m, tetoDeLado) {
  // Com teto e medidas conhecidas, o navegador já **decodifica reduzido**:
  // a arte de 67 megapixels nunca chega inteira à memória. Reduzir só para
  // baixo — ampliar não inventa detalhe, só custa.
  if (!(tetoDeLado > 0) || !m || !(m.largura > 0) || !(m.altura > 0)) return undefined;
  const maior = Math.max(m.largura, m.altura);
  if (maior <= tetoDeLado) return undefined;
  const fator = tetoDeLado / maior;
  return {
    resizeWidth: Math.max(1, Math.round(m.largura * fator)),
    resizeHeight: Math.max(1, Math.round(m.altura * fator)),
    // O "high" custava mais que a própria decodificação: seis artes
    // de 7677 px levavam 6 s para entrar, contra 2,8 s no "low" — que
    // é o mesmo tempo de não reduzir nada (o "medium" do Chrome é o
    // "high", byte a byte). Até a metade do tamanho, o bilinear do
    // "low" não pula pixel, e a diferença medida foi só na borda
    // antisserrilhada (0,09% dos bytes, no máximo 26 de 255). Abaixo
    // da metade ele serrilharia, e aí o "high" volta a valer a espera.
    // A impressão não passa por aqui: ela reabre o arquivo original.
    resizeQuality: fator >= 0.5 ? "low" : "high",
  };
}

/**
 * Decodifica uma arte fora da thread da tela.
 *
 * Volta um `ImageBitmap` quando o navegador tem `createImageBitmap` (todos os
 * atuais têm), e cai num `<img>` comum quando não tem — aí a decodificação
 * volta a pesar na tela, mas nada deixa de funcionar. O resto do código trata
 * os dois igual: `pixelsDaImagem` lê `width`/`height` de qualquer um dos dois,
 * e `drawImage` aceita os dois.
 */
async function criarBitmapOuImagem(blob, endereco, tetoDeLado = 0) {
  if (typeof createImageBitmap === "function" && blob) {
    try {
      const opcoes = tetoDeLado > 0
        ? opcoesDaReducao(medidasDoArquivo(new Uint8Array(await blob.arrayBuffer())), tetoDeLado)
        : undefined;
      return await createImageBitmap(blob, opcoes);
    } catch (e) {
      // formato que o bitmap não abre: segue pelo caminho antigo
    }
  }
  return carregarImagem(endereco);
}

/*
 * A ARTE GUARDADA PODE SER UM PDF (2026-10-27).
 *
 * A Reposição guardava, de uma peça que veio de PDF, a PRÉVIA da tela (o
 * `src`, no máximo 3072 px no lado maior) — o PDF ficava em `pdfOriginal`, e
 * só `arquivoOriginal` era lido. Na volta a peça era uma imagem pequena, e o
 * PDF exportado saía sem qualidade: uma manga de 70 cm a ~110 dpi. Agora o
 * PDF vai guardado (`guardarParaReposicao`) e, aberto aqui, volta a ser PDF:
 * desenhado para a tela como no arrasto, e exportado como vetor.
 */
async function abrirArteGuardada(blob, endereco, nome, teto) {
  const inicio = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
  const ehPdf = blob.type === "application/pdf" || String.fromCharCode(...inicio).startsWith("%PDF");
  if (!ehPdf) return { img: await criarBitmapOuImagem(blob, endereco, teto), pdf: null, endereco };
  const pdf = new File([blob], `${nome || "arte"}.pdf`, { type: "application/pdf" });
  const arte = await lerArteDoPDF(pdf, { tetoDeLado: ladoDeTrabalho });
  return { img: arte.bitmap, pdf, endereco: arte.endereco };
}

/**
 * Uma miniatura pequena da arte, para a tabela.
 *
 * A tabela mostra a peça num quadrado de 41 px. Apontar o <img> para a arte
 * inteira faz o navegador decodificar 29 megapixels para pintar esse quadrado —
 * medido em 324 ms de thread travada, e **a cada vez que a tabela é redesenhada**,
 * o que acontece a cada tecla digitada num campo de quantidade.
 *
 * Desenhar uma vez num canvas de 96 px resolve de vez: o custo é uma redução só,
 * e daí em diante a tabela é de graça.
 *
 * E a redução sai da PRÉVIA da tela, não da arte de trabalho. Desenhar a arte
 * de 4.900 px no canvas da miniatura a subia inteira para a placa de vídeo —
 * 790 ms de tela parada para seis artes, no meio da leitura dos arquivos. A
 * prévia (ver "A PRÉVIA DA TELA", em desenhoDoEncaixe.js) sai do bitmap em
 * ~10 ms, e fica pronta para o risco que vier depois.
 */
const LADO_DA_MINIATURA = 96;

async function miniaturaDaArte(img) {
  const largura = img.naturalWidth || img.width;
  const altura = img.naturalHeight || img.height;
  if (!largura || !altura) return null;
  try {
    const fator = Math.min(1, LADO_DA_MINIATURA / Math.max(largura, altura));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(largura * fator));
    canvas.height = Math.max(1, Math.round(altura * fator));
    const ctx = canvas.getContext("2d");
    await prepararPrevias([img]);
    // A miniatura da animação da busca já sai daqui, da prévia pronta: quando
    // a pessoa clicar em Optmizar, a mesa monta com a arte desde o primeiro
    // quadro, em vez de retângulos esperando a imagem.
    prepararMiniaturas([img]);
    // A redução de 1.024 para 96 px sai do bitmap, e não do canvas: desenhar a
    // prévia no canvas a subia para a placa de vídeo, e o `toDataURL` esperava
    // por isso. Nesse tamanho a "high" é barata e evita a miniatura serrilhada.
    const fonte = previaDaArte(img) || img;
    const pequena = typeof createImageBitmap === "function"
      ? await createImageBitmap(fonte, {
        resizeWidth: canvas.width, resizeHeight: canvas.height, resizeQuality: "high",
      }).catch(() => null)
      : null;
    ctx.drawImage(pequena || fonte, 0, 0, canvas.width, canvas.height);
    if (pequena) pequena.close();
    return canvas.toDataURL("image/png");
  } catch (e) {
    return null; // canvas bloqueado: a tabela cai na arte inteira, como antes
  }
}

/**
 * As peças de um projeto entram no Encaixe.
 *
 * Bem mais simples que o caminho do molde: no molde a peça é um contorno, e a
 * arte ainda precisa ser desenhada dentro dele. Aqui a arte **já é** a peça —
 * a estampa foi aplicada na camisa antes de entrar no projeto —, então basta
 * carregar a imagem e dizer a medida guardada.
 *
 * `pecas` vem da tela de Projetos: { nome, url, largura, altura, quantidade }.
 * `unidades` multiplica a quantidade de cada uma: é a repetição do pedido.
 * `pedidos` é o pedido de cada peça (ver `mandarProjeto`).
 */
async function mandarProjetoParaOEncaixe(nomeDoProjeto, pecas, unidades, pedidos) {
  if (carregamentoAtivo) throw new Error("Aguarde o trabalho atual terminar antes de enviar mais peças.");

  const totalAntes = pecasEncaixe.length;
  iniciarCarregamentoArquivos(pecas.length, "projeto salvo");
  btnEncaixar.disabled = true;

  try {
    // Primeiro as imagens, todas, e só depois o fundo — em lote, nos workers.
    // O projeto guarda a arte **original**, com o fundo que ela tinha: a
    // biblioteca não é lugar de guardar imagem recortada, porque um recorte
    // errado não teria volta. Quem recorta é esta passagem, do mesmo jeito e
    // com o mesmo código de quando o arquivo é arrastado direto para o Encaixe
    // — sem isso a peça entra como o retângulo inteiro, fundo e tudo, e o
    // encaixe reserva espaço para a moldura branca.
    // As artes de um projeto são grandes (uma camiseta em 300 dpi passa de 29
    // megapixels). Carregá-las num <img> e desenhar force a decodificação a
    // acontecer NA THREAD DA TELA, no primeiro `drawImage` — medido em 1,2 a
    // 1,8 s por arte, que é o que fazia o navegador acusar a página como
    // travada. `createImageBitmap` decodifica fora da thread: o mesmo trabalho
    // total, mas a página continua respondendo (o maior bloqueio caiu de
    // 1928 ms para 149 ms nas quatro artes de uma camiseta).
    //
    // `await img.decode()` foi testado e NÃO resolve: o `drawImage` seguinte
    // decodifica de novo.
    const imagens = [];
    const blobs = [];
    const abertas = [];
    for (let indice = 0; indice < pecas.length; indice++) {
      atualizarCarregamentoArquivo(indice, pecas.length,
        pecas[indice].nome || `arte ${indice + 1}`);
      await respirarNaTela();
      const blob = await fetch(pecas[indice].url).then((r) => r.blob());
      blobs.push(blob);
      const teto = ladoDeTrabalho(Math.max(pecas[indice].largura, pecas[indice].altura));
      const aberta = await abrirArteGuardada(blob, pecas[indice].url, pecas[indice].nome, teto);
      abertas.push(aberta);
      imagens.push(aberta.img);
      await respirarNaTela();
    }

    // Ler os pixels é o pedaço pesado e ele roda na thread da tela — só ela tem
    // canvas. `respirarNaTela` entre uma arte e outra é o que mantém a página
    // respondendo; sem isso, quatro artes grandes viravam um bloco só e o
    // navegador acusava a página como travada.
    atualizarCarregamento({
      etapa: "Preparando as artes",
      titulo: "Tirando o fundo",
      detalhe: `${pecas.length} arte${pecas.length === 1 ? "" : "s"} · deixando só a peça`,
    });
    // A arte de PDF não passa pelo recorte (ver abaixo): não vai para a conta.
    const semFundos = await tirarFundoDosArquivos(blobs.map((b, i) => (abertas[i].pdf ? null : b)), false, async (i, total) => {
      atualizarCarregamento({
        etapa: "Preparando as artes",
        titulo: "Tirando o fundo",
        detalhe: `${pecas[i] ? pecas[i].nome : `arte ${i + 1}`} · ${i + 1} de ${total}`,
        progresso: 20 + Math.round((i / Math.max(1, total)) * 60),
      });
      await respirarNaTela();
    }, pecas.map((p) => ladoDeTrabalho(Math.max(p.largura, p.altura))));
    await respirarNaTela();

    for (let indice = 0; indice < pecas.length; indice++) {
      const p = pecas[indice];
      // PDF não passa pelo recorte: a página já vem desenhada com fundo
      // transparente, como no arrasto (ver `lerArtePDFdoArquivo`).
      const pdf = abertas[indice].pdf;
      const cortada = pdf ? null : semFundos[indice];
      // O giro de antes do encaixe: o guardado (a Reposição traz o de quando o
      // trabalho saiu, com a medida de pé), ou, no que foi guardado sem ele, o
      // que a proporção da arte original denuncia (ver `giroPelaProporcao`).
      // Lido antes do `close`, da arte inteira, que é a que a medida descreve.
      const giroGuardado = [0, 90, 180, 270].includes(Number(p.rotacaoBase)) ? Number(p.rotacaoBase) : null;
      const rotacaoBase = giroGuardado ?? giroPelaProporcao(p.largura, p.altura,
        imagens[indice].naturalWidth || imagens[indice].width,
        imagens[indice].naturalHeight || imagens[indice].height);
      const trocaMedida = giroGuardado !== null && giroGuardado % 180 !== 0;
      // `null` quer dizer que não havia fundo em volta para tirar (arte que já
      // vem transparente, ou que sangra até a borda). Aí vale a original.
      const img = cortada ? cortada.img : imagens[indice];
      if (cortada) imagens[indice].close?.();
      // A miniatura da tabela é um <img>, então precisa de um endereço; o
      // desenho do encaixe usa o bitmap. São a mesma arte por caminhos
      // diferentes: endereço para a tela, pixels prontos para o cálculo.
      const endereco = abertas[indice].endereco;

      const novaPeca = {
        id: proximoIdPeca++,
        nome: p.nome,
        src: endereco,
        ...(pdf ? { pdfOriginal: pdf } : { arquivoOriginal: blobs[indice] }),
        fundoNaExportacao: cortada ? "auto" : null,
        miniatura: await miniaturaDaArte(img),
        img,
        pxW: img.naturalWidth || img.width,
        pxH: img.naturalHeight || img.height,
        // A medida vem do projeto, não do arquivo: ela já foi conferida uma vez
        // e corrigida à mão se precisava. Reler o dpi aqui desfaria isso.
        largura: trocaMedida ? p.altura : p.largura,
        altura: trocaMedida ? p.largura : p.altura,
        ...(rotacaoBase ? { rotacaoBase } : {}),
        qtd: Math.max(1, Math.round(p.quantidade * unidades)),
        qtdDoArquivo: false,
        // O giro guardado (a Reposição traz o de quando foi exportado); sem
        // ele, o padrão da tela.
        giro: ["180", "fixa", "livre"].includes(p.giro) ? p.giro : giroPadrao(),
        contorno: "auto",
        origem: `projeto ${nomeDoProjeto}${cortada ? " · fundo removido" : ""}`,
        pedido: pedidos[indice],
        sigla: p.sigla ? normalizarSigla(p.sigla) : undefined,
      };
      pecasEncaixe.push(novaPeca);
      if (cortada) enderecoQuandoPronto(novaPeca, cortada);
      concluirCarregamentoArquivo(indice, pecas.length);
      await respirarNaTela();
    }
    renderPecasEncaixe();
    const adicionadas = pecasEncaixe.length - totalAntes;
    const total = pecasEncaixe.reduce((soma, p) => soma + p.qtd, 0);
    // O envio NÃO calcula nada: quem aperta "Optmizar" é a pessoa, depois
    // de escolher por quantos segundos a busca vai rodar. A mensagem diz isso
    // com todas as letras, senão a tela parece estar calculando sozinha.
    finalizarCarregamento("concluido", {
      etapa: "Peças na mesa",
      titulo: "Projeto carregado no Encaixe",
      detalhe: `${adicionadas} arte${adicionadas === 1 ? "" : "s"} de "${nomeDoProjeto}" `
        + `× ${unidades} unidade${unidades === 1 ? "" : "s"} = ${total} peças. `
        + `Escolha o tempo de procura e aperte "Optmizar".`,
    });
  } catch (err) {
    finalizarCarregamento("com-erro", {
      etapa: "Falha no envio",
      titulo: "Não foi possível preparar as peças",
      detalhe: err.message || "Revise o projeto e tente novamente.",
    });
    throw err;
  } finally {
    btnEncaixar.disabled = false;
  }
}

/**
 * Quantos arquivos podem ser abertos ao mesmo tempo.
 *
 * Não é "todos": uma arte de 30 megapixels decodificada ocupa uns 120 MB, e
 * quatro juntas passariam de meio giga na máquina que faz o encaixe. O teto
 * segura a memória e quase não custa tempo — o gargalo é o disco e o decodificador
 * do navegador, que com três em andamento já estão ocupados.
 */
function juntasNaLeitura(quantidade) {
  const nucleos = (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 4;
  return Math.max(1, Math.min(LEITURA_MAX_JUNTAS, nucleos - 1, quantidade));
}

/**
 * Roda `tarefa(indice)` para todos os índices, com no máximo `teto` em
 * andamento ao mesmo tempo.
 *
 * São `teto` linhas de produção puxando da mesma fila: cada uma pega o próximo
 * índice quando termina o anterior. Assim o arquivo pequeno não fica esperando
 * o grande da vez, que é o que acontecia quando isto era um `for` com `await`.
 */
async function emParalelo(quantidade, teto, tarefa) {
  let proximo = 0;
  const linhas = [];
  for (let i = 0; i < Math.min(teto, quantidade); i++) {
    linhas.push((async () => {
      while (proximo < quantidade) await tarefa(proximo++);
    })());
  }
  await Promise.all(linhas);
}

/*
 * A FILA DE ARQUIVOS.
 *
 * Arquivo que chega com um trabalho rodando (a busca, outra leitura) não abre
 * mais "Aguarde o trabalho atual terminar" — e não se perde: espera aqui, um
 * toast no canto conta, e ele entra sozinho quando o carregamento acaba
 * (`finalizarCarregamento` chama `seguirFila`). A promessa de quem mandou só
 * resolve quando o arquivo entrou de fato: quem entrega por `adicionarArquivos`
 * espera isso para limpar a própria lista.
 */
function entrarNaFila(files) {
  return new Promise((entrou) => {
    filaDeArquivos.push({ files, entrou });
    const quantos = filaDeArquivos.reduce((soma, f) => soma + f.files.length, 0);
    void window.__alertaOptmize?.mostrar({
      tipo: "info",
      toast: true,
      titulo: `${quantos === 1 ? "1 arquivo" : `${quantos} arquivos`} na fila`,
      texto: `${quantos === 1 ? "Entra" : "Entram"} na lista quando o trabalho atual terminar.`,
    });
  });
}

function seguirFila() {
  // Depois do que estiver terminando agora: o `finally` do `optmizar` ainda
  // vai marcar (ou não) a rodada seguinte.
  setTimeout(async () => {
    if (carregamentoAtivo || rodadaMarcada || filaDeArquivos.length === 0) return;
    const lote = filaDeArquivos;
    filaDeArquivos = [];
    try {
      await adicionarArquivos(lote.flatMap((f) => f.files));
    } finally {
      lote.forEach((f) => f.entrou());
    }
  }, 0);
}

async function adicionarArquivos(files) {
  if (!files || files.length === 0) return; // nada a fazer, e o painel nem abre
  if (carregamentoAtivo || rodadaMarcada) return entrarNaFila(files);

  // O .adsx não é peça: acompanha o PLT dele.
  const gabaritos = files.filter(ehGabarito);
  files = files.filter((f) => !ehGabarito(f));
  if (files.length === 0) {
    mostrarErroEncaixe("O .adsx sozinho não traz os contornos. Jogue junto o PLT do mesmo modelo.", "aviso");
    return;
  }
  const desenhosDeCorte = files.filter(ehArquivoDeCorte);

  // O Encaixe não pergunta de qual pedido é o lote: entra no do último que
  // entrou (P1 numa lista vazia).
  const pedido = ultimoPedido(pecasEncaixe);

  limparErroEncaixe();
  // Dois tipos de recado, e a janela muda de título por eles: o arquivo que
  // entrou com uma observação (aviso do PDF, do molde, da conversão de cor) é
  // "Atenção"; "Não deu certo" é só para o que não entrou.
  const recados = [];
  const naoEntraram = [];
  const totalAntes = pecasEncaixe.length;
  const labelArquivos = encaixeFilesInput.closest(".file-label");
  iniciarCarregamentoArquivos(files.length, "arquivo", files.map((f) => f.name));
  encaixeFilesInput.disabled = true;
  btnEncaixar.disabled = true;
  if (labelArquivos) labelArquivos.classList.add("carregando-arquivos");

  try {
    // Passada 1: abre cada arquivo e já monta a peça dele.
    //
    // Ler e montar ficam no mesmo laço de propósito. Eram duas passadas, e a
    // segunda só começava quando a primeira tinha terminado todos os arquivos
    // — a miniatura do primeiro esperava a leitura do último sem precisar.
    // Juntas, a miniatura de um arquivo é feita enquanto o seguinte ainda está
    // sendo lido.
    //
    // A peça é montada com a arte do jeito que ela veio, com fundo e tudo: o
    // nome, a medida em centímetros e a miniatura não dependem de o fundo ter
    // saído, e é isso que faz a linha aparecer sem esperar por ele.
    const crus = new Array(files.length).fill(null);
    const prontas = new Array(files.length).fill(null);
    const pecasComFundo = new Map(); // índice do arquivo -> a peça que entrou na tabela

    /*
     * O FUNDO DO LOTE ANTERIOR TERMINA ANTES DE ESTE ABRIR (2026-11-30).
     *
     * A segunda pasta começava a ser lida enquanto os workers ainda tiravam o
     * fundo da primeira — cada um com uma arte inteira em resolução de
     * impressão — e a leitura decodificava mais três artes ao mesmo tempo. Era
     * o pico que derrubava o processo da tela: o cliente adicionava a pasta G,
     * clicava para pôr mais arquivos e o programa fechava e reiniciava.
     * Esperar aqui custa os segundos que faltavam do lote de antes; a falha
     * dele não impede este (a arte entra como veio).
     */
    const fundoAnteriorPronto = await Promise.race([
      preparoDeFundo.then(() => true, () => true),
      new Promise((pronto) => setTimeout(() => pronto(false), 50)),
    ]);
    if (!fundoAnteriorPronto) {
      atualizarCarregamento({
        etapa: "Preparando arquivos",
        titulo: "Terminando o fundo das artes anteriores",
        detalhe: "Os arquivos novos entram logo em seguida.",
        progresso: 3,
      });
      await preparoDeFundo.catch(() => {});
    }

    /*
     * CADA ARQUIVO ENTRA NA TABELA ASSIM QUE FICA PRONTO, no lugar dele: a
     * ordem é a dos arquivos, e não a de quem terminou primeiro. Num lote
     * grande a tabela é redesenhada no máximo umas seis vezes por segundo.
     */
    let mostradoEm = 0;
    const mostrarProntas = () => {
      pecasEncaixe.splice(totalAntes, Infinity, ...prontas.filter(Boolean).flat());
      marcarLote(pecasEncaixe, totalAntes, pedido);
    };

    let lidos = 0;
    atualizarCarregamentoArquivo(0, files.length, files[0].name);
    await emParalelo(files.length, juntasNaLeitura(files.length), async (indice) => {
      const file = files[indice];
      try {
        if (ehArquivoPDF(file)) {
          // O PDF vem ANTES do molde vetorial de propósito: `ehArquivoDeMolde`
          // também diz sim para .pdf, e era por essa porta que ele entrava e se
          // desfazia. Na tela de Moldes a leitura como marcador continua
          // valendo — lá um PDF pode mesmo ser um marcador.
          const lido = await lerArtePDFdoArquivo(file);
          prontas[indice] = lido.pecas;
          lido.avisos.forEach((a) => recados.push(`"${file.name}": ${a}`));
        } else if (ehArquivoDeCorte(file)) {
          const lido = await lerPecasDeCorte(file, gabaritoDe(file, gabaritos, desenhosDeCorte));
          prontas[indice] = lido.pecas;
          lido.avisos.forEach((a) => recados.push(`"${file.name}": ${a}`));
        } else if (ehMoldeVetorial(file)) {
          const lido = await lerMoldesDoArquivo(file);
          prontas[indice] = lido.pecas;
          lido.avisos.forEach((a) => recados.push(`"${file.name}": ${a}`));
        } else {
          /*
           * O TIFF e o CMYK sem perfil passam pelo servidor ANTES da leitura:
           * um o navegador não abre, o outro ele abre e pinta errado. O que
           * volta é a mesma arte em sRGB, com o dpi de pé — e daqui para baixo
           * nada sabe a diferença. Ver `api/arte.ts`.
           */
          const preparada = await prepararArteParaONavegador(file);
          if (preparada.erro) recados.push(`"${file.name}": ${preparada.erro}`);

          const cru = await lerImagemCrua(preparada.file);
          crus[indice] = cru;
          // `cru.img` é o bitmap que a leitura acabou de decodificar e ainda
          // está vivo: a miniatura sai dele, sem decodificar nada de novo.
          const peca = await montarPecaDaImagem(cru, null, cru.img);
          // O que o navegador vai fazer com a cor desta arte. Só lê o cabeçalho
          // do arquivo (ver src/motores/corDoArquivo.js) — não decodifica nada, e
          // por isso não pesa na leitura. O diagnóstico é o do arquivo que a
          // tela VAI usar: convertida, a arte não carrega mais o risco de antes.
          peca.cor = preparada.convertida
            ? corDaArteConvertida(preparada)
            : await diagnosticoDeCorDoArquivo(file);
          /*
           * O ARQUIVO COMO ELE CHEGOU FICA GUARDADO.
           *
           * A peça passa a carregar a arte convertida, e é ela que vai para a
           * tela e para o PDF. Mas o botão da cor direta precisa dos QUATRO
           * CANAIS, que só existem no arquivo original — converter de novo a
           * partir do convertido seria converter o que já perdeu o CMYK.
           *
           * Guardar a referência não custa memória: o `File` é um ponteiro
           * para o arquivo em disco, e não os bytes dele.
           */
          peca.arquivoDeOrigem = file;
          peca.espacoDeOrigem = preparada.espaco || "";
          peca.corDireta = false;
          prontas[indice] = [peca];
          pecasComFundo.set(indice, peca);
        }
      } catch (err) {
        naoEntraram.push(err.message);
      }
      prontas[indice]?.forEach((p) => { p.pesoDoArquivo = file.size; });
      if (chegando?.[indice]) {
        chegando[indice].pecas = prontas[indice];
        chegando[indice].falhou = !prontas[indice];
      }
      lidos++;
      if (performance.now() - mostradoEm > 160) {
        mostrarProntas();
        renderPecasEncaixe();
        mostradoEm = performance.now();
      }
      atualizarCarregamentoArquivo(lidos, files.length, file.name);
      await respirarNaTela();
    });

    // Passada 2: a lista fechada, na ordem em que os arquivos vieram.
    mostrarProntas();

    // Passada 3: o fundo sai DEPOIS, com as peças já na tela. Não se espera por
    // ela aqui — é justamente esse `await` que fazia a tabela demorar.
    if (pecasComFundo.size > 0) {
      const lote = pecasComFundo;
      const desteLote = crus;
      fundoComecou([...lote.values()]);
      preparoDeFundo = preparoDeFundo.then(() => tirarFundoDepois(lote, desteLote));
    }
  } finally {
    if (naoEntraram.length > 0) mostrarErroEncaixe([...naoEntraram, ...recados].join(" "));
    else if (recados.length > 0) mostrarErroEncaixe(recados.join(" "), "aviso");
    renderPecasEncaixe();

    const adicionadas = pecasEncaixe.length - totalAntes;
    const nenhumArquivoValido = adicionadas === 0;
    const terminouComAvisos = recados.length > 0 && !nenhumArquivoValido;
    finalizarCarregamento(nenhumArquivoValido ? "com-erro" : terminouComAvisos ? "interrompido" : "concluido", {
      etapa: nenhumArquivoValido ? "Arquivos recusados" : terminouComAvisos ? "Pronto com avisos" : "Arquivos prontos",
      titulo: nenhumArquivoValido ? "Nenhuma peça foi adicionada" : emRisco() ? "Peças prontas para o risco" : "Peças preparadas para o encaixe",
      detalhe: nenhumArquivoValido
        ? "Não foi possível ler os arquivos. Veja o aviso da tela e tente novamente."
        : `${adicionadas} peça${adicionadas === 1 ? " foi adicionada" : "s foram adicionadas"}`
          + (terminouComAvisos ? ". Alguns arquivos precisam de atenção." : (emRisco() ? ". Agora é só montar o risco." : ". Agora você já pode fazer o encaixe.")),
    });

    encaixeFilesInput.disabled = false;
    btnEncaixar.disabled = false;
    atualizarBotaoPrincipal();
    if (labelArquivos) labelArquivos.classList.remove("carregando-arquivos");
  }
}

escopo.ouvir(encaixeFilesInput, "change", async () => {
  const files = Array.from(encaixeFilesInput.files || []);
  if (files.length > 0) await adicionarArquivos(files);
  encaixeFilesInput.value = ""; // permite reenviar o mesmo arquivo depois
});

/*
 * ===========================================================================
 * AS ÁREAS DE TRABALHO — vários encaixes abertos ao mesmo tempo, em abas
 * ===========================================================================
 *
 * Cada aba é um encaixe inteiro: a lista de peças, o risco pronto, a seleção,
 * o zoom e os campos do tecido. A aba da vez é a que mora nas variáveis de
 * sempre (`pecasEncaixe`, `ultimoResultado`...): o resto do arquivo não sabe
 * que existem outras. Trocar de aba é guardar o retrato da atual na sua
 * entrada de `areas` e vestir as variáveis com o retrato da outra.
 *
 * A Reposição abre a sua própria aba (pedido do dono em 2026-10-21): a peça
 * refeita não se mistura com o trabalho que estava na mesa, e ele continua
 * lá, intacto, a um clique.
 *
 * As abas vivem enquanto o programa está aberto, como a lista sempre viveu.
 * O nome se troca com dois cliques na aba.
 *
 * Não se troca de aba com trabalho rodando (leitura de arquivo ou busca): os
 * dois escrevem nas variáveis da aba da vez, e trocar no meio faria o
 * resultado cair na aba errada.
 */
const encaixeAreas = document.getElementById("encaixe-areas");
let proximoIdArea = 1;
let areas = [{ id: proximoIdArea++, nome: "Área 1", estado: null }];
let areaAtiva = areas[0].id;

const areaDaVez = () => areas.find((a) => a.id === areaAtiva);
const ocupadoDemaisParaTrocar = () => carregamentoAtivo || rodadaMarcada;

function retratoDaArea() {
  return {
    pecas: pecasEncaixe,
    resultado: ultimoResultado,
    antesDoComplemento,
    zoom: zoomDoRisco,
    camera,
    campos: {
      largura: encaixeLarguraInput?.value,
      espaco: encaixeEspacoInput?.value,
      espacoY: encaixeEspacoYInput?.value,
      borda: encaixeBordaInput?.value,
      bordaCor: corDaBordaEscolhida,
      comprimento: encaixeComprimentoInput?.value,
      giro: encaixeGiroTodasSelect?.value,
      sentido: sentidoUnico,
    },
  };
}

/**
 * A troca de aba que se VÊ: a mesa de antes sai empurrada pela nova, para o
 * lado da aba escolhida. Duas áreas vazias são iguais, e sem isto o clique
 * parecia não ter feito nada. As duas andam coladas e sem esmaecer: qualquer
 * vão entre elas mostra o fundo escuro, e isso é uma piscada.
 *
 * Chame ANTES de vestir a área nova, que é quando a de antes ainda está na
 * tela, e a função devolvida depois. As réguas ficam paradas.
 */
function prepararTrocaDeArea(lado) {
  const mesa = mesaInteira;
  if (!mesa.animate || !mesa.clientWidth || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  mesa.parentElement.querySelector(".mesa-de-antes")?.remove();

  const copia = mesa.cloneNode(true);
  copia.classList.add("mesa-de-antes");
  copia.setAttribute("aria-hidden", "true");
  copia.inert = true;
  // Quem aparece na mesa é decidido pelos ids, que a cópia não pode repetir.
  [...mesa.children].forEach((el, i) => copia.children[i].style.setProperty("display", getComputedStyle(el).display, "important"));
  const telas = copia.querySelectorAll("canvas");
  mesa.querySelectorAll("canvas").forEach((de, i) => { if (de.width && de.height) telas[i].getContext("2d").drawImage(de, 0, 0); });
  copia.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));

  return () => {
    mesa.after(copia);
    const w = mesa.clientWidth;
    const tempo = { duration: 300, easing: "cubic-bezier(.3, .7, .2, 1)" };
    // Passam por baixo das réguas e das barras (`.mesa-regua`, em producao.css).
    // Recortar aqui não serve: o recorte atrasa do movimento e abre uma fresta.
    const lugar = (x) => ({ transform: `translateX(${x}px)` });
    const entra = mesa.animate([lugar(lado * w), lugar(0)], tempo);
    const sai = copia.animate([lugar(0), lugar(-lado * w)], { ...tempo, fill: "forwards" });
    // Cada uma começaria quando ficasse pronta, e a diferença abria uma fresta.
    entra.startTime = sai.startTime = document.timeline.currentTime;
    setTimeout(() => copia.remove(), tempo.duration);
  };
}

/** Veste a tela com o retrato. Sem retrato (aba nova), mesa limpa e os campos como estão. */
function vestirArea(estado) {
  pecasEncaixe = estado ? estado.pecas : [];
  escolhidas.clear();
  ancoraDaEscolha = null;
  selecaoNoRisco.clear();
  zoomDoRisco = estado ? estado.zoom : 1;
  camera = estado?.camera || cantoDaMesa();
  mostrarZoom();

  if (estado) {
    const voltar = (campo, valor) => { if (campo && valor !== undefined) campo.value = valor; };
    voltar(encaixeLarguraInput, estado.campos.largura);
    voltar(encaixeEspacoInput, estado.campos.espaco);
    voltar(encaixeEspacoYInput, estado.campos.espacoY);
    voltar(encaixeBordaInput, estado.campos.borda);
    if (estado.campos.bordaCor) escolherCorDaBorda(estado.campos.bordaCor, { aoVivo: false });
    voltar(encaixeComprimentoInput, bancadaGuardada(estado.campos.comprimento));
    voltar(encaixeGiroTodasSelect, estado.campos.giro);
    if (SENTIDOS.includes(estado.campos.sentido)) sentidoUnico = estado.campos.sentido;
    marcarGiro();
  }

  limparErroEncaixe();
  if (ofertaDoGuardado) esconderOfertaDoGuardado();

  ultimoResultado = estado ? estado.resultado : null;
  antesDoComplemento = estado ? estado.antesDoComplemento : null;
  // A conferência pela arte para sozinha quando o risco deixa de ser o da
  // tela (`deveParar`). Se a aba saiu no meio dela, ela recomeça na volta —
  // senão o Exportar ficaria apagado para sempre esperando uma resposta.
  if (ultimoResultado && !ultimoResultado.sobreposto
      && ultimoResultado.conferencia?.estado === "conferindo") {
    conferirPelaArte(ultimoResultado, true);
  }
  travarSaidas(!ultimoResultado || !!producaoTravada());
  if (!btnEncaixar.disabled) atualizarBotaoPrincipal();

  renderPecasEncaixe();
  if (ultimoResultado) {
    renderResultado();
  } else {
    encaixeResultado.classList.add("hidden");
    redesenharMesaVazia();
  }
}

function trocarDeArea(id) {
  if (id === areaAtiva) return true;
  if (ocupadoDemaisParaTrocar()) {
    mostrarErroEncaixe("Espere o trabalho desta área terminar para trocar de área.", "aviso");
    return false;
  }
  const atual = areaDaVez();
  const destino = areas.find((a) => a.id === id);
  if (!destino) return false;
  const mostrarTroca = prepararTrocaDeArea(areas.indexOf(destino) > areas.indexOf(atual) ? 1 : -1);
  atual.estado = retratoDaArea();
  areaAtiva = destino.id;
  vestirArea(destino.estado);
  destino.estado = null; // quem guarda agora são as variáveis da tela
  renderAreas();
  mostrarTroca();
  return true;
}

/** Abre uma aba vazia e vai para ela. Devolve `false` se não deu para trocar. */
function abrirAreaNova(nome) {
  if (ocupadoDemaisParaTrocar()) {
    mostrarErroEncaixe("Espere o trabalho desta área terminar para abrir outra.", "aviso");
    return false;
  }
  const nova = { id: proximoIdArea++, nome: nome || `Área ${proximoIdArea - 1}`, estado: null };
  // Entra logo depois da aba da vez, e não no fim: é ao lado dela que o olho procura.
  areas.splice(areas.findIndex((a) => a.id === areaAtiva) + 1, 0, nova);
  const mostrarTroca = prepararTrocaDeArea(1);
  areaDaVez().estado = retratoDaArea();
  areaAtiva = nova.id;
  vestirArea(null);
  renderAreas();
  mostrarTroca();
  return true;
}

async function fecharArea(id) {
  const area = areas.find((a) => a.id === id);
  if (!area) return;
  const daVez = id === areaAtiva;
  if (daVez && ocupadoDemaisParaTrocar()) {
    mostrarErroEncaixe("Espere o trabalho desta área terminar para fechá-la.", "aviso");
    return;
  }
  const pecas = daVez ? pecasEncaixe : area.estado?.pecas || [];
  const comRisco = daVez ? !!ultimoResultado : !!area.estado?.resultado;
  if ((pecas.length || comRisco)
      && !(await uiConfirm(`Fechar "${area.nome}"? As peças e o risco desta área saem junto.`))) return;

  // A última aba não some: ela se esvazia, e a mesa continua tendo uma área.
  if (areas.length === 1) {
    for (const p of pecas) p.img?.close?.();
    area.nome = "Área 1";
    vestirArea(null);
    renderAreas();
    return;
  }

  const indice = areas.indexOf(area);
  const mostrarTroca = daVez ? prepararTrocaDeArea(areas[indice + 1] ? 1 : -1) : null;
  if (daVez) {
    const vizinha = areas[indice + 1] || areas[indice - 1];
    areaAtiva = vizinha.id;
    vestirArea(vizinha.estado);
    vizinha.estado = null;
  }
  const aba = encaixeAreas?.querySelector(`[data-area="${id}"]`);
  const largura = aba?.offsetWidth;
  areas.splice(indice, 1);
  for (const p of pecas) p.img?.close?.();
  renderAreas();
  mostrarTroca?.();
  // A aba fechada encolhe, e as vizinhas correm para o lugar dela.
  if (aba && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    aba.classList.remove("ativa");
    aba.inert = true;
    encaixeAreas.insertBefore(aba, encaixeAreas.children[indice]);
    aba.animate([{ width: `${largura}px`, minWidth: "0px", opacity: 1 }, { width: "0px", minWidth: "0px", opacity: 0 }], { duration: 160, easing: "ease-out", fill: "forwards" });
    setTimeout(() => aba.remove(), 160);
  }
}

async function renomearArea(id) {
  const area = areas.find((a) => a.id === id);
  if (!area) return;
  const nome = await uiPergunta({
    titulo: "Nome da área",
    texto: "Como esta área de trabalho vai se chamar?",
    valor: area.nome,
    confirmar: "Salvar",
  });
  const limpo = (nome || "").trim().slice(0, 60);
  if (!limpo) return;
  area.nome = limpo;
  renderAreas();
}

/** As abas já desenhadas: só a que acabou de abrir cresce. */
let abasNaTela = new Set(areas.map((a) => a.id));

function renderAreas() {
  if (!encaixeAreas) return;
  const acesa = encaixeAreas.querySelector(".encaixe-area.ativa:not(.saindo)");
  const de = acesa && { id: Number(acesa.dataset.area), x: acesa.offsetLeft, w: acesa.offsetWidth };
  encaixeAreas.innerHTML = areas.map((a) => {
    const ativa = a.id === areaAtiva;
    return `
      <span class="encaixe-area${ativa ? " ativa" : ""}${abasNaTela.has(a.id) ? "" : " abrindo"}" data-area="${a.id}">
        <button type="button" class="encaixe-area-nome" data-area-ir="${a.id}"
                title="${escapeHtml(a.nome)} — dois cliques para renomear"
                aria-pressed="${ativa ? "true" : "false"}">${escapeHtml(a.nome)}</button>
        <button type="button" class="encaixe-area-fechar" data-area-fechar="${a.id}"
                title="Fechar esta área" aria-label="Fechar ${escapeHtml(a.nome)}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg></button>
      </span>`;
  }).join("") + `
    <button type="button" class="encaixe-area-nova" data-area-nova title="Nova área de trabalho" aria-label="Nova área de trabalho">
      <svg class="size-3.5" viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#plus" /></svg>
    </button>`;
  abasNaTela = new Set(areas.map((a) => a.id));
  const ativa = encaixeAreas.querySelector(".encaixe-area.ativa");
  ativa?.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (ativa && de && de.id !== areaAtiva && areas.some((a) => a.id === de.id)) deslizarAba(de, ativa);
}

/** O fundo aceso corre da aba de antes até a nova (pedido do dono, 2026-12-28). */
function deslizarAba(de, ativa) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || ativa.classList.contains("abrindo")) return;
  const fundo = document.createElement("span");
  fundo.className = "encaixe-area-fundo";
  fundo.setAttribute("aria-hidden", "true");
  encaixeAreas.append(fundo);
  ativa.classList.add("chegando");
  const chegou = () => { fundo.remove(); ativa.classList.remove("chegando"); };
  const em = (x, w) => ({ transform: `translateX(${x}px)`, width: `${w}px` });
  fundo.animate([em(de.x, de.w), em(ativa.offsetLeft, ativa.offsetWidth)], { duration: 260, easing: "cubic-bezier(.3, .8, .3, 1)", fill: "forwards" })
    .finished.then(chegou, chegou);
}

if (encaixeAreas) {
  escopo.ouvir(encaixeAreas, "click", (e) => {
    const alvo = e.target.closest("[data-area-ir], [data-area-fechar], [data-area-nova]");
    if (!alvo) return;
    if (alvo.dataset.areaNova !== undefined) abrirAreaNova();
    else if (alvo.dataset.areaFechar) fecharArea(Number(alvo.dataset.areaFechar));
    else trocarDeArea(Number(alvo.dataset.areaIr));
  });
  // A aba nova nasce sem largura: só depois de crescer dá para rolar até ela.
  escopo.ouvir(encaixeAreas, "animationend", (e) => {
    if (e.animationName === "aba-abre") e.target.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  // Como no navegador, o botão do meio fecha a aba.
  escopo.ouvir(encaixeAreas, "auxclick", (e) => {
    const aba = e.button === 1 && e.target.closest("[data-area]");
    if (aba) fecharArea(Number(aba.dataset.area));
  });
  escopo.ouvir(encaixeAreas, "dblclick", (e) => {
    const alvo = e.target.closest("[data-area-ir]");
    if (alvo) renomearArea(Number(alvo.dataset.areaIr));
  });
  // A faixa corre de lado: a roda do mouse anda para baixo, então vira lado aqui também.
  escopo.ouvir(encaixeAreas, "wheel", (e) => {
    if (e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (encaixeAreas.scrollWidth <= encaixeAreas.clientWidth) return;
    e.preventDefault();
    encaixeAreas.scrollLeft += e.deltaY;
  }, { passive: false });
  renderAreas();
}

// Arrastar as imagens direto para a tabela também adiciona as peças.
const encaixePage = document.querySelector('.page[data-page="encaixe"]');
["dragenter", "dragover"].forEach((evt) => {
  escopo.ouvir(encaixePage, evt, (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    encaixePage.classList.add("arrastando");
  });
});
["dragleave", "drop"].forEach((evt) => {
  escopo.ouvir(encaixePage, evt, (e) => {
    if (evt === "dragleave" && e.relatedTarget && encaixePage.contains(e.relatedTarget)) return;
    encaixePage.classList.remove("arrastando");
  });
});
/*
 * O ARRASTAR ACEITA O MESMO QUE O SELETOR.
 *
 * Filtrava só pelo tipo que o sistema dá ao arquivo (`image/...`). Numa
 * máquina em que o Windows não conhece o .tif, o tipo vem vazio, e o TIFF
 * arrastado sumia em silêncio — enquanto o mesmo arquivo entrava pelo botão,
 * porque o `accept` do seletor olha a extensão. A lista agora é uma só: a do
 * `accept` do `#encaixe-files`.
 */
function aceitaNoEncaixe(f) {
  if (f.type.startsWith("image/") || ehMoldeVetorial(f) || ehGabarito(f)) return true;
  const nome = f.name.toLowerCase();
  return encaixeFilesInput.accept.split(",").map((s) => s.trim().toLowerCase())
    .some((tipo) => tipo.startsWith(".") && nome.endsWith(tipo));
}

escopo.ouvir(encaixePage, "drop", async (e) => {
  const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []).filter(aceitaNoEncaixe);
  if (files.length === 0) return;
  e.preventDefault();
  await adicionarArquivos(files);
});

/**
 * Modos de giro de uma peça:
 *   "180"   vira de cabeça para baixo — o giro que o tecido permite, porque
 *           mantém o sentido do fio (e do desenho) na mesma direção;
 *   "fixa"  não vira de jeito nenhum;
 *   "livre" também aceita deitar 90°, para arte que não tem sentido. São as
 *           quatro posições da volta inteira: 0°, 90°, 180° e 270°.
 *
 * O seletor "Giro de todas as peças" manda no lote todo e é o padrão de quem
 * chegar depois. Acertar uma peça sozinha continua sendo na coluna Girar da
 * tabela — o caso de uma ou duas exceções, que era o único jeito antes.
 */
const giroPadrao = () => encaixeGiroTodasSelect.value;
/** O molde segue o fio do tecido: nunca deita sozinho 90°. */
const giroDoMolde = (giro) => (giro === "livre" ? "180" : giro);

// ==================== LISTA DE PEÇAS ====================

/**
 * A linha de cada arquivo, e o que se abre embaixo dela.
 *
 * A linha é a do painel web: miniatura, nome, medida, quantidade e o X de
 * tirar — uma linha por arquivo, para caber lote grande na coluna sem rolar
 * até o fim do mundo.
 *
 * O que o full tem a mais mora no gaveta que abre ao clicar no nome: medida
 * exata, giro e CONTORNO. O contorno é a diferença do full para o lite — lá a
 * peça é sempre a caixa em volta da arte; aqui ela pode ser recortada pela
 * silhueta, e "Tirar o fundo" é o motor que descobre essa silhueta na imagem.
 * É um controle por peça porque a decisão é por peça: a arte com fundo branco
 * quer o motor, o molde vetorial já vem com contorno, e a estampa que sangra
 * até a borda quer a caixa mesmo.
 */
/*
 * ===========================================================================
 * OS GRUPOS: peças que a costureira quer achar juntas
 * ===========================================================================
 *
 * Marcar peças na tabela e apertar "Criar grupo" diz ao encaixe que elas devem
 * sair PERTO umas das outras no rolo. As seis partes de uma camisa G, por
 * exemplo: espalhadas em doze metros, quem corta à mão gasta mais tempo
 * procurando do que cortando.
 *
 * O grupo é só um nome guardado na peça (`peca.grupo`). Quem faz alguma coisa
 * com ele é o motor, e de um jeito barato: as peças do grupo entram grudadas na
 * fila de encaixe (ver "OS GRUPOS DA PESSOA", em encaixe-motor.js). Peça de fora
 * continua podendo cair num vão entre elas — o grupo fica numa REGIÃO, não numa
 * faixa isolada, e é isso que mantém o custo em tecido baixo.
 *
 * A seleção mora fora da peça, num conjunto de ids à parte: ela é estado de
 * TELA, não do trabalho, e não faz sentido nem ser salva no projeto nem
 * sobreviver a uma troca de lista.
 */

// Letras, não números: "Grupo B" se lê e se fala na mesa de corte, "Grupo 2"
// se confunde com quantidade. Depois de Z volta a AA.
function proximoNomeDeGrupo() {
  const usados = new Set(pecasEncaixe.map((p) => p.grupo).filter(Boolean));
  for (let n = 0; n < 700; n++) {
    let nome = "";
    let resto = n;
    do {
      nome = String.fromCharCode(65 + (resto % 26)) + nome;
      resto = Math.floor(resto / 26) - 1;
    } while (resto >= 0);
    if (!usados.has(nome)) return nome;
  }
  return `G${Date.now()}`;
}

// A cor sai do nome, então o mesmo grupo tem sempre a mesma cor, sem precisar
// guardar nada — e ela é a mesma paleta das peças, para a tela não ganhar um
// segundo vocabulário de cor.
function corDoGrupo(nome) {
  let n = 0;
  for (let i = 0; i < nome.length; i++) n = (n * 31 + nome.charCodeAt(i)) >>> 0;
  return CORES_PECA[n % CORES_PECA.length];
}

/**
 * A QUANTIDADE PARA TODOS, no campo da janela do Optmizar. `0` = campo vazio:
 * cada arquivo fica com a quantidade dele.
 */
const quantidadeParaTodos = () => Math.max(0, Math.floor(Number(encaixeQtdTodas?.value) || 0));

/** Quantas cópias o encaixe vai ter, já contando a quantidade digitada na janela. */
function copiasDoTrabalho() {
  const paraTodos = quantidadeParaTodos();
  return pecasEncaixe.reduce((soma, p) => soma + (paraTodos || Number(p.qtd) || 0), 0);
}

/** Ao confirmar, a quantidade digitada vale para a lista inteira. */
function aplicarQtdEmTodos() {
  const quantidade = quantidadeParaTodos();
  if (!quantidade) return;
  pecasEncaixe.forEach((p) => {
    p.qtd = quantidade;
    p.qtdDoArquivo = false;
  });
  renderPecasEncaixe();
}

/**
 * O risco que está na tela foi feito com os grupos de antes; mexer neles o
 * invalida do mesmo jeito que tirar uma peça invalida (ver o clique do `×`).
 */
function grupoMudou(recado) {
  renderPecasEncaixe();
  if (!ultimoResultado) return;
  guardarResultado(null);
  encaixeResultado.classList.add("hidden");
  redesenharMesaVazia();
  encaixeAndamento.textContent = recado;
  encaixeAndamento.classList.remove("hidden");
}

/*
 * ===========================================================================
 * O GIRO PRÓPRIO DA PEÇA (2026-11-09)
 * ===========================================================================
 *
 * "Aquela peça pode girar 90° e as outras não, porque têm que seguir o
 * sentido do tecido." O giro é escolhido na janela da peça (dois cliques no
 * arquivo): Gira 90° (livre), Só 180° ou Não gira (fixa).
 *
 * A escolha fica anotada em `giroProprio`, e o seletor geral do Optmizar NÃO
 * passa por cima dela: sem isso, liberar três peças e depois clicar em
 * "Sentido único" apagaria as três sem aviso. A peça com giro próprio ganha
 * um selo na lista, para a exceção ficar à vista. "Padrão" tira a anotação e
 * a peça volta a seguir o Optmizar.
 *
 * Não refaz o encaixe da tela, igual a mexer na medida: vale no próximo.
 */
function giroDasPecas(pecas, valor) {
  pecas.forEach((peca) => {
    peca.giroProprio = valor !== "padrao";
    peca.giro = valor === "padrao" ? giroPadrao() : valor;
  });
  // O sentido único só põe o "A" no lugar de peça em "fixa": quem saiu dele
  // volta ao giro dela, quem entrou ganha o sentido.
  aplicarSentido();
  renderPecasEncaixe();
}

/** O selo da peça com giro próprio, ou nada quando ela segue o Optmizar. */
const SELO_DO_GIRO = {
  livre: { texto: "90°", dica: "Giro próprio: pode girar 90°" },
  180: { texto: "180°", dica: "Giro próprio: só vira 180°" },
  fixa: { texto: "fixa", dica: "Giro próprio: não gira, segue o sentido do tecido" },
};
function seloDoGiro(peca) {
  const selo = peca.giroProprio && SELO_DO_GIRO[peca.giro];
  if (!selo) return "";
  return `<span class="shrink-0 rounded border border-ambar px-1 font-mono text-[8px] font-semibold uppercase leading-[1.4] text-ambar"
               title="${selo.dica}. Para voltar ao do Optmizar, dê dois cliques e escolha Padrão.">${selo.texto}</span>`;
}

/*
 * ===========================================================================
 * O AVISO DE COR
 * ===========================================================================
 *
 * O programa carrega toda arte por canvas, e canvas só existe em RGB. Arte em
 * CMYK, ou em RGB sem dizer em que espaço está, é convertida pelo navegador de
 * um jeito que não é o do Photoshop — o desenho sai certo e a COR não. Metade
 * das artes desta loja está num desses dois casos (ver src/motores/corDoArquivo.js).
 *
 * O aviso é só o selo na linha da peça. A tira com as miniaturas ("4 artes
 * podem sair com a cor diferente") e o selo "sem perfil" saíram em 2026-12-27,
 * a pedido do dono: foto de celular e PNG comum caem ali, e o aviso aparecia em
 * quase todo trabalho. Ficam os que dizem algo raro: CMYK e arte convertida.
 */
const COR_SELO = {
  cmyk: { rotulo: "CMYK", classe: "selo-cor-cmyk" },
  convertida: { rotulo: "convertida", classe: "selo-cor-convertida" },
  "perfil-assumido": { rotulo: "perfil assumido", classe: "selo-cor-perfil" },
};

/**
 * O que dizer de uma arte que o servidor converteu.
 *
 * O risco de antes (CMYK, ou arquivo que nem abria) deixou de existir: o que a
 * tela tem na mão agora é sRGB de verdade. O que sobra é contar o que foi
 * feito — e, quando o perfil foi assumido, dizer isso com todas as letras.
 */
function corDaArteConvertida(preparada) {
  if (preparada.perfilAssumido) {
    return {
      risco: "perfil-assumido",
      perfil: "perfil de impressão assumido",
      titulo: "Convertida com um perfil assumido",
      detalhe: "Esta arte estava em CMYK e não dizia em que perfil. O Optmize a converteu "
        + "assumindo o perfil de impressão padrão — a cor fica muito perto da certa, mas "
        + "quem garante é o arquivo trazer o próprio perfil.",
    };
  }
  return {
    risco: "convertida",
    perfil: preparada.espaco === "cmyk" ? "convertida de CMYK" : "convertida para sRGB",
    titulo: "Convertida para a cor da tela",
    detalhe: "O navegador não lê este arquivo do jeito que ele veio. O Optmize o converteu "
      + "no servidor, pelo perfil do próprio arquivo, e é essa arte que vai para o risco e "
      + "para o PDF.",
  };
}

/*
 * O SELO DE COR ("CMYK", "convertida"), na linha da peça, depois do nome. No
 * HTML ele vem antes; quem o põe no lugar é o `order` de producao.css.
 */
function seloDeCor(peca) {
  const aviso = peca.cor && COR_SELO[peca.cor.risco];
  if (!aviso) return "";
  const texto = peca.cor.titulo ? `${aviso.rotulo} — ${peca.cor.titulo}` : aviso.rotulo;
  return `<span class="peca-selo-topo"><span class="selo-cor ${aviso.classe}"`
    + ` title="${escapeHtml(texto)}">${aviso.rotulo}</span></span>`;
}

/**
 * A medida no campo da gaveta: duas casas. A peça guarda a medida exata do
 * arquivo (30,3022 cm), e o campo mostraria todas as casas; o centésimo de
 * centímetro (0,1 mm) é o que se lê numa régua.
 */
const noCampo = (cm) => Math.round(cm * 100) / 100;

/*
 * ===========================================================================
 * AS FOLHAS NO MEIO DA TELA
 * ===========================================================================
 *
 * Um quadrado por arquivo, na mesma mesa do encaixe: no tamanho real, em cima
 * da grade e com as réguas valendo. Entra no instante em que o arquivo é
 * escolhido, brilha enquanto ele é lido e vira a arte quando fica pronto. Os
 * quadrados vão um embaixo do outro até fechar a largura do tecido, e aí
 * começa outra coluna: é arrumação para ver, e não encaixe. As cópias não se
 * repetem: a conta vai no nome ("×12").
 *
 * As folhas são reaproveitadas de um desenho para o outro (`folhas`), para a
 * lista poder ser refeita a cada arquivo sem nada piscar. Com encaixe na mesa
 * elas saem (ver producao.css).
 */
const encaixeFolhas = document.getElementById("encaixe-folhas");
/*
 * O zoom do risco. 1 é "o que cabe na altura da bancada" — o mesmo ponto de
 * partida do painel web, onde 100% é a vista inteira e não uma escala absoluta.
 *
 * Num rolo de 25 m a vista inteira deixa cada peça com poucos milímetros na
 * tela; é onde se confere o desenho como um todo. Aproximar é o que permite
 * ver se a folga entre duas peças ficou como pedido.
 */
let zoomDoRisco = 1;
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 8;
const ZOOM_PASSO = 1.3;
const folhas = new Map(); // "p<id da peça>" ou "a<lugar no lote>" -> a folha
let folhasNaMesa = []; // `{ el, peca }`, na ordem da lista
let filaDeFolhas = Promise.resolve();
let pxDasFolhas = 1; // px de tela por cm de tecido, com o zoom
let comprimentoDasFolhas = 0; // cm que os quadrados ocupam no rolo
/*
 * A CÂMERA: onde o canto do rolo está na mesa, em px. A mesa não tem rolagem do
 * navegador, que não deixa passar do começo: ela anda para qualquer lado, com a
 * mesma câmera na mesa vazia, nos arquivos e no encaixe pronto.
 */
let camera = cantoDaMesa();
/** Sem arquivo, a mesa mostra 5 m de tecido; com arquivo, ele não tem fim (pedido do dono, 2026-12-28). */
const MESA_VAZIA_CM = 500;
const mesaInteira = encaixeResultado.parentElement;
let mesaArrastada = false; // o arrasto de agora marca quadrados, e não é um clique

function novaFolha() {
  const el = document.createElement("div");
  el.className = "folha";
  el.setAttribute("role", "listitem");
  el.innerHTML = '<span class="folha-arte"><canvas></canvas></span><span class="folha-nome"></span>';
  return el;
}

/** Pinta a arte na folha, uma por vez, com os pixels do tamanho em que ela aparece. */
function pintarFolha(el, peca, ladoNaTela) {
  const lado = Math.min(900, Math.max(64, Math.ceil(ladoNaTela * (window.devicePixelRatio || 1))));
  if (el._arte === peca.img && lado <= el._lado * 1.25) return;
  el._arte = peca.img;
  el._lado = lado;
  filaDeFolhas = filaDeFolhas.then(async () => {
    if (!el.isConnected || el._arte !== peca.img || el._lado !== lado) return;
    const canvas = el.querySelector("canvas");
    const fonte = previaDaArte(peca.img) || peca.img;
    const w = fonte.naturalWidth || fonte.width;
    const h = fonte.naturalHeight || fonte.height;
    const fator = Math.min(1, lado / Math.max(w, h));
    const medida = { resizeWidth: Math.max(1, Math.round(w * fator)), resizeHeight: Math.max(1, Math.round(h * fator)) };
    const pequena = await createImageBitmap(fonte, { ...medida, resizeQuality: "medium" });
    canvas.width = medida.resizeWidth;
    canvas.height = medida.resizeHeight;
    canvas.getContext("2d").drawImage(pequena, 0, 0);
    pequena.close();
  }).catch(() => {
    // A arte foi trocada ou solta no meio do caminho: vale a miniatura da tabela.
    if (peca.miniatura) el.querySelector(".folha-arte").style.backgroundImage = `url("${peca.miniatura}")`;
  }).finally(() => el.classList.add("pronta"));
}

/**
 * Põe cada quadrado no lugar dele no tecido. A medida que ainda não se sabe
 * (arquivo sendo lido) é a média dos que já ficaram prontos.
 */
function arrumarFolhas(larguraTecido) {
  const mesa = encaixeFolhas.parentElement;
  const prontas = folhasNaMesa.filter((f) => f.peca);
  const media = (lado, padrao) => (prontas.length
    ? prontas.reduce((soma, f) => soma + f.peca[lado], 0) / prontas.length : padrao);
  const palpite = { largura: media("largura", 45), altura: media("altura", 60) };

  const FOLGA = 1; // cm entre um quadrado e outro
  let x = 0;
  let y = 0;
  let coluna = 0;
  const lugares = folhasNaMesa.map(({ el, peca }) => {
    let { largura: w, altura: h } = peca || palpite;
    // Mais alta que o tecido: só cabe deitada.
    const deitada = h > larguraTecido && w <= larguraTecido;
    if (deitada) [w, h] = [h, w];
    if (y > 0 && y + h > larguraTecido + 1e-6) { x += coluna + FOLGA; y = 0; coluna = 0; }
    const lugar = { el, peca, x, y, w, h, deitada };
    y += h + FOLGA;
    coluna = Math.max(coluna, w);
    return lugar;
  });
  const comprimento = x + coluna;

  const px = escalaDaMesa(mesa.clientHeight, larguraTecido) * zoomDoRisco;
  pxDasFolhas = px;
  comprimentoDasFolhas = comprimento;
  lugares.forEach((l) => {
    Object.assign(l.el.style, {
      left: `${l.x * px}px`, top: `${l.y * px}px`, width: `${l.w * px}px`, height: `${l.h * px}px`,
    });
    if (!l.peca) return;
    // A arte é desenhada em pé e girada pelo CSS: o giro dado à peça e o de caber.
    const giro = (rotacaoBaseDe(l.peca) + (l.deitada ? 90 : 0)) % 360;
    const deLado = giro % 180 !== 0;
    Object.assign(l.el.querySelector("canvas").style, {
      width: `${(deLado ? l.h : l.w) * px}px`,
      height: `${(deLado ? l.w : l.h) * px}px`,
      transform: `translate(-50%, -50%) rotate(${giro}deg)`,
    });
    pintarFolha(l.el, l.peca, Math.max(l.w, l.h) * px);
  });
}

function desenharFolhas() {
  encaixePage.classList.toggle("com-arquivos", pecasEncaixe.length > 0 || !!chegando);
  if (!encaixeFolhas) return;

  const lista = [];
  const doLote = new Set();
  (chegando || []).forEach((a, i) => a.pecas?.forEach((peca, k) => {
    doLote.add(peca.id);
    // A folha que brilhava é a mesma que passa a mostrar a arte.
    const brilhando = folhas.get(`a${i}`);
    if (k === 0 && brilhando) {
      folhas.delete(`a${i}`);
      folhas.set(`p${peca.id}`, brilhando);
    }
  }));
  pecasEncaixe.forEach((peca) => { if (!doLote.has(peca.id)) lista.push({ chave: `p${peca.id}`, peca }); });
  (chegando || []).forEach((a, i) => {
    if (a.pecas) a.pecas.forEach((peca) => lista.push({ chave: `p${peca.id}`, peca }));
    else if (!a.falhou) lista.push({ chave: `a${i}`, nome: a.nome });
  });

  const vivas = new Set(lista.map((l) => l.chave));
  folhas.forEach((el, chave) => { if (!vivas.has(chave)) { el.remove(); folhas.delete(chave); } });
  lista.forEach(({ chave, peca, nome }, i) => {
    let el = folhas.get(chave);
    if (!el) folhas.set(chave, el = novaFolha());
    if (encaixeFolhas.children[i] !== el) encaixeFolhas.insertBefore(el, encaixeFolhas.children[i] || null);
    const rotulo = el.querySelector(".folha-nome");
    const copias = Number(peca?.qtd) || 1;
    const texto = peca ? `${peca.nome}${copias > 1 ? ` ×${copias}` : ""}` : nome;
    if (rotulo.textContent !== texto) { rotulo.textContent = texto; el.title = texto; }
    el.classList.toggle("tirando-fundo", !!peca?.tirandoFundo);
    // A mesma cor da linha na tabela.
    if (peca) el.style.setProperty("--cor", CORES_PECA[pecasEncaixe.indexOf(peca) % CORES_PECA.length] || "");
  });
  folhasNaMesa = lista.map(({ chave, peca }) => ({ el: folhas.get(chave), peca }));
  redesenharMesaVazia();
}

/** O peso do arquivo, como o Windows mostra. Peça de molde ou projeto salvo não tem arquivo. */
function pesoDaPeca(peca) {
  const bytes = peca.pesoDoArquivo || peca.arquivoDeOrigem?.size || peca.arquivoOriginal?.size;
  if (!bytes) return "—";
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${formatarNumero(bytes / 1024 / 1024, 1)} MB`;
}

/** A lixeira da tabela: a da linha tira o arquivo dela, a do cabeçalho tira todos. */
const lixeira = (qual, nome) => `<button type="button" class="tabela-lixeira" data-tirar="${qual}" title="${nome}" aria-label="${nome}">
  <svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#trash-2" /></svg></button>`;
const cabecalhoDaTabela = (comArquivo) => `<span class="tabela-cabecalho">
  <span aria-hidden="true">Arquivo</span><span class="ao-fim" aria-hidden="true">Tamanho</span><span class="ao-fim coluna-peso" aria-hidden="true">Peso</span><span class="no-meio" aria-hidden="true">Cópias</span>${comArquivo ? lixeira("todas", "Tirar todos os arquivos") : ""}</span>`;

/** Peça -> quando ela apareceu na lista, para a animação de chegada. */
const entradaNaLista = new WeakMap();

function renderPecasEncaixe() {
  desenharFolhas();
  if (ofertaDoGuardado && !ofertaAindaServe(ofertaDoGuardado)) esconderOfertaDoGuardado();
  encaixePecasBody.innerHTML = "";
  if (!btnEncaixar.disabled) atualizarBotaoPrincipal();
  acompanharRisco();

  if (pecasEncaixe.length === 0) {
    // A lista vazia é a própria tabela, sem arquivo: o cabeçalho e as linhas
    // vazias até o fim da tela. Não se clica nela: quem traz arquivo é o botão
    // Trabalho, a mesa ou arrastar.
    encaixePecasBody.innerHTML = `
      <div class="tabela-molde">${cabecalhoDaTabela(false)}<span class="tabela-sobra"></span></div>`;
    atualizarPainelDoTrabalho();
    desenharJanelaDaPeca();
    return;
  }

  const variosPedidos = temVariosPedidos(pecasEncaixe);

  encaixePecasBody.innerHTML = cabecalhoDaTabela(true);

  const agora = performance.now();
  let vez = 0;
  pecasEncaixe.forEach((peca, i) => {
    const cor = CORES_PECA[i % CORES_PECA.length];
    const linha = document.createElement("div");
    linha.className = "group tabela-item";
    // A linha nova cai no lugar (ver `.chegou`). A lista é refeita várias vezes
    // enquanto o lote é lido: o atraso negativo continua a queda de onde estava.
    if (!entradaNaLista.has(peca)) entradaNaLista.set(peca, agora + Math.min(vez++, 12) * 45);
    const falta = entradaNaLista.get(peca) - agora;
    if (falta > -1000) {
      linha.classList.add("chegou");
      linha.style.setProperty("--vez", falta / 45);
    }
    linha.innerHTML = `
      <div class="peca-linha tabela-linha${peca.tirandoFundo ? " tirando-fundo" : ""}" data-peca="${peca.id}" role="button" tabindex="0"
           title="${escapeHtml(peca.nome)} · dois cliques para abrir"
           aria-label="${escapeHtml(peca.nome)}: abrir giro, medida e contorno">
        <span class="tabela-arquivo">
          <span class="peca-thumb size-6! shrink-0" style="border-color: ${cor};"><img src="${peca.miniatura || peca.src}" alt=""${rotacaoBaseDe(peca) ? ` style="transform: rotate(${rotacaoBaseDe(peca)}deg);"` : ""} /></span>
          ${seloDeCor(peca)}
          <span data-nome-peca="${peca.id}" class="nome-da-peca text-[12px] text-tinta">${escapeHtml(peca.nome)}</span>
          ${seloDoGiro(peca)}
          ${peca.grupo ? `<span class="shrink-0 rounded px-1 font-mono text-[8px] font-semibold uppercase leading-[1.4]"
                 style="background: ${corDoGrupo(peca.grupo)}22; color: ${corDoGrupo(peca.grupo)}; border: 1px solid ${corDoGrupo(peca.grupo)}66;"
                 title="Grupo ${escapeHtml(peca.grupo)}: estas peças saem perto umas das outras no rolo">${escapeHtml(peca.grupo)}</span>` : ""}
          ${variosPedidos ? `<span data-pedido="${escapeHtml(pedidoDe(peca))}"
                 class="shrink-0 cursor-pointer rounded px-1 font-mono text-[8px] font-semibold uppercase leading-[1.4] text-white"
                 style="background: ${corDoPedido(pedidoDe(peca))};"
                 title="Pedido ${escapeHtml(pedidoDe(peca))} — clique para renomear">${escapeHtml(pedidoDe(peca))}</span>` : ""}
        </span>

        <span class="tabela-medida ao-fim" data-medida="${peca.id}">${formatarNumero(peca.largura, 1)} × ${formatarNumero(peca.altura, 1)} cm</span>
        <span class="tabela-medida ao-fim coluna-peso">${pesoDaPeca(peca)}</span>

        <input type="number" min="1" step="1" value="${peca.qtd}" data-campo="qtd" data-id="${peca.id}"
               aria-label="Cópias de ${escapeHtml(peca.nome)}"${peca.qtdDoArquivo ? ' title="Quantidade lida do nome do arquivo"' : ""}
               class="h-6.5! min-h-6.5! w-12! rounded-md! p-0! text-center! text-[0.78rem]!" />
        ${lixeira(peca.id, `Tirar ${escapeHtml(peca.nome)}`)}
      </div>`;
    encaixePecasBody.appendChild(linha);
  });

  // As linhas vazias continuam a tabela até o fim da tela, no mesmo zebrado.
  const sobra = document.createElement("div");
  sobra.className = `tabela-sobra${pecasEncaixe.length % 2 ? " comeca-clara" : ""}`;
  encaixePecasBody.appendChild(sobra);

  atualizarPainelDoTrabalho();
  pintarSelecao();
  desenharJanelaDaPeca();
}

/*
 * ===========================================================================
 * A JANELA DA PEÇA
 * ===========================================================================
 *
 * Dois cliques no arquivo, na lista ou na mesa (pedido do dono, 2026-12-27). A
 * linha ficou só com o que se lê e a quantidade: marcar, a setinha e o ×
 * saíram, e o que eles faziam mora aqui. Com vários arquivos escolhidos (Ctrl
 * ou Shift, ver "ESCOLHER ARQUIVOS"), a janela vale para todos.
 */
let pecasAbertas = []; // os ids das peças na janela
let saidaDaJanelaDaPeca = null;

const GIROS_DA_PECA = [
  { valor: "livre", icone: "icones.svg#rotate-cw", nome: "Gira 90°", dica: "deita e levanta" },
  { valor: "180", icone: "icones.svg#flip-vertical", nome: "Só 180°", dica: "ponta-cabeça" },
  { valor: "fixa", icone: "icones.svg#lock", nome: "Não gira", dica: "segue o tecido" },
  { valor: "padrao", icone: "icones.svg#settings", nome: "Padrão", dica: "o do Optmizar" },
];

/** Abre a janela da peça; se ela é uma das escolhidas, a janela vale para todas. */
function abrirPeca(id) {
  if (!pecasEncaixe.some((p) => p.id === id)) return;
  clearTimeout(saidaDaJanelaDaPeca);
  pecasAbertas = escolhidas.has(id) ? pecasEncaixe.filter((p) => escolhidas.has(p.id)).map((p) => p.id) : [id];
  desenharJanelaDaPeca();
  modalPeca.classList.remove("hidden", "saindo");
  document.body.classList.add("modal-aberto");
  modalPecaCorpo.querySelector('[data-giro-peca][aria-pressed="true"], [data-giro-peca]')?.focus();
}

function fecharPeca() {
  if (!pecasAbertas.length) return;
  const [id] = pecasAbertas;
  pecasAbertas = [];
  modalPeca.classList.add("saindo");
  document.body.classList.remove("modal-aberto");
  clearTimeout(saidaDaJanelaDaPeca);
  saidaDaJanelaDaPeca = setTimeout(() => {
    modalPeca.classList.add("hidden");
    modalPeca.classList.remove("saindo");
  }, 130);
  focarPeca(id);
}

const focarPeca = (id) => encaixePecasBody.querySelector(`[data-peca="${id}"]`)?.focus({ preventScroll: true });

/** As peças em que o campo mexe: na janela, todas as abertas; na linha, a dela. */
function pecasDoCampo(alvo) {
  const ids = modalPecaCorpo.contains(alvo) ? pecasAbertas : [Number(alvo.dataset.id)];
  return pecasEncaixe.filter((p) => ids.includes(p.id));
}

const medidaEscrita = (peca) => `${formatarNumero(peca.largura, 1)} × ${formatarNumero(peca.altura, 1)} cm`;

function desenharJanelaDaPeca() {
  if (!pecasAbertas.length) return;
  const abertas = pecasEncaixe.filter((p) => pecasAbertas.includes(p.id));
  const [peca] = abertas;
  if (!peca) { fecharPeca(); return; }
  const varias = abertas.length > 1;
  /** O valor que todas têm, ou `null` quando elas não combinam. */
  const comum = (ler) => (abertas.every((p) => ler(p) === ler(peca)) ? ler(peca) : null);

  document.getElementById("modal-peca-titulo").textContent = varias ? `${abertas.length} arquivos` : peca.nome;
  document.getElementById("modal-peca-medida").textContent = varias ? "O que mudar vale para todos" : medidaEscrita(peca);
  const arte = document.getElementById("modal-peca-arte");
  arte.src = peca.miniatura || peca.src;
  arte.style.transform = rotacaoBaseDe(peca) ? `rotate(${rotacaoBaseDe(peca)}deg)` : "";

  // Redesenhar troca os botões: o foco volta para o mesmo.
  const focado = modalPecaCorpo.contains(document.activeElement) ? document.activeElement.dataset.foco : null;
  const giroAtual = comum((p) => (p.giroProprio ? p.giro : "padrao"));
  const qtdAtual = comum((p) => p.qtd);
  const contornoAtual = comum((p) => p.contorno);
  const grupoAtual = comum((p) => p.grupo || "");
  const grupos = [...new Set(pecasEncaixe.map((p) => p.grupo).filter(Boolean))].sort();
  const opcao = (valor, texto, atual) => `<option value="${escapeHtml(valor)}"${valor === atual ? " selected" : ""}>${escapeHtml(texto)}</option>`;

  const misturado = (atual) => (atual === null ? '<option value="" disabled selected>Vários</option>' : "");

  modalPecaCorpo.innerHTML = `
    <div class="campo-bloco">
      <span class="campo-rotulo">Giro no encaixe</span>
      <div class="giro-escolha" role="group" aria-label="Giro no encaixe">
        ${GIROS_DA_PECA.map((g) => `
        <button type="button" class="giro-op" data-giro-peca="${g.valor}" data-foco="giro-${g.valor}" data-id="${peca.id}" aria-pressed="${g.valor === giroAtual}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><use href="${g.icone}" /></svg>
          <b>${g.nome}</b><small>${g.dica}</small>
        </button>`).join("")}
      </div>
    </div>

    ${abertas.every((p) => p.molde) ? `
    <div class="${varias ? "" : "campo-dupla"}">
      ${varias ? "" : `<label class="campo-medida"><span class="campo-rotulo">Nome da peça</span>
        <span class="campo-caixa"><input type="text" maxlength="40" value="${escapeHtml(peca.molde.nome)}" data-campo="molde-nome" data-foco="molde-nome" data-id="${peca.id}" /></span>
      </label>`}
      <label class="campo-medida"><span class="campo-rotulo">Tamanho</span>
        <span class="campo-caixa"><input type="text" maxlength="8" placeholder="P, M, G…" value="${escapeHtml((comum((p) => p.molde.tamanho) || "").replace("único", ""))}" data-campo="molde-tamanho" data-foco="molde-tamanho" data-id="${peca.id}" /></span>
      </label>
    </div>` : ""}

    <label class="campo-medida"><span class="campo-rotulo">${varias ? "Cópias de cada" : "Cópias"}</span>
      <span class="campo-caixa"><input type="number" min="1" step="1" value="${qtdAtual ?? ""}"${qtdAtual === null ? ' placeholder="várias"' : ""} data-campo="qtd" data-foco="qtd" data-id="${peca.id}" /></span>
    </label>

    ${varias ? "" : `
    <div class="campo-dupla">
      <label class="campo-medida"><span class="campo-rotulo">Largura</span>
        <span class="campo-caixa"><input type="number" min="0.1" step="0.1" value="${noCampo(peca.largura)}" data-campo="largura" data-foco="largura" data-id="${peca.id}" /><span class="campo-unidade">cm</span></span>
      </label>
      <label class="campo-medida"><span class="campo-rotulo">Altura</span>
        <span class="campo-caixa"><input type="number" min="0.1" step="0.1" value="${noCampo(peca.altura)}" data-campo="altura" data-foco="altura" data-id="${peca.id}" /><span class="campo-unidade">cm</span></span>
      </label>
    </div>`}

    <div class="campo-dupla">
      <label class="campo-medida"><span class="campo-rotulo">Contorno</span>
        <select data-campo="contorno" data-foco="contorno" data-id="${peca.id}">
          ${misturado(contornoAtual)}${opcao("auto", "Automático", contornoAtual)}${opcao("caixa", "Retângulo", contornoAtual)}${opcao("tirar-fundo", "Tirar o fundo", contornoAtual)}
        </select>
      </label>
      <label class="campo-medida" title="Peças do mesmo grupo saem perto umas das outras no rolo"><span class="campo-rotulo">Grupo</span>
        <select data-campo="grupo" data-foco="grupo" data-id="${peca.id}">
          ${misturado(grupoAtual)}${opcao("", "Nenhum", grupoAtual)}${grupos.map((g) => opcao(g, `Grupo ${g}`, grupoAtual)).join("")}${opcao("+", "Novo grupo", "")}
        </select>
      </label>
    </div>

    ${!varias && temVariosPedidos(pecasEncaixe) ? `
    <label class="campo-medida"><span class="campo-rotulo">Sigla no tecido</span>
      <span class="campo-caixa"><input type="text" maxlength="6" value="${escapeHtml(normalizarSigla(peca.sigla) || siglaDaPeca(peca.nome))}" data-campo="sigla" data-foco="sigla" data-id="${peca.id}" /></span>
    </label>` : ""}

    <!-- Girar a arte é para a que chegou deitada ou de ponta-cabeça. O giro de
         cima é outra coisa: o que o encaixe pode fazer a partir daqui. -->
    <div class="peca-janela-acoes">
      <button type="button" class="btn secondary" data-girar-peca="${peca.id}" data-foco="arte">
        <svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#rotate-cw" /></svg>
        ${varias ? "Virar as artes" : "Virar a arte"} 90°${!varias && rotacaoBaseDe(peca) ? ` · ${rotacaoBaseDe(peca)}°` : ""}
      </button>
      ${!varias && ehDeCmyk(peca) ? `
      <!-- A cor direta, do jeito do Corel. Só em arte que veio de CMYK: é o K
           dela que a conta usa. Ver "A CONVERSÃO DIRETA", em servidor/arte-entrada.js. -->
      <button type="button" class="btn secondary" data-cor-direta="${peca.id}" data-foco="cor" aria-pressed="${peca.corDireta ? "true" : "false"}"
              title="O preto do CMYK volta preto de verdade. Em troca, tom escuro de foto escurece mais.">
        <svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#droplet" /></svg>
        Cor direta${peca.corDireta ? " · ligada" : ""}
      </button>` : ""}
      <button type="button" class="btn secondary peca-janela-tirar" data-del-peca="${peca.id}" data-foco="tirar">
        <svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#trash-2" /></svg>
        ${varias ? `Tirar os ${abertas.length}` : "Tirar do encaixe"}
      </button>
    </div>
    ${ultimoResultado ? `<p class="peca-janela-nota">O que mudar aqui vale no próximo encaixe.</p>` : ""}`;

  if (focado) modalPecaCorpo.querySelector(`[data-foco="${focado}"]`)?.focus({ preventScroll: true });
}

escopo.ouvir(document.getElementById("btn-fechar-peca"), "click", fecharPeca);
fecharNoVeu(modalPeca, fecharPeca);
escopo.ouvir(window, "keydown", (e) => { if (e.key === "Escape" && !document.querySelector(".alerta-caixa")) fecharPeca(); });

/*
 * ESCOLHER ARQUIVOS, como no Windows e no TheoryRip: um clique escolhe um, Ctrl
 * soma ou tira, Shift pega do último clicado até ali. Vale na lista e nos
 * quadrados da mesa. Dois cliques num escolhido abrem a janela de todos.
 */
const escolhidas = new Set();
let ancoraDaEscolha = null; // de onde o Shift conta
let recolhimento = null;

function pintarSelecao() {
  const vivas = new Set(pecasEncaixe.map((p) => p.id));
  escolhidas.forEach((id) => { if (!vivas.has(id)) escolhidas.delete(id); });
  encaixePecasBody.querySelectorAll("[data-peca]").forEach((linha) => {
    const sim = escolhidas.has(Number(linha.dataset.peca));
    linha.classList.toggle("escolhida", sim);
    linha.setAttribute("aria-pressed", String(sim));
  });
  folhasNaMesa.forEach((f) => f.el.classList.toggle("escolhida", !!f.peca && escolhidas.has(f.peca.id)));
}

function escolherPeca(id, { ctrl = false, shift = false } = {}) {
  clearTimeout(recolhimento);
  const ids = pecasEncaixe.map((p) => p.id);
  const ate = ids.indexOf(id);
  if (ate < 0) return;
  if (shift) {
    const de = Math.max(0, ids.indexOf(ancoraDaEscolha));
    if (!ctrl) escolhidas.clear();
    ids.slice(Math.min(de, ate), Math.max(de, ate) + 1).forEach((i) => escolhidas.add(i));
  } else if (ctrl) {
    if (!escolhidas.delete(id)) escolhidas.add(id);
    ancoraDaEscolha = id;
  } else {
    const soEste = () => { escolhidas.clear(); escolhidas.add(id); ancoraDaEscolha = id; pintarSelecao(); };
    // Clique num de vários escolhidos: espera para ver se vêm dois, que abrem todos.
    if (escolhidas.size > 1 && escolhidas.has(id)) { recolhimento = setTimeout(soEste, 350); return; }
    soEste();
  }
  pintarSelecao();
}

/** Tira as escolhidas, perguntando quando é mais de uma: não há desfazer. */
async function tirarPecas(ids) {
  if (ids.length > 1 && !(await uiConfirm(`Tirar ${ids.length} arquivos do encaixe?`, { confirmText: "Tirar" }))) return;
  tirarPecasDaLista(ids);
}

/** Liga os cliques num lugar que mostra peças; `idEm` diz qual está embaixo do mouse. */
function escolherEm(lugar, idEm) {
  if (!lugar) return;
  escopo.ouvir(lugar, "click", (e) => {
    if (mesaArrastada || e.target.closest("input, [data-pedido], [data-tirar], .tabela-cabecalho")) return;
    const id = idEm(e.target);
    if (id != null) escolherPeca(id, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
    else if (escolhidas.size) { escolhidas.clear(); pintarSelecao(); }
  });
  escopo.ouvir(lugar, "dblclick", (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest("input, [data-pedido], [data-tirar]")) return;
    clearTimeout(recolhimento);
    const id = idEm(e.target);
    if (id != null) abrirPeca(id);
  });
}
escolherEm(encaixePecasBody, (alvo) => {
  const linha = alvo.closest("[data-peca]");
  return linha ? Number(linha.dataset.peca) : null;
});
escolherEm(encaixeFolhas, (alvo) => folhasNaMesa.find((f) => f.peca && f.el.contains(alvo))?.peca.id ?? null);

escopo.ouvir(encaixePecasBody, "click", (e) => {
  const qual = e.target.closest("[data-tirar]")?.dataset.tirar;
  if (!qual || carregamentoAtivo) return;
  void tirarPecas(qual === "todas" ? pecasEncaixe.map((p) => p.id) : [Number(qual)]);
});

/* Pelo teclado: setas andam (Shift estica), Ctrl+A pega todos, Enter abre, Delete tira, Esc solta. */
escopo.ouvir(encaixePecasBody, "keydown", (e) => {
  if (!e.target.dataset.peca) return;
  const id = Number(e.target.dataset.peca);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
    pecasEncaixe.forEach((p) => escolhidas.add(p.id));
    pintarSelecao();
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    const vizinha = pecasEncaixe[pecasEncaixe.findIndex((p) => p.id === id) + (e.key === "ArrowDown" ? 1 : -1)];
    if (vizinha) {
      if (escolhidas.size > 1 && !e.shiftKey) escolhidas.clear();
      escolherPeca(vizinha.id, { shift: e.shiftKey });
      encaixePecasBody.querySelector(`[data-peca="${vizinha.id}"]`)?.focus();
    }
  } else if (e.key === "Enter" || e.key === " ") abrirPeca(id);
  else if (e.key === "Delete") void tirarPecas(escolhidas.has(id) ? [...escolhidas] : [id]);
  else if (e.key === "Escape") { escolhidas.clear(); pintarSelecao(); }
  else return;
  e.preventDefault();
});

/** Os campos da peça moram em dois lugares: a quantidade na linha, o resto na janela. */
function ouvirNaPeca(evento, fazer) {
  escopo.ouvir(encaixePecasBody, evento, fazer);
  escopo.ouvir(modalPecaCorpo, evento, fazer);
}

/**
 * O que a coluna e a faixa de status mostram ANTES de existir encaixe.
 *
 * Contagem de arquivos, de cópias e a largura do tecido não dependem de
 * cálculo nenhum — e são justamente o que o operador confere antes de apertar.
 * Deixá-las em branco até o primeiro encaixe fazia a faixa parecer quebrada.
 */
function atualizarPainelDoTrabalho() {
  const arquivos = pecasEncaixe.length;
  const copias = pecasEncaixe.reduce((soma, p) => soma + (Number(p.qtd) || 0), 0);

  if (encaixeContagem) encaixeContagem.textContent = `${arquivos} · ${copias} cóp.`;


  // Com resultado na tela, quem manda na faixa é o resultado.
  if (ultimoResultado) return;

  const largura = Number(encaixeLarguraInput.value) || 0;
  encaixeStats.innerHTML = `
    <div class="stat"><span class="stat-valor">${arquivos}</span><span class="stat-label">Arquivos</span></div>
    <div class="stat"><span class="stat-valor">${copias}</span><span class="stat-label">Peças</span></div>
    <div class="stat"><span class="stat-valor">${largura} cm</span><span class="stat-label">Mídia</span></div>
    <div class="stat"><span class="stat-valor">0 m</span><span class="stat-label">Metragem</span></div>
    <div class="stat"><span class="stat-valor">0,0%</span><span class="stat-label">Aproveitamento</span></div>
  `;
}

/**
 * Mexer na largura ajusta a altura (e vice-versa) mantendo a proporção da
 * imagem: distorcer a arte para forçar o encaixe estragaria a estampa.
 */
ouvirNaPeca("input", (e) => {
  const campo = e.target.dataset.campo;
  if (!campo) return;
  const pecas = pecasDoCampo(e.target);
  const [peca] = pecas;
  if (!peca) return;

  const valor = Number(e.target.value);
  // A proporção é a da própria peça, exata — e não a dos pixels do bitmap, que
  // pode ter sido decodificado reduzido (ver `ladoDeTrabalho`) e perder um
  // pixel no arredondamento. O giro dado antes do encaixe já trocou largura e
  // altura, então ela vale para a peça como está.
  const proporcao = peca.altura / peca.largura;

  // O lado calculado fica exato, para a arte não deformar; o campo mostra duas
  // casas (ver `noCampo`).
  if (campo === "largura" && valor > 0) {
    peca.largura = valor;
    peca.altura = valor * proporcao;
    const inputAltura = modalPecaCorpo.querySelector(`input[data-campo="altura"][data-id="${peca.id}"]`);
    if (inputAltura) inputAltura.value = noCampo(peca.altura);
  } else if (campo === "altura" && valor > 0) {
    peca.altura = valor;
    peca.largura = valor / proporcao;
    const inputLargura = modalPecaCorpo.querySelector(`input[data-campo="largura"][data-id="${peca.id}"]`);
    if (inputLargura) inputLargura.value = noCampo(peca.largura);
  } else if (campo === "qtd") {
    if (!(valor >= 1)) return; // campo vazio no meio da digitação
    const naJanela = modalPecaCorpo.contains(e.target);
    pecas.forEach((p) => {
      p.qtd = Math.floor(valor);
      p.qtdDoArquivo = false;
      // A janela e a linha mostram a mesma conta.
      const outro = (naJanela ? encaixePecasBody : modalPecaCorpo).querySelector(`input[data-campo="qtd"][data-id="${p.id}"]`);
      if (outro) outro.value = p.qtd;
    });
    atualizarPainelDoTrabalho();
  }
  if (campo === "largura" || campo === "altura") {
    const naLinha = encaixePecasBody.querySelector(`[data-medida="${peca.id}"]`);
    if (naLinha) naLinha.textContent = medidaEscrita(peca);
    document.getElementById("modal-peca-medida").textContent = medidaEscrita(peca);
  }
  desenharFolhas(); // a medida e a conta também aparecem na mesa
});

/**
 * A arte desta peça veio de CMYK?
 *
 * Só essas ganham o botão da cor direta: a conta do Corel usa o canal do preto,
 * e arte que já nasceu em RGB não tem canal nenhum para usar. O diagnóstico de
 * cor já respondeu isso na entrada — seja porque a arte foi convertida
 * (`espaco` "cmyk"), seja porque ela é CMYK que o navegador abriu sozinho.
 */
function ehDeCmyk(peca) {
  if (peca.corDireta) return true;
  if (peca.espacoDeOrigem === "cmyk") return true;
  return !!(peca.cor && (peca.cor.risco === COR_CMYK
    || /cmyk/i.test(peca.cor.perfil || "")));
}

/**
 * Liga e desliga a cor direta da peça — a conversão que o CorelDRAW faz.
 *
 * A arte é REFEITA a partir do arquivo como ele chegou (`arquivoDeOrigem`),
 * porque é lá que os quatro canais ainda existem: reconverter a partir da arte
 * que já está na tela seria converter o que perdeu o CMYK no caminho.
 *
 * Tudo o que veio da arte é trocado junto — o bitmap, o endereço, a miniatura e
 * o arquivo que vai para o PDF —, e o que é da PEÇA fica: medida, quantidade,
 * giro, grupo. Quem mexe em cor não está mexendo em produção.
 */
async function alternarCorDireta(id) {
  const peca = pecasEncaixe.find((p) => p.id === id);
  if (!peca || !peca.arquivoDeOrigem) return;

  const ligando = !peca.corDireta;
  const botao = modalPecaCorpo.querySelector(`[data-cor-direta="${id}"]`);
  if (botao) { botao.disabled = true; botao.textContent = "Convertendo…"; }

  try {
    const preparada = await prepararArteParaONavegador(peca.arquivoDeOrigem, { direta: ligando });
    if (preparada.erro) {
      mostrarErroEncaixe(`"${peca.nome}": ${preparada.erro}`);
      return;
    }

    const cru = await lerImagemCrua(preparada.file);
    peca.img?.close?.();
    if (peca.src && peca.src.startsWith("blob:")) URL.revokeObjectURL(peca.src);
    peca.img = cru.img;
    peca.src = cru.endereco;
    peca.arquivoOriginal = preparada.file;
    peca.miniatura = await miniaturaDaArte(cru.img);
    peca.corDireta = ligando && preparada.direta;
    peca.cor = preparada.convertida ? corDaArteConvertida(preparada) : peca.cor;
    // A silhueta sai dos pixels, e os pixels mudaram: o contorno é refeito no
    // próximo encaixe.
    peca._cacheMascaras = null;
    peca.semFundo = null;
  } catch (erro) {
    mostrarErroEncaixe(`"${peca.nome}": ${erro.message}`);
  } finally {
    renderPecasEncaixe();
  }
}

/**
 * Gira as peças 90° no sentido do relógio, ANTES do encaixe.
 *
 * A arte não é redesenhada: só o `rotacaoBase` muda, e cada lugar que usa a
 * arte soma esse giro (ver "O GIRO DA PEÇA ANTES DO ENCAIXE", em
 * motores/encaixeMascara.js). A largura e a altura trocam, porque passam a ser
 * as do lado certo. O contorno é refeito no próximo encaixe — a chave do cache
 * das máscaras já leva o giro.
 */
function girarAntesDoEncaixe(pecas) {
  pecas.forEach((peca) => {
    peca.rotacaoBase = (rotacaoBaseDe(peca) + 90) % 360;
    [peca.largura, peca.altura] = [peca.altura, peca.largura];
    peca.ocupacao = null;
  });
  renderPecasEncaixe();
}

/**
 * O SENTIDO ÚNICO nas peças: todas apontando para o mesmo lado.
 *
 * O motor não ganhou um giro novo para isso. A peça em "fixa" não gira no
 * encaixe e sai no `rotacaoBase` dela, então o sentido é só esse giro antes do
 * encaixe, igual ao do botão "Girar a arte 90°" — que a máscara, o desenho e o
 * PDF já sabem somar.
 *
 * O que o sentido pôs fica anotado em `giroDoSentido`, separado do giro que a
 * pessoa deu à mão: trocar de A para a direita para A para cima tira só os
 * 90° do sentido, e a arte que chegou deitada (e foi endireitada) continua
 * endireitada. Peça que não está em "fixa", ou com o seletor geral fora do
 * sentido único, volta para o giro dela.
 */
function aplicarSentido() {
  const ligado = giroPadrao() === "fixa";
  let mudou = false;
  for (const peca of pecasEncaixe) {
    // O molde tem o sentido do fio dele, escolhido na janela do Risco (`fio`, em graus).
    const alvo = peca.fio !== undefined ? peca.fio : ligado && peca.giro === "fixa" ? sentidoUnico : 0;
    const antes = Number(peca.giroDoSentido) || 0;
    const delta = (alvo - antes + 360) % 360;
    peca.giroDoSentido = alvo;
    if (!delta) continue;
    peca.rotacaoBase = (rotacaoBaseDe(peca) + delta) % 360;
    if (delta % 180) [peca.largura, peca.altura] = [peca.altura, peca.largura];
    peca.ocupacao = null;
    mudou = true;
  }
  if (mudou) renderPecasEncaixe();
}

/** Renomeia o pedido em todas as peças dele. Não refaz o encaixe: o motor não lê o pedido. */
async function renomearPedidoNaTela(atual) {
  const escrito = await uiPergunta({
    titulo: `Renomear o pedido ${atual}`,
    texto: "Até 6 letras ou números. É a sigla que sai impressa em cada peça deste pedido.",
    valor: atual,
    exemplo: "JOAO",
    confirmar: "Renomear",
  });
  if (escrito == null) return;
  const r = renomearPedido(pecasEncaixe, atual, escrito);
  if (!r.ok) {
    mostrarErroEncaixe("O nome do pedido precisa de pelo menos uma letra ou número.", "aviso");
    return;
  }
  renderPecasEncaixe();
  if (ultimoResultado) redesenharRisco();
  if (r.juntou) mostrarErroEncaixe(`O pedido ${atual} entrou no ${r.pedido}, que já existia.`, "aviso");
}

ouvirNaPeca("change", (e) => {
  const campo = e.target.dataset.campo;
  if (!campo?.startsWith("molde-") && campo !== "grupo" && campo !== "contorno" && campo !== "sigla" && campo !== "qtd") return;
  const pecas = pecasDoCampo(e.target);
  const [peca] = pecas;
  if (!peca) return;
  // Saiu do campo com ele vazio ou zerado: volta o que valia.
  if (campo === "qtd") {
    if (pecas.every((p) => p.qtd === peca.qtd)) e.target.value = peca.qtd;
    return;
  }
  if (campo.startsWith("molde-")) {
    const valor = e.target.value.trim();
    if (campo === "molde-nome" && !valor) { e.target.value = peca.molde.nome; return; }
    pecas.forEach((p) => {
      p.molde = { ...p.molde, ...(campo === "molde-nome" ? { nome: valor } : { tamanho: valor.toUpperCase() || "único" }) };
      p.nome = nomeDoMolde(p.molde);
    });
    renderPecasEncaixe();
    return;
  }
  if (campo === "grupo") {
    const grupo = e.target.value === "+" ? proximoNomeDeGrupo() : e.target.value || null;
    pecas.forEach((p) => { p.grupo = grupo; });
    grupoMudou("O grupo mudou. Faça o encaixe de novo para as peças saírem juntas no rolo.");
  }
  if (campo === "sigla") {
    const escrita = normalizarSigla(e.target.value);
    // Igual à automática, ou vazia: volta a valer a automática.
    peca.sigla = escrita && escrita !== siglaDaPeca(peca.nome) ? escrita : undefined;
    e.target.value = normalizarSigla(peca.sigla) || siglaDaPeca(peca.nome);
    if (ultimoResultado) redesenharRisco();
  }
  if (campo === "contorno") pecas.forEach((p) => {
    p.contorno = e.target.value;
    p.ocupacao = null; // a silhueta muda: o percentual só volta no próximo encaixe
    p.mascaras = null;
    // "Tirar o fundo" é para arte sobre preto ou sobre cor: o automático não
    // mexe nesses de propósito, então aqui a remoção é refeita à força.
    if (p.contorno === "tirar-fundo") {
      // Usa a mesma fila do preparo automático: os dois alteram a mesma arte,
      // e a busca precisa esperar também a remoção pedida manualmente.
      fundoComecou([p]);
      preparoDeFundo = preparoDeFundo.then(() => tirarFundoAForca(p)).catch((erro) => {
        mostrarErroEncaixe(`Não consegui tirar o fundo: ${erro.message}`);
      }).finally(() => fundoTerminou(p));
    }
  });
});

/**
 * O preparo que ainda está correndo em segundo plano.
 *
 * Os lotes são encadeados: mandar mais arquivos enquanto o fundo do lote
 * anterior ainda sai não atropela nada, e quem for encaixar espera esta
 * promessa — uma só, valendo por todos os lotes.
 */
let preparoDeFundo = Promise.resolve();

/**
 * O endereço da arte sem fundo chega depois da prévia: é o PNG do PDF, que o
 * worker termina de montar sem a tela esperar. Até lá vale o que já estava.
 */
function enderecoQuandoPronto(alvo, semFundo) {
  semFundo.png.then((arte) => { if (arte) alvo.src = URL.createObjectURL(arte); }, () => {});
}

/**
 * Tira o fundo das artes DEPOIS que elas já estão na tabela.
 *
 * A remoção é metade da espera do preparo, e a linha da tabela não precisa
 * dela: nome, medida e miniatura saem da arte crua. Tirando-a do caminho, as
 * peças aparecem em torno da metade do tempo, e a pessoa já pode conferir
 * medida e quantidade enquanto o resto termina.
 *
 * Quem precisa do fundo removido é a silhueta do encaixe — e o encaixe espera
 * por esta promessa antes de começar (ver o botão "Optmizar"). Sem essa
 * espera, um clique apressado encaixaria a peça pelo retângulo do fundo, e o
 * erro seria silencioso: sairia um encaixe pior, sem nenhum aviso.
 */
async function tirarFundoDepois(pecasPorIndice, crus) {
  // UMA remoção só, a do PDF, em resolução cheia (ver "O FUNDO É TIRADO UMA
  // VEZ SÓ", em motores/exportarEncaixe.js). A tela abre o resultado reduzido,
  // com o mesmo teto da arte original. Cada arte troca assim que a dela sai;
  // quantas correm juntas quem decide é a fila dos workers.
  await Promise.all([...pecasPorIndice].map(async ([indice, peca]) => {
    try {
      const [semFundo] = await tirarFundoDosArquivos([crus[indice].file], false, null, [crus[indice].teto]);
      // O preparo transfere uma cópia ao worker; a arte original continua
      // válida quando não há fundo para tirar ou o processamento falha.
      if (semFundo) {
        if (peca.img !== peca.imgOriginal) peca.img.close?.();
        peca.img = semFundo.img;
        enderecoQuandoPronto(peca, semFundo);
        peca.fundoNaExportacao = "auto";
        delete peca.reforco;
        peca.miniatura = await miniaturaDaArte(peca.img);
        peca._cacheMascaras = null; // a silhueta muda: será refeita no encaixe
      }
    } catch (err) {
      // A arte crua continua valendo, então o encaixe sai — só com a silhueta
      // menos justa. Um aviso na tela aqui atrapalharia mais do que ajuda.
      console.error("remoção de fundo adiada:", err);
    } finally {
      fundoTerminou(peca);
    }
  }));
}

/*
 * O ANDAMENTO DA REMOÇÃO DO FUNDO: "Removendo fundo 3 de 12" embaixo da mesa,
 * e o brilho em cada arte que ainda espera a vez.
 */
const fundoStatus = document.getElementById("fundo-status");
const fundo = { feitas: 0, total: 0 };

function fundoComecou(pecas) {
  pecas.forEach((p) => { p.tirandoFundo = true; });
  fundo.total += pecas.length;
  mostrarFundo();
}

function fundoTerminou(peca) {
  peca.tirandoFundo = false;
  fundo.feitas++;
  // Só a linha dela: refazer a lista tomaria o campo de quem está digitando.
  const linha = encaixePecasBody.querySelector(`[data-peca="${peca.id}"]`);
  linha?.classList.remove("tirando-fundo");
  const thumb = linha?.querySelector(".peca-thumb img");
  if (thumb) thumb.src = peca.miniatura || peca.src;
  if (pecasAbertas.includes(peca.id) && pecasAbertas[0] === peca.id) document.getElementById("modal-peca-arte").src = peca.miniatura || peca.src;
  if (pecasEncaixe.includes(peca)) desenharFolhas();
  mostrarFundo();
}

function mostrarFundo() {
  const correndo = fundo.feitas < fundo.total;
  if (fundoStatus) {
    fundoStatus.classList.toggle("hidden", !correndo);
    fundoStatus.querySelector("b").textContent = `${fundo.feitas} de ${fundo.total}`;
    fundoStatus.style.setProperty("--feito", `${(fundo.feitas / Math.max(1, fundo.total)) * 100}%`);
  }
  if (!correndo) { fundo.feitas = 0; fundo.total = 0; }
}

/**
 * Refaz a remoção de fundo mandando tirar mesmo que ele seja escuro. Troca a
 * imagem da peça pela recortada, então daí para frente tudo — silhueta,
 * desenho e PDF — enxerga a arte já sem o fundo.
 */
async function tirarFundoAForca(peca) {
  peca.srcOriginal ||= peca.src;
  if (peca.imgOriginal === undefined) peca.imgOriginal = peca.img;
  // Vai pelo worker também: é a mesma leitura de milhões de pixels, e aqui a
  // pessoa está esperando com a tabela na frente.
  // Arte de imagem: a mesma remoção da entrada, na arte inteira, que já fica
  // pronta para o PDF. Arte de PDF: o desenho dela, como antes.
  const original = peca.pdfOriginal ? null
    : peca.arquivoOriginal || await fetch(peca.srcOriginal).then((r) => r.blob());
  const teto = ladoDeTrabalho(Math.max(peca.largura, peca.altura));
  const [semFundo] = original
    ? await tirarFundoDosArquivos([original], true, null, [teto])
    : await tirarFundoEmParalelo([peca.imgOriginal], true);
  if (!semFundo) {
    mostrarErroEncaixe(`"${peca.nome}": não achei uma cor de fundo em volta para tirar. `
      + `A arte deve estar sangrando até a borda.`);
    return;
  }
  const img = original ? semFundo.img : await criarBitmapOuImagem(semFundo.blob, semFundo.src);
  if (peca.img !== peca.imgOriginal) peca.img.close?.();
  peca.img = img;
  if (original) enderecoQuandoPronto(peca, semFundo);
  else peca.src = semFundo.src;
  peca.fundoNaExportacao = "forcar";
  delete peca.reforco;
  peca.miniatura = await miniaturaDaArte(peca.img);
  peca._cacheMascaras = null;
  renderPecasEncaixe();
}

/** Os botões da janela da peça, e a etiqueta do pedido na linha. */
ouvirNaPeca("click", (e) => {
  const giro = e.target.closest("[data-giro-peca]");
  if (giro) {
    giroDasPecas(pecasDoCampo(giro), giro.dataset.giroPeca);
    return;
  }
  const girar = e.target.closest("[data-girar-peca]");
  if (girar) {
    girarAntesDoEncaixe(pecasDoCampo(girar));
    return;
  }
  const corDireta = e.target.closest("[data-cor-direta]");
  if (corDireta) {
    void alternarCorDireta(Number(corDireta.dataset.corDireta));
    return;
  }
  const tirar = e.target.closest("[data-del-peca]");
  if (tirar) {
    void tirarPecas([...pecasAbertas]);
    return;
  }
  const chipDoPedido = e.target.closest("[data-pedido]");
  if (chipDoPedido) void renomearPedidoNaTela(chipDoPedido.dataset.pedido);
});

/**
 * Tira peças da lista.
 *
 * TIRAR UMA PEÇA DERRUBA O RISCO QUE ESTAVA NA TELA.
   *
   * Uma posição do risco não guarda a arte: guarda o `indice`, que é a LINHA
   * desta tabela. Tirando uma linha do meio, todas as de baixo sobem um lugar —
   * e cada posição passa a apontar para a peça da linha seguinte. O risco
   * continua desenhado, com a mesma metragem de antes, e cada peça vestindo a
   * arte da vizinha.
   *
   * Foi assim que uma peça verde saiu rosa: a arte rosa era a linha de baixo. E
   * como o PDF é montado das mesmas posições, o erro não fica na tela — vai
   * impresso no tecido.
   *
   * Renumerar as linhas e emendar o risco daria, mas a metragem não: cada motor
   * fecha a conta do consumo de um jeito (ver `encaixe-motor.js`), e um consumo
   * remendado seria um número quase certo estampado na barra como se fosse
   * exato. Esta loja decide corte por essa metragem. Então o risco cai, do mesmo
   * jeito que cai com uma peça tirada, e a procura é refeita com a lista nova —
   * que é o que a pessoa quer mesmo, já que a produção mudou.
   */
function tirarPecasDaLista(ids) {
  if (!ids.length) return;

  const tinhaRisco = !!ultimoResultado;
  const lugar = pecasEncaixe.findIndex((p) => ids.includes(p.id));
  pecasEncaixe = pecasEncaixe.filter((p) => !ids.includes(p.id));
  // A que ocupou o lugar da tirada fica escolhida: Delete de novo tira a seguinte.
  const seguinte = pecasEncaixe[Math.min(Math.max(lugar, 0), pecasEncaixe.length - 1)]?.id ?? null;
  escolhidas.clear();
  if (seguinte != null) escolhidas.add(seguinte);
  ancoraDaEscolha = seguinte;
  if (tinhaRisco) {
    guardarResultado(null);
    encaixeResultado.classList.add("hidden");
    redesenharMesaVazia();
    encaixeAndamento.textContent = pecasEncaixe.length
      ? `${ids.length > 1 ? "As peças saíram" : "A peça saiu"} da lista, então o risco anterior não vale mais. Faça o encaixe de novo.`
      : "";
    encaixeAndamento.classList.toggle("hidden", !pecasEncaixe.length);
  }
  renderPecasEncaixe();
  if (seguinte != null) focarPeca(seguinte);
}

escopo.ouvir(encaixeGiroTodasSelect, "change", () => {
  // Aplica no lote inteiro, inclusive no que já estava em "livre": quem mexe
  // aqui está dizendo como a produção toda vai girar, e uma peça sobrando com
  // o valor antigo seria justamente a surpresa que este controle evita.
  //
  // A exceção é a peça com giro próprio (ver "O GIRO PRÓPRIO DA PEÇA"): ela
  // foi escolhida uma a uma, de propósito, e tem selo na lista.
  const giro = giroPadrao();
  pecasEncaixe.forEach((p) => { if (!p.giroProprio) p.giro = p.molde ? giroDoMolde(giro) : giro; });
  renderPecasEncaixe();
  aplicarSentido();
});

// ==================== O MELHOR ENCAIXE JÁ CONSEGUIDO ====================

/**
 * A busca é sorteada: ela acha um encaixe muito bom numa rodada e pode não
 * chegar lá de novo na seguinte. Guardar só a metragem do recorde não bastava
 * — o encaixe bom era desenhado uma vez e sumia, porque a rodada pior tomava o
 * lugar dele na tela.
 *
 * Agora o encaixe inteiro fica guardado, peça por peça, e volta com um clique.
 * A chave é o **trabalho exato**: as mesmas peças, nas mesmas quantidades, na
 * mesma largura, com a mesma folga. Mudou qualquer coisa disso, o encaixe
 * guardado não serve mais e não é oferecido.
 */

/** O encaixe guardado foi o da caixa (`retangulo/...`) que venceu a disputa? */
function guardadoPelaCaixa(guardado) {
  return typeof guardado.receita === "string" && guardado.receita.startsWith("retangulo");
}

/** Espalha os caracteres num número (FNV-1a), só para a chave ficar curta. */
/**
 * Remonta na tela um encaixe que estava guardado.
 *
 * O que veio do banco é só posição; a peça, a máscara e o passo da grade são
 * refeitos aqui a partir do que está na tabela agora — por isso a chave exige
 * que as peças sejam as mesmas.
 */
/**
 * O encaixe guardado no formato da partida do sparrow (o mesmo de
 * `partidaParaWorker`): o endereço de cada peça na tabela de HOJE, posição,
 * medida e giro. `null` quando não há guardado, ou ele não se remonta.
 */
function partidaDoGuardado(guardado, passo) {
  if (!guardado) return null;
  const paraHoje = traduzirIndicesDoGuardado(guardado.pecas, pecasEncaixe);
  if (!paraHoje) return null;
  const posicoes = [];
  for (const p of guardado.posicoes) {
    const indice = paraHoje[p.indice];
    const peca = indice == null ? null : pecasEncaixe[indice];
    if (!peca) return null;
    const deitada = p.rot === 90 || p.rot === 270;
    posicoes.push({
      item: { indice, copia: p.copia },
      x: p.x, y: p.y,
      largura: deitada ? peca.altura : peca.largura,
      altura: deitada ? peca.largura : peca.altura,
      rot: p.rot || 0, girado: deitada, passo, bancada: p.bancada || 0,
    });
  }
  return { consumo: guardado.consumo, posicoes };
}

/**
 * A posição guardada de volta na célula exata da grade.
 *
 * O banco guarda x e y com três casas (`posicoesParaGuardar`), e a peça do
 * motor mora em `coluna × passo − offX`. Duas peças que se encostam na grade
 * podiam voltar 0,0005 cm uma dentro da outra, e a trava de sobreposição, que
 * compara em centímetro contínuo, recusava o melhor encaixe já conseguido —
 * calada, e a tela ficava com o da procura de agora. Peça sem máscara (pela
 * caixa) fica como veio.
 */
function naGrade(valor, off, passo) {
  if (!(passo > 0) || !Number.isFinite(off)) return valor;
  return Math.round((valor + off) / passo) * passo - off;
}

async function usarEncaixeGuardado(guardado) {
  const larguraTecido = Number(encaixeLarguraInput.value);
  const espaco = folgaPedida();
  const { passo, raio, folgaReal } = grade(larguraTecido, espaco);

  // O "índice" de uma posição é a linha da tabela de peças, não um campo da
  // peça: é assim que a busca numera os itens. E linha é posição na lista, que
  // a chave do trabalho não guarda — então antes de acreditar num índice é
  // preciso saber de que peça ele falava. Ver `traduzirIndicesDoGuardado`.
  const paraHoje = traduzirIndicesDoGuardado(guardado.pecas, pecasEncaixe);
  if (!paraHoje || !posicoesGuardadasValidas(guardado.posicoes, pecasEncaixe, paraHoje)) return null;

  for (const peca of pecasEncaixe) {
    mascarasDaPeca(peca, passo, raio);
  }

  /*
   * A identidade das peças já foi conferida acima, em
   * `traduzirIndicesDoGuardado`: ela casa a ordem de ontem com a de hoje pela
   * impressão digital COMPLETA da peça — a mesma que a chave do trabalho usa —
   * e recusa o que não souber remontar.
   *
   * Aqui havia uma segunda conferência, escrita ao mesmo tempo e mais fraca:
   * ela comparava só nome e quantidade, linha por linha, e EXIGIA a mesma
   * ordem. Junto com a tradução, exigir a mesma ordem é pior que não conferir:
   * recusaria justamente o caso que a tradução resolve certo — a peça tirada e
   * posta de volta, que vai para o fim da lista.
   *
   * A trava da sobreposição (`guardarResultado`) continua depois disto, e não
   * em vez disto: ela confere o encaixe PRONTO, e pega qualquer estrago, venha
   * da ordem das peças ou de outro lugar que ninguém previu.
   */
  const posicoes = [];
  for (const p of guardado.posicoes) {
    const indice = paraHoje[p.indice];
    const peca = indice == null ? null : pecasEncaixe[indice];
    if (!peca) return null; // a tabela mudou: o guardado não serve mais
    const deitada = p.rot === 90 || p.rot === 270;
    const mascaras = peca._cacheMascaras;
    const mascara = p.comMascara && mascaras ? mascaras.rotacoes[p.rot] : null;
    posicoes.push({
      item: { ...peca, indice, copia: p.copia, mascaras },
      // De volta à célula exata da grade (ver `naGrade`).
      x: naGrade(p.x, mascara && mascara.offX, passo),
      y: naGrade(p.y, mascara && mascara.offY, passo),
      largura: deitada ? peca.altura : peca.largura,
      altura: deitada ? peca.largura : peca.altura,
      rot: p.rot,
      girado: deitada,
      mascara,
      passo,
      bancada: p.bancada || 0,
    });
  }

  guardarResultado({
    posicoes,
    naoEncaixadas: [],
    consumo: guardado.consumo,
    larguraTecido,
    // A mesa vem do campo da tela, como a largura e a folga: o encaixe guardado
    // só é oferecido quando a chave do trabalho bate, e a chave inclui o
    // comprimento da bancada (ver `chaveDoTrabalho`). Sem isto, um encaixe
    // retomado do banco calculava a metragem como se não houvesse mesa.
    comprimentoBancada: Math.max(0, Number(encaixeComprimentoInput.value) || 0),
    totalItens: posicoes.length,
    folgaPedida: espaco,
    folgaReal,
    areaReal: posicoes.reduce((soma, pos) =>
      soma + (pecasEncaixe[pos.item.indice]._cacheMascaras.areaReal || 0), 0),
    areaCaixas: posicoes.reduce((soma, pos) => soma + pos.largura * pos.altura, 0),
    receita: guardado.receita,
    venceuContorno: posicoes.some((p) => p.mascara),
    modoDeEncaixe: MODO_DE_ENCAIXE,
    doGuardado: true,
    tentativas: 0,
    decorridoMs: 0,
    ganhos: [],
    placar: [],
  });

  renderResultado();
  /*
   * O elogio só sai se o encaixe passou pelo guarda.
   *
   * `guardarResultado` já pôs o erro na tela quando há peça em cima de peça, e
   * escrever "este é o melhor encaixe já conseguido" embaixo dele seria a tela
   * dizendo duas coisas contrárias sobre o mesmo desenho — e a frase animadora
   * é a que a pessoa acredita.
   */
  if (!producaoTravada()) {
    encaixeAndamento.textContent =
      `Este é o melhor encaixe já conseguido com estas peças: ${metrosNaTela(guardado.consumo, posicoes)}, `
      + `de ${new Date(guardado.atualizado_em || guardado.criado_em).toLocaleDateString("pt-BR")}.`;
    encaixeAndamento.classList.remove("hidden");
  } else {
    encaixeAndamento.classList.add("hidden");
  }
  esconderOfertaDoGuardado();
  return ultimoResultado;
}

/*
 * A OFERTA SÓ FICA NA TELA ENQUANTO SERVE.
 *
 * Ela nasce valendo (ver o fim de `optmizar`), mas a pessoa pode mexer na
 * lista depois: tirar uma peça, mudar uma quantidade. Aí o encaixe guardado
 * não remonta mais, e um botão que vai falhar ao ser apertado é pior que a
 * ausência dele. `renderPecasEncaixe` roda em toda mudança da lista e
 * pergunta aqui — é a mesma conta que `usarEncaixeGuardado` faz. A oferta da
 * vez mora em `ofertaDoGuardado`, lá em cima com o resto do estado.
 */
function ofertaAindaServe(guardado) {
  const paraHoje = traduzirIndicesDoGuardado(guardado.pecas, pecasEncaixe);
  return !!paraHoje && posicoesGuardadasValidas(guardado.posicoes, pecasEncaixe, paraHoje);
}

function mostrarOfertaDoGuardado(guardado, consumoAgora) {
  ofertaDoGuardado = guardado;
  encaixeGuardadoAviso.innerHTML = "";
  const texto = document.createElement("span");
  texto.textContent =
    `O melhor encaixe já conseguido com estas mesmas peças gastou `
    + `${metrosNaTela(guardado.consumo)} — este saiu ${metrosNaTela(consumoAgora)}.`;
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "btn secondary btn-sm";
  botao.textContent = "Usar o melhor de antes";
  escopo.ouvir(botao, "click", async () => {
    botao.disabled = true;
    // Não deu: a lista mudou de um jeito que a conferência da oferta não
    // pegou. A oferta só some — não há o que a pessoa fazer com um erro aqui.
    const deu = await usarEncaixeGuardado(guardado);
    if (!deu) esconderOfertaDoGuardado();
  });
  encaixeGuardadoAviso.append(texto, botao);
  encaixeGuardadoAviso.classList.remove("hidden");
}

function esconderOfertaDoGuardado() {
  ofertaDoGuardado = null;
  encaixeGuardadoAviso.classList.add("hidden");
  encaixeGuardadoAviso.innerHTML = "";
}

// ==================== MEMÓRIA ====================

/** O que o sistema já aprendeu com encaixes parecidos. */
// ==================== EXECUÇÃO ====================

let pararBusca = false;
// A partir daqui o trabalho é "lote grande". Isso já decidiu qual encaixador
// usar; hoje decide só o ritmo da busca — uma tentativa por rodada, para o
// botão de parar continuar respondendo, e menos receitas na passada base
// quando a pessoa pediu contorno na mão. Ver o comentário em `fazerEncaixe`.
const LIMITE_LOTE_GRANDE = 120;
let inicioDoCarregamento = 0;
let relogioDoCarregamento = null;
let esconderCarregamentoTimer = null;
// (`carregamentoAtivo` mora lá no topo, junto dos botões: a lixeira o lê.)
let resultadoGeradoNesteCarregamento = false;
let tipoDoCarregamento = "encaixe";

function definirPrioridadeDoProcessamento(ativa, calculando = false) {
  raiz.dataset.processando = String(ativa);
  raiz.dataset.calculando = String(ativa && calculando);
  window.dispatchEvent(new CustomEvent("encaixe-prioridade-mudou", {
    detail: { ativa, fase: calculando ? "calculo" : "arquivos" },
  }));
}

function atualizarTempoDoCarregamento() {
  if (!inicioDoCarregamento) return;
  const segundos = (Date.now() - inicioDoCarregamento) / 1000;
  encaixeLoadingTempo.textContent = `${segundos.toLocaleString("pt-BR", {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  })} s`;
}

/*
 * ===========================================================================
 * AS TENTATIVAS NA MESA — o encaixe aparecendo enquanto é procurado
 * ===========================================================================
 *
 * Enquanto o motor procura, a própria mesa mostra o que ele está testando.
 * Cada worker manda o encaixe da vez (o "fantasma", dez vezes por segundo) e
 * cada recorde (ver "O DESENHO AO VIVO", em `encaixeWorker.js`), e a mesa
 * mostra cada um INTEIRO, trocando pelo seguinte em `TROCA_MS`: ela pisca com
 * as tentativas de verdade, no lugar que o motor deu a cada peça.
 *
 * A ANIMAÇÃO NUNCA PARA. Há trechos em que o motor não manda quadro nenhum —
 * o "Encolhendo o rolo" roda noutros workers, que não desenham —, e uma mesa
 * congelada parece programa travado. Por isso os últimos quadros ficam
 * guardados (`QUADROS_GUARDADOS`) e, sem quadro novo, a mesa volta a montar
 * os que já tem. São todos tentativas de verdade, com as peças do trabalho.
 *
 * É RASCUNHO DE PROPÓSITO (`desenharRascunho`): a arte é uma miniatura de
 * poucos pixels, sem nome, régua ou contorno, e só os primeiros
 * `RASCUNHO_ATE_CM` do rolo. Quando a busca termina, o `renderResultado`
 * desenha o encaixe final com a qualidade de sempre — é ele que vai para o PDF.
 *
 * O aviso de carregamento vira um cartão no canto inferior direito assim que o
 * primeiro quadro chega (`.mostrando-previa`, em producao.css), e o resto da
 * tela continua sem aceitar clique. Antes disso não há nada na mesa para ver,
 * e o véu com o poço de tetris segura a espera.
 */

/** Quanto do rolo o rascunho mostra: os primeiros 5 m. */
const RASCUNHO_ATE_CM = 500;
/** Quantas tentativas ficam guardadas para a mesa remontar quando o motor cala. */
const QUADROS_GUARDADOS = 12;
/*
 * O RITMO DA MESA (2026-10-25): cada tentativa aparece INTEIRA, de uma vez, e a
 * seguinte entra logo — a mesa pisca com o que o motor está testando de
 * verdade. Montar peça por peça em 450 ms parecia animação ilustrativa.
 *
 * Sem tentativa nova (a fase do sparrow só manda recorde), o quadro da vez
 * fica parado mais tempo antes de a mesa voltar aos guardados: piscar os
 * mesmos doze em roda, rápido, denunciaria o laço.
 */
const MONTAGEM_MS = 0;
/** Quanto uma tentativa fica na mesa quando já há outra esperando. */
const TROCA_MS = 90;
/** Quanto ela fica quando o motor está calado, antes de voltar aos guardados. */
const SEGURA_MS = 700;

let lacoDaPrevia = 0;
let previaAberta = false;
/** O risco estava na tela antes da busca — para devolver se ela não der em nada. */
let riscoVisivelAntes = false;
/** As últimas tentativas recebidas, a que ainda não foi montada e o melhor consumo. */
let quadrosGuardados = [];
let quadroNaoMontado = null;
let consumoDoMelhor = null;
let ultimoQuadroDaThreadEm = 0;
/** O arranjo que a mesa está montando agora. */
let montagem = null;
let proximoGuardado = 0;

/**
 * O RASCUNHO DA ESPERA: as peças da lista em fileiras, pela caixa de cada uma,
 * da maior para a menor, no formato de quadro que a prévia já desenha (sete
 * números por peça). É só para a mesa não ficar vazia enquanto o fundo sai —
 * não economiza tecido nenhum e não vai para lugar nenhum.
 */
function rascunhoEmFileiras() {
  const larguraTecido = Number(encaixeLarguraInput.value) || 0;
  if (!(larguraTecido > 0)) return null;
  const folga = Number(encaixeEspacoInput.value) || 0;
  const caixas = [];
  pecasEncaixe.forEach((peca, indice) => {
    if (!(peca.largura > 0) || !(peca.altura > 0)) return;
    for (let i = 0; i < (Number(peca.qtd) || 0); i++) caixas.push({ w: peca.largura, h: peca.altura, indice });
  });
  caixas.sort((a, b) => b.h - a.h);
  const pecas = new Float32Array(caixas.length * 7);
  let x = 0;
  let y = 0;
  let alturaDaFileira = 0;
  caixas.forEach((c, i) => {
    if (x > 0 && x + c.w > larguraTecido) { x = 0; y += alturaDaFileira + folga; alturaDaFileira = 0; }
    pecas.set([x, y, Math.min(c.w, larguraTecido), c.h, 0, 0, c.indice], i * 7);
    x += c.w + folga;
    alturaDaFileira = Math.max(alturaDaFileira, c.h);
  });
  const consumo = y + alturaDaFileira;
  return consumo > 0 ? { especie: "fantasma", consumo, larguraTecido, inteiro: true, pecas } : null;
}

/**
 * Recebe um quadro do motor, nos dois formatos em que ele chega:
 *
 *   dos workers, `(msg)`: o quadro já pronto e estrangulado lá
 *   (`encaixeParalelo.js`), com sete números por peça;
 *   da busca numa thread só, `(especie, resultado)`: o motor chama em TODA
 *   tentativa, então o estrangulamento é aqui — e o quadro é montado igual.
 */
function receberTentativa(especieOuQuadro, resultado, larguraTecido) {
  if (!previaAberta) return;
  let quadro = especieOuQuadro;
  if (typeof especieOuQuadro === "string") {
    const agora = Date.now();
    if (especieOuQuadro === "fantasma" && agora - ultimoQuadroDaThreadEm < 100) return;
    ultimoQuadroDaThreadEm = agora;
    const posicoes = resultado.posicoes || [];
    const pecas = new Float32Array(posicoes.length * 7);
    posicoes.forEach((pos, i) => {
      pecas.set([pos.x, pos.y, pos.largura, pos.altura, pos.rot || 0, pos.girado ? 1 : 0,
        pos.item ? pos.item.indice : -1], i * 7);
    });
    quadro = {
      especie: especieOuQuadro,
      consumo: resultado.consumo,
      larguraTecido,
      inteiro: !resultado.naoEncaixadas || resultado.naoEncaixadas.length === 0,
      pecas,
    };
  }
  if (!quadro || !quadro.pecas || !(quadro.larguraTecido > 0) || !(quadro.consumo > 0)) return;
  if (quadro.especie === "recorde" && quadro.inteiro
      && (consumoDoMelhor == null || quadro.consumo < consumoDoMelhor)) {
    consumoDoMelhor = quadro.consumo;
  }
  quadrosGuardados.push(quadro);
  if (quadrosGuardados.length > QUADROS_GUARDADOS) quadrosGuardados.shift();
  quadroNaoMontado = quadro;
}

/**
 * Começa a montar um arranjo: o mais novo que ainda não foi montado, ou, com o
 * motor calado, o próximo dos guardados, em roda.
 */
function comecarMontagem(agora) {
  let quadro = quadroNaoMontado;
  quadroNaoMontado = null;
  if (!quadro) {
    if (!quadrosGuardados.length) return null;
    proximoGuardado = (proximoGuardado + 1) % quadrosGuardados.length;
    quadro = quadrosGuardados[proximoGuardado];
  }
  // Só o que aparece na mesa no zoom de 100%, e nunca além dos primeiros 5 m.
  const vista = Math.min(RASCUNHO_ATE_CM, quadro.consumo,
    alcanceDoRascunho(encaixeCanvas, quadro.larguraTecido) || Infinity);
  // As peças entram na ordem do rolo: da que começa mais perto do início.
  const total = Math.floor(quadro.pecas.length / 7);
  const ordem = [];
  for (let i = 0; i < total; i++) if (quadro.pecas[i * 7 + 1] < vista) ordem.push(i);
  ordem.sort((a, b) => quadro.pecas[a * 7 + 1] - quadro.pecas[b * 7 + 1]);
  const chegada = new Float32Array(total).fill(Infinity);
  const passo = ordem.length > 1 ? MONTAGEM_MS / (ordem.length - 1) : 0;
  ordem.forEach((indice, k) => { chegada[indice] = k * passo; });
  return { quadro, vista, chegada, inicio: agora };
}

/*
  UM TIMER, E NÃO `requestAnimationFrame`. O Windows segura o rAF de janela que
  ele acha encoberta — medido: 2 a 3 quadros por segundo —, e a montagem, que
  troca de peça a cada poucos milissegundos, virava um slide.

  E O RITMO SE AJUSTA À MÁQUINA. Num PC fraco, com vídeo integrado, um quadro
  da mesa pode custar 10 ou 20 ms — e é a mesma linha que atende o "Parar" e
  recebe o andamento dos workers. O custo de cada quadro é medido e o próximo
  espera quatro vezes a média dele: a animação nunca come mais que um quarto
  da linha principal. Numa máquina boa continua em 30 quadros por segundo.
*/
const INTERVALO_DA_PREVIA_MS = 33;
const INTERVALO_MAXIMO_DA_PREVIA_MS = 250;
let custoMedioDaPrevia = 0;

function agendarPrevia() {
  const intervalo = Math.min(INTERVALO_MAXIMO_DA_PREVIA_MS,
    Math.max(INTERVALO_DA_PREVIA_MS, custoMedioDaPrevia * 4));
  lacoDaPrevia = setTimeout(passoDaPrevia, intervalo);
}

function passoDaPrevia() {
  const antes = performance.now();
  pintarPrevia();
  custoMedioDaPrevia = custoMedioDaPrevia * 0.8 + (performance.now() - antes) * 0.2;
  // `fecharPrevia` zera o laço: aí não há próximo quadro.
  if (lacoDaPrevia) agendarPrevia();
}

function pintarPrevia() {
  const agora = performance.now();
  // A busca devolveu: daqui em diante a mesa é do resultado de verdade.
  if (resultadoGeradoNesteCarregamento) return;

  const naMesa = montagem ? agora - montagem.inicio : Infinity;
  if (!montagem || naMesa > (quadroNaoMontado ? TROCA_MS : SEGURA_MS)) {
    montagem = comecarMontagem(agora);
    if (!montagem) return;
  }
  if (!encaixeCarregamento.classList.contains("mostrando-previa")) {
    encaixeCarregamento.classList.add("mostrando-previa");
    encaixeResultado.classList.remove("hidden");
    // O rascunho é sempre no zoom de 100%, no começo do rolo.
    voltarAVista();
  }

  const { quadro, vista, chegada, inicio } = montagem;
  const decorrido = agora - inicio;
  desenharRascunho(encaixeCanvas, {
    larguraTecido: quadro.larguraTecido, ateCm: vista,
    pecas: quadro.pecas, artes: pecasEncaixe,
    // Fora (`null`) até a vez dela; dali em diante, no lugar.
    momento: (i) => (decorrido >= chegada[i] ? 0 : null),
  });
}

function abrirPrevia() {
  previaAberta = true;
  prepararMiniaturas(pecasEncaixe.map((peca) => peca.img));
  riscoVisivelAntes = !encaixeResultado.classList.contains("hidden");
  quadrosGuardados = [];
  quadroNaoMontado = null;
  consumoDoMelhor = null;
  montagem = null;
  proximoGuardado = 0;
  ultimoQuadroDaThreadEm = 0;
  custoMedioDaPrevia = 0;
  if (!lacoDaPrevia) agendarPrevia();
}

/** Desliga a prévia. Sem isto, o timer continua rodando depois da busca. */
function fecharPrevia() {
  if (lacoDaPrevia) clearTimeout(lacoDaPrevia);
  lacoDaPrevia = 0;
  const desenhou = encaixeCarregamento && encaixeCarregamento.classList.contains("mostrando-previa");
  if (encaixeCarregamento) encaixeCarregamento.classList.remove("mostrando-previa");
  quadrosGuardados = [];
  quadroNaoMontado = null;
  montagem = null;
  if (!previaAberta) return;
  previaAberta = false;
  // A busca não deu resultado (erro, peça que não cabe): o rascunho não pode
  // ficar na mesa fingindo ser encaixe. Volta o que estava antes.
  if (desenhou && !resultadoGeradoNesteCarregamento) {
    if (riscoVisivelAntes && ultimoResultado) {
      redesenharEncaixe();
    } else {
      encaixeResultado.classList.add("hidden");
      redesenharMesaVazia();
    }
  }
}


/*
 * O rodapé mostra só o tempo e a porcentagem (pedido do dono, 2026-12-28). A
 * etapa e o detalhe que cada chamada manda vão no `title` da barra.
 */
function atualizarCarregamento({ etapa, titulo, detalhe, progresso } = {}) {
  if (titulo) encaixeLoadingTitulo.textContent = titulo;
  if (etapa || titulo || detalhe) encaixeLoadingBarra.title = [etapa, titulo, detalhe].filter(Boolean).join(" · ");
  if (Number.isFinite(progresso)) {
    const valor = Math.min(100, Math.max(2, progresso));
    encaixeLoadingFill.style.width = `${valor}%`;
    encaixeLoadingPc.textContent = `${Math.round(valor)}%`;
    encaixeLoadingBarra.setAttribute("aria-valuenow", String(Math.round(valor)));
  }
}

function iniciarCarregamento(totalPecas, modo) {
  if (esconderCarregamentoTimer) clearTimeout(esconderCarregamentoTimer);
  if (relogioDoCarregamento) clearInterval(relogioDoCarregamento);
  carregamentoAtivo = true;
  tipoDoCarregamento = "encaixe";
  encaixeCarregamento.classList.remove("lendo-arquivos");
  definirPrioridadeDoProcessamento(true, true);
  resultadoGeradoNesteCarregamento = false;
  inicioDoCarregamento = Date.now();
  encaixeCarregamento.classList.remove("parado");
  encaixeCarregamento.setAttribute("aria-busy", "true");
  // Só o carregamento do ENCAIXE abre a prévia: a leitura de arquivos não tem
  // encaixe nenhum para desenhar, e lá o véu continua sendo o certo.
  abrirPrevia();
  atualizarCarregamento({
    etapa: "Iniciando",
    titulo: "Preparando o encaixe",
    // Fora do "auto" só há a rodada pela caixa que o `optmizar` faz sozinho
    // quando a busca quebra — ninguém escolheu método nenhum.
    detalhe: modo === "auto" ? "O sistema vai escolher o método mais adequado."
      : "Refazendo pela caixa em volta de cada peça.",
    progresso: 3,
  });
  atualizarTempoDoCarregamento();
  relogioDoCarregamento = setInterval(atualizarTempoDoCarregamento, 100);
}

function iniciarCarregamentoArquivos(totalArquivos, origem = "arquivo", nomes = []) {
  if (esconderCarregamentoTimer) clearTimeout(esconderCarregamentoTimer);
  if (relogioDoCarregamento) clearInterval(relogioDoCarregamento);
  carregamentoAtivo = true;
  tipoDoCarregamento = "arquivos";
  resultadoGeradoNesteCarregamento = false;
  inicioDoCarregamento = Date.now();
  definirPrioridadeDoProcessamento(true, false);
  encaixeCarregamento.classList.remove("parado");
  encaixeCarregamento.setAttribute("aria-busy", "true");
  // As folhas entram já, antes de o primeiro arquivo ser lido; a caixa do
  // andamento vira o cartão do canto (`.lendo-arquivos`) para não cobri-las.
  encaixeCarregamento.classList.add("lendo-arquivos");
  if (!pecasEncaixe.length) voltarAVista();
  chegando = Array.from({ length: totalArquivos }, (_, i) => ({ nome: nomes[i] || "", pecas: null }));
  desenharFolhas();
  btnPararBusca.classList.add("hidden");
  atualizarCarregamento({
    etapa: "Recebendo arquivos",
    titulo: "Preparando as peças",
    detalhe: "Lendo medidas, contornos e imagens antes de liberar o encaixe.",
    progresso: 3,
  });
  atualizarTempoDoCarregamento();
  relogioDoCarregamento = setInterval(atualizarTempoDoCarregamento, 100);
}

/**
 * `prontos` é quantos arquivos já terminaram — não o índice de um deles.
 *
 * A diferença passou a importar quando a leitura virou paralela: com três
 * arquivos em andamento não existe "o arquivo da vez", e o que dá para dizer
 * com honestidade é quantos já ficaram prontos. O número do título é limitado
 * ao total, senão o último a terminar mostrava "Arquivo 5 de 4".
 */
function atualizarCarregamentoArquivo(prontos, total, nome) {
  atualizarCarregamento({
    etapa: "Preparando arquivos",
    titulo: `Lendo ${nome}`,
    detalhe: `Arquivo ${Math.min(prontos + 1, total)} de ${total} · identificando medidas e contornos`,
    progresso: 5 + (prontos / Math.max(1, total)) * 86,
  });
}

function concluirCarregamentoArquivo(indice, total) {
  const prontos = indice + 1;
  atualizarCarregamento({ progresso: 5 + (prontos / Math.max(1, total)) * 86 });
}

function finalizarCarregamento(tipo = "concluido", mensagem = {}) {
  // O véu volta antes do desfecho: a caixa de "concluído" ou "interrompido"
  // tem de aparecer sobre o resultado inteiro, e não sobre o rascunho.
  fecharPrevia();
  if (!carregamentoAtivo) return;
  carregamentoAtivo = false;
  chegando = null;
  desenharFolhas();
  seguirFila();
  definirPrioridadeDoProcessamento(false, false);
  if (relogioDoCarregamento) clearInterval(relogioDoCarregamento);
  relogioDoCarregamento = null;
  atualizarTempoDoCarregamento();
  encaixeCarregamento.setAttribute("aria-busy", "false");

  const padrao = tipo === "concluido"
    ? { etapa: "Pronto", titulo: "Encaixe concluído", detalhe: "O resultado já foi atualizado abaixo." }
    : tipo === "interrompido"
      ? { etapa: "Encerrado", titulo: "Cálculo interrompido", detalhe: resultadoGeradoNesteCarregamento ? "Foi usado o melhor resultado encontrado até agora." : "Nenhum resultado novo foi gerado." }
      : { etapa: "Atenção", titulo: "Não foi possível concluir", detalhe: "Veja o aviso abaixo e tente novamente." };
  atualizarCarregamento({ ...padrao, ...mensagem, progresso: 100 });

  // Encheu: volta ao zero e fica parada, à espera do próximo.
  esconderCarregamentoTimer = setTimeout(() => {
    if (carregamentoAtivo) return;
    encaixeCarregamento.classList.add("parado");
    encaixeLoadingFill.style.width = "0";
    encaixeLoadingPc.textContent = "0%";
    encaixeLoadingTempo.textContent = "0,0 s";
    encaixeLoadingTitulo.textContent = "";
    encaixeLoadingBarra.title = "";
    encaixeLoadingBarra.setAttribute("aria-valuenow", "0");
  }, 700);
}

escopo.ouvir(btnPararBusca, "click", () => {
  pararBusca = true;
  btnPararBusca.disabled = true;
  btnPararBusca.textContent = "Parando…";
});

/*
 * Quanto tempo a busca pode ficar tentando, do campo da tela — que é em
 * MINUTOS desde 2026-11-29 (pedido do dono). Nasce em 5 min (300 s); o
 * recomendado na tela é de 5 a 8,3 min (300 a 500 s). Vai de 30 s a 15 min.
 * A sugestão automática pelo tamanho do lote (`tempoSugerido`) saiu: ela
 * escrevia 10–180 s por cima do padrão. No lugar dela o campo vem com o tempo
 * que trabalhos parecidos precisaram (`recomendarTempo`, logo abaixo).
 */
const TEMPO_PADRAO_S = 300;
function tempoDeProcuraS() {
  const minutos = Number(String(encaixeTempoInput.value).replace(",", "."));
  const segundos = minutos > 0 ? minutos * 60 : TEMPO_PADRAO_S;
  return Math.min(900, Math.max(30, Math.round(segundos)));
}
function tempoDeProcuraMs() {
  return tempoDeProcuraS() * 1000;
}

/*
 * O TEMPO RECOMENDADO, medido nos encaixes desta máquina (ver
 * servidor/encaixe-aprendizado.js).
 */
let pedidoDeTempo = 0;
async function recomendarTempo() {
  const dica = document.getElementById("encaixe-tempo-dica");
  const usadas = pecasEncaixe.filter((p) => Number(p.qtd) > 0);
  const copias = copiasDoTrabalho();
  const largura = Number(encaixeLarguraInput.value);
  if (!dica || copias === 0 || !(largura > 0)) return;
  const pedido = ++pedidoDeTempo;
  const r = await encaixeApi.tempoRecomendado(copias, usadas.length, largura).catch(() => null);
  // Só a última resposta vale: a largura pode ter mudado enquanto esta vinha.
  if (!r || pedido !== pedidoDeTempo) return;
  const minutos = formatarNumero(r.segundos / 60, r.segundos % 60 === 0 ? 0 : 1);
  dica.textContent = `Recomendado: ${minutos} min`;
  // Sem exemplo que baste é o padrão: o tempo que a pessoa usa fica como está.
  if (r.faltam > 0 || tempoDigitadoAgora) return;
  encaixeTempoInput.value = String(r.segundos / 60);
  // Recomendação não é ajuste da pessoa: não fica guardada para o próximo.
  tempoAjustadoPeloUsuario = false;
}

/*
 * O contorno da peça em 24 colunas (o topo e a base de cada uma, de 0 a 1), e
 * a medida dela sem a sobra transparente do arquivo. Sai do `desenho`, que é a
 * silhueta SEM a folga: a mesma peça com outro espaço tem que dar o mesmo.
 */
const COLUNAS_DO_CONTORNO = 24;
function contornoDaPeca(mascaras, passo) {
  const m = mascaras && mascaras.rotacoes && mascaras.rotacoes[0];
  if (!m || !m.desenho) return null;
  const topo = new Array(m.cols).fill(-1);
  const base = new Array(m.cols).fill(-1);
  let x0 = m.cols, x1 = -1, y0 = m.rows, y1 = -1;
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      if (!m.desenho[y * m.cols + x]) continue;
      if (topo[x] < 0) topo[x] = y;
      base[x] = y;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const altura = y1 - y0 + 1;
  const contorno = [];
  for (let k = 0; k < COLUNAS_DO_CONTORNO; k++) {
    const x = x0 + Math.floor((k + 0.5) * (x1 - x0 + 1) / COLUNAS_DO_CONTORNO);
    const vazia = topo[x] < 0;
    contorno.push(vazia ? 0 : (topo[x] - y0) / altura, vazia ? 0 : (base[x] - y0 + 1) / altura);
  }
  return {
    contorno: contorno.map((v) => Math.round(v * 1000) / 1000),
    largura: (x1 - x0 + 1) * passo, altura: altura * passo,
  };
}

/** As peças do trabalho como modelagens: uma por arquivo, sem as cópias. */
function modelagensDoTrabalho(pecas, passo) {
  return pecas.filter((p) => p.qtd > 0 && p.largura > 0 && p.altura > 0).map((p) => {
    const c = contornoDaPeca(p._cacheMascaras, passo);
    if (!c) return null;
    return {
      nome: p.nome, qtd: p.qtd, ocupacao: p.ocupacao, contorno: c.contorno,
      // A grade arredonda para cima; arte justa na peça tem a medida exata.
      largura: Math.min(p.largura, c.largura), altura: Math.min(p.altura, c.altura),
    };
  }).filter(Boolean);
}

/**
 * A bancada que veio guardada — menos os 500 cm que a 1.3.441 gravou à força.
 *
 * A 1.3.441 encaixava sempre em blocos fixos de 5 m e escrevia 500 no campo da
 * bancada, nos ajustes e nas áreas de trabalho, de quem quer que a tenha
 * aberto. Sem isto, depois de voltar ao rolo contínuo essas lojas seguiriam
 * com uma mesa de 5 m que ninguém pediu (e, com bancada, sem a compactação
 * final). Quem usa mesa de 5 m de propósito digita de novo.
 */
function bancadaGuardada(valor) {
  const cm = Number(valor) || 0;
  return cm === 500 ? "" : (cm > 0 ? cm : "");
}

/** O comprimento de mesa que está no campo agora. Zero = rolo sem corte. */
function bancadaDaTela() {
  return Math.max(0, Number(encaixeComprimentoInput && encaixeComprimentoInput.value) || 0);
}

/**
 * TODA metragem que a tela mostra passa por aqui.
 *
 * O motor trabalha com `consumo` — do zero ao pé da silhueta mais baixa —, e
 * com bancada isso não é o comprimento do PDF, que soma só o que cada mesa
 * ocupa (ver "A MÍDIA QUE O TRABALHO CONSOME", em motores/encaixeMotor.js).
 *
 * A conversão precisa valer para os números de comparação também — o recorde, o
 * andamento da busca, o "esta procura deu X". Eles são todos `consumo`, e
 * mostrar uns em consumo e outros em mídia faria a tela discordar de si mesma:
 * a faixa diria 4,32 m e o andamento, 4,88 m, no mesmo encaixe.
 *
 * `posicoes` é opcional, e quando vem deixa a contagem das mesas exata; sem
 * ela sobra a divisão, que é boa o bastante para um número de comparação.
 */
function metrosNaTela(consumo, posicoes) {
  return formatarMetros(midiaConsumida(consumo, bancadaDaTela(), posicoes));
}

/*
 * ---------------------------------------------------------------------------
 * O DIAGNÓSTICO DO MOTOR (2026-11-12)
 * ---------------------------------------------------------------------------
 *
 * O painel técnico (`src/telas/DiagnosticoDoEncaixe.tsx`) desenha o retrato
 * que sai daqui, pelo evento `encaixe:diagnostico`. Só números da corrida: o
 * melhor encaixe válido, o limite inferior provado das peças, o trabalho feito
 * (tentativas da busca, avaliações e separações do sparrow) e de onde veio
 * cada melhoria. Nada aqui muda a procura — é só leitura do que ela relata.
 */
let diagnostico = null;

function comecarDiagnostico(itens, larguraTecido, espaco) {
  diagnostico = {
    historico: [],
    limite: limitesInferiores(itens, larguraTecido, espaco),
    larguraTecido,
    ultimo: null,
  };
}

function origemDoEstado(estado) {
  if (estado.fase === "encolhendo") return estado.origem || "sparrow";
  return estado.receita ? `busca · ${String(estado.receita).replace(/\/$/, "")}` : "busca";
}

function estrategiaDoEstado(estado) {
  if (estado.fase === "encolhendo") {
    return `compactação (sparrow${estado.plano ? `, ${estado.plano}` : ""}) · ${estado.workers || 1} núcleo(s)`;
  }
  if (estado.fase === "base") return "primeiro encaixe de cada receita";
  if (estado.fase === "perseguindo") return "busca · perseguindo o melhor já guardado";
  if (estado.fase === "pronto") return "finalizando";
  return `busca · ${estado.modo === "explorar" ? "explorando" : "refinando"}${estado.receita ? ` · ${String(estado.receita).replace(/\/$/, "")}` : ""}`;
}

/**
 * Manda o retrato da corrida para o painel. `final` é o resultado do motor, no
 * fim; durante a procura vem só o `estado` do andamento.
 */
function emitirDiagnostico(estado, final = null) {
  if (!diagnostico) return;
  const d = diagnostico;
  const consumoBruto = final ? final.consumo : estado && estado.consumo;
  const midia = Number.isFinite(consumoBruto)
    ? midiaConsumida(consumoBruto, bancadaDaTela(), final ? final.posicoes : undefined) : null;
  const ultimo = d.historico[d.historico.length - 1];
  if (midia != null && (!ultimo || midia < ultimo.consumo - 1e-6)) {
    d.historico.push({
      ms: final ? (final.decorridoMs || (estado && estado.decorridoMs) || 0) : estado.decorridoMs,
      consumo: midia,
      origem: final && !estado ? "resultado" : origemDoEstado(estado || {}),
    });
  }
  const enc = final && final.encolhimento;
  const sparrowAoVivo = estado && estado.sparrow;
  const sparrow = enc && (enc.avaliacoes || enc.relatos)
    ? {
      avaliacoes: enc.avaliacoes || 0, separacoes: enc.separacoes || 0,
      resolvidas: enc.separacoesResolvidas || 0, relatos: enc.relatos || 0, rejeitados: enc.rejeitados || 0,
    }
    : sparrowAoVivo
      ? { avaliacoes: sparrowAoVivo.avaliacoes || 0, separacoes: 0, resolvidas: 0, relatos: 0, rejeitados: 0 }
      : (d.ultimo && d.ultimo.sparrow) || null;
  const areaPecas = d.limite ? d.limite.areaPecas : null;
  const retrato = {
    rodando: !final,
    fase: final ? "Pronto" : estado.fase === "encolhendo" ? "Compactando" : estado.fase === "base" ? "Primeiro encaixe" : "Procurando",
    estrategia: final
      ? (enc && enc.depois < enc.antes ? `busca + compactação (sparrow${enc.plano ? `, ${enc.plano}` : ""})`
        : `busca · ${String(final.receita || "").replace(/\/$/, "")}`)
      : estrategiaDoEstado(estado),
    decorridoMs: final ? (final.decorridoMs || (d.ultimo ? d.ultimo.decorridoMs : 0)) : estado.decorridoMs,
    totalMs: tempoDeProcuraMs(),
    workers: (estado && estado.workers) || (enc && enc.workers) || (d.ultimo ? d.ultimo.workers : 1),
    consumo: midia,
    consumoDaBusca: (() => {
      const daBusca = enc && Number.isFinite(enc.antes) ? enc.antes
        : estado && Number.isFinite(estado.consumoDaBusca) ? estado.consumoDaBusca : null;
      return daBusca == null ? (d.ultimo ? d.ultimo.consumoDaBusca : null) : midiaConsumida(daBusca, bancadaDaTela());
    })(),
    aproveitamento: midia && areaPecas && d.larguraTecido ? areaPecas / (d.larguraTecido * midia) : null,
    limite: d.limite,
    tentativas: (final ? final.tentativas : estado.tentativas) || 0,
    sparrow,
    historico: d.historico.slice(),
  };
  d.ultimo = retrato;
  window.dispatchEvent(new CustomEvent("encaixe:diagnostico", { detail: retrato }));
}

function mostrarAndamento(estado, aprendido) {
  emitirDiagnostico(estado);
  const metros = estado.consumo ? metrosNaTela(estado.consumo) : "—";
  const decorrido = formatarNumero(estado.decorridoMs / 1000, 1);
  const totalMs = tempoDeProcuraMs();
  const total = formatarNumero(totalMs / 1000, 0);
  const partes = [`tentativa ${estado.tentativas}`, `${decorrido}s de ${total}s`, `melhor: ${metros}`];
  // Com a busca espalhada pelos núcleos, "tentativa 652" sozinho parece erro de
  // conta para quem está acostumado com o número de antes. Dizer quantos estão
  // trabalhando explica o salto.
  if (estado.workers > 1) partes.push(`${estado.workers} núcleos`);
  // Quantas vezes a busca empacou e trocou de caminho em vez de desistir.
  if (estado.paredes > 0) partes.push(`${estado.paredes} recomeço(s)`);
  if (estado.fase === "perseguindo" && estado.alvo) {
    partes.push(`buscando alcançar o recorde de ${metrosNaTela(estado.alvo)}`);
  } else if (estado.fase === "melhorando") {
    partes.push(`${estado.semGanho} sem ganho`);
  } else if (estado.fase === "encolhendo" && estado.consumoDaBusca) {
    // A segunda fase: o sparrow partiu do encaixe da busca e vai encolhendo.
    partes.push(`encolhendo o rolo a partir de ${metrosNaTela(estado.consumoDaBusca)}`);
  }
  if (aprendido && aprendido.encaixesDoTipo > 0) {
    partes.push(`aprendeu com ${aprendido.encaixesDoTipo} encaixe(s) parecido(s)`);
  }
  const naFila = filaDeArquivos.reduce((soma, f) => soma + f.files.length, 0);
  if (naFila > 0) partes.push(`${naFila} arquivo(s) na fila`);
  /*
    NA TELA, SÓ AS TENTATIVAS (pedido do dono, 2026-10-27; a melhor metragem
    saiu em 2026-11-29). Metragem, tempo, núcleos, recomeços, memória e fila
    vão no `title`, para quem passar o mouse, e não na linha que o cliente lê.
  */
  encaixeAndamento.textContent = `${formatarNumero(estado.tentativas, 0)} tentativa${estado.tentativas === 1 ? "" : "s"}`;
  encaixeAndamento.title = partes.join(" · ");
  const titulo = estado.fase === "perseguindo" ? "Buscando alcançar o melhor já conhecido"
    : estado.fase === "encolhendo" ? "Encolhendo o rolo"
    : estado.fase === "base" ? "Montando o primeiro encaixe"
      : estado.fase === "pronto" ? "Finalizando o resultado"
        : estado.modo === "explorar" ? "Tentando um caminho diferente"
          : "Lapidando o melhor encaixe";
  atualizarCarregamento({
    etapa: estado.fase === "base" ? "Primeiro encaixe" : "Otimizando",
    titulo,
    detalhe: encaixeAndamento.textContent,
    progresso: 34 + Math.min(1, estado.decorridoMs / totalMs) * 56,
  });
}

/*
 * Cada rodada recebe TODAS as peças ainda pendentes, mas só pode ocupar uma
 * bancada de 5 m. Assim uma peça de um arquivo posterior pode fechar o vão de
 * outra, sem misturar o corte físico seguinte na mesma busca.
 */
async function encaixarEmBlocosDeCincoMetros(itens, config) {
  let pendentes = [...itens];
  const posicoes = [];
  const blocos = [];
  let tentativas = 0;
  let rejeitadas = 0;
  let validacaoMs = 0;
  let paredes = 0;
  const inicio = Date.now();

  while (pendentes.length > 0 && !(config.deveParar && config.deveParar())) {
    const numeroDoBloco = blocos.length;
    const deslocamento = numeroDoBloco * (COMPRIMENTO_DO_BLOCO_CM + config.espaco);
    const resultado = await buscarMelhorEncaixeEmParalelo(pendentes, {
      ...config,
      comprimentoBancada: COMPRIMENTO_DO_BLOCO_CM,
      maxBancadas: 1,
      priorizarAproveitamentoDoBloco: true,
      metaDoBloco: true,
      metaAproveitamento: META_DE_APROVEITAMENTO_DO_BLOCO,
      // Um recorde do trabalho inteiro não é uma meta válida para uma fração
      // dele. Cada bloco decide pelo aproveitamento próprio.
      alvo: null,
      encolher: false,
      polir: false,
      // A poda normal compara metragem de encaixes completos; num bloco
      // parcial ela descartaria justamente a receita que deixou mais área útil.
      podar: false,
      aoDesenhar: null,
      aoProgredir: (estado) => {
        if (config.aoProgredir) config.aoProgredir({ ...estado, bloco: numeroDoBloco + 1 });
        atualizarCarregamento({
          etapa: `Bloco ${numeroDoBloco + 1}`,
          titulo: "Aproveitando o bloco de 5 m",
          detalhe: estado.alcancouMeta
            ? "95% de aproveitamento atingidos; preparando o próximo bloco."
            : `${pendentes.length} peça(s) disponíveis para completar este bloco.`,
          progresso: 32 + Math.min(1, estado.decorridoMs / Math.max(1, config.tempoMaximoMs)) * 56,
        });
      },
    });

    const colocadas = resultado && Array.isArray(resultado.posicoes) ? resultado.posicoes : [];
    if (colocadas.length === 0) break;

    const areaReal = Number.isFinite(resultado.areaReal) ? resultado.areaReal
      : colocadas.reduce((soma, posicao) => soma + posicao.item.mascaras.areaReal, 0);
    const aproveitamento = aproveitamentoDaMidia(
      areaReal, config.larguraTecido, COMPRIMENTO_DO_BLOCO_CM,
    );
    posicoes.push(...colocadas.map((posicao) => ({
      ...posicao,
      y: posicao.y + deslocamento,
      bancada: numeroDoBloco,
    })));
    blocos.push({
      numero: numeroDoBloco,
      pecas: colocadas.length,
      areaReal,
      aproveitamento,
      alcancouMeta: aproveitamento >= META_DE_APROVEITAMENTO_DO_BLOCO,
    });
    tentativas += resultado.tentativas || 0;
    rejeitadas += resultado.rejeitadas || 0;
    validacaoMs += resultado.validacaoMs || 0;
    paredes += resultado.paredes || 0;
    pendentes = Array.isArray(resultado.naoEncaixadas) ? resultado.naoEncaixadas : [];
  }

  return {
    posicoes,
    naoEncaixadas: pendentes,
    consumo: posicoes.reduce((fundo, posicao) => Math.max(fundo, posicao.y + posicao.altura), 0),
    areaReal: posicoes.reduce((soma, posicao) => soma + posicao.item.mascaras.areaReal, 0),
    receita: "blocos/5m",
    tentativas,
    rejeitadas,
    validacaoMs,
    paredes,
    decorridoMs: Date.now() - inicio,
    metaAproveitamento: META_DE_APROVEITAMENTO_DO_BLOCO,
    alcancouMeta: blocos.length > 0 && blocos.every((bloco) => bloco.alcancouMeta),
    blocosDeCincoMetros: blocos,
    placar: [],
    melhorPorMotor: {},
    encolhimento: { motivo: "blocos de 5 m", antes: 0, depois: 0 },
  };
}

/**
 * O serviço: monta as peças, procura o encaixe e desenha o resultado.
 *
 * Não é mais o ouvinte do botão. Quem aperta Optmizar abre o modal de
 * tecido e bancada, e é de lá que isto sai — ver `btnEncaixar` mais
 * abaixo. A busca gasta minutos e come os núcleos da máquina; ver o rolo
 * e a bancada uma última vez antes de disparar é barato perto disso.
 */
/*
 * `refeito` é a segunda rodada que a conferência pela arte pede (ver o fim da
 * busca): ela não pede uma terceira. `avisoDoRefeito` conta, no resumo, o que
 * mudou de uma para a outra.
 *
 * `modo` é o jeito de encaixar. A tela não oferece mais a escolha — é sempre
 * "auto", os encaixadores do contorno disputando. `depoisDaFalha` é a rodada
 * que o `catch` pede quando a busca quebra no meio: refeita do começo, pelo
 * contorno, com workers novos — e só uma, antes de a janela de erro abrir.
 */
async function optmizar({
  refeito = false, avisoDoRefeito = "", modo = MODO_DE_ENCAIXE, depoisDaFalha = false,
} = {}) {
  limparErroEncaixe();
  let refazer = null;
  let refazerDepoisDaFalha = null;
  // A rodada marcada é esta. Se ela parar antes de carregar (lista vazia,
  // largura em branco), a fila não fica presa esperando por ela.
  rodadaMarcada = false;
  seguirFila();

  // Sem peça não há o que fazer. Não avisa nada porque não há como chegar
  // aqui assim: quem aperta Optmizar com a mesa vazia é levado ao seletor de
  // arquivo, e o modal que chama esta função só abre depois disso.
  if (pecasEncaixe.length === 0) return;

  const larguraTecido = Number(encaixeLarguraInput.value);
  const espaco = folgaPedida();
  // Vazio ou zero: rolo sem fim, como o programa sempre funcionou.
  const comprimentoBancada = Math.max(0, Number(encaixeComprimentoInput.value) || 0);

  /*
   * O rolo da mesa vazia acerta a largura AQUI, e não enquanto se digita.
   *
   * Vem antes das recusas de propósito: se a largura for inválida, ou se o
   * cálculo falhar mais adiante, a mesa continua vazia — e é melhor que ela
   * esteja mostrando o número que a pessoa acabou de confirmar do que o de
   * quando a tela abriu. Se o encaixe der certo, o risco cobre este desenho
   * em seguida e o trabalho foi de um quadro.
   */
  redesenharMesaVazia();

  if (!larguraTecido || larguraTecido <= 0) {
    mostrarErroEncaixe("Informe a largura do tecido em centímetros.", "aviso");
    return;
  }
  // A menor peça do trabalho tem que caber numa bancada. Sem esta conferência a
  // busca rodaria o tempo inteiro para devolver "nenhuma peça coube", que é uma
  // resposta cara e que não diz o que fazer.
  if (comprimentoBancada > 0) {
    const menorLado = Math.min(...pecasEncaixe.map((p) => Math.min(p.largura, p.altura)));
    if (menorLado > comprimentoBancada) {
      mostrarErroEncaixe(`A bancada de ${comprimentoBancada} cm é menor que a menor peça do `
        + `trabalho (${formatarCm(menorLado)}). Aumente a bancada ou deixe o campo vazio.`, "aviso");
      return;
    }
  }

  const modoDeEncaixe = modo;

  /*
   * O REFORÇO DA CONFERÊNCIA VALE PARA UMA RODADA SÓ.
   *
   * Quando a conferência pela arte recusa um encaixe, as peças envolvidas
   * ganham um reforço (`reforco`) e o encaixe é refeito sozinho (`refeito`).
   * O reforço era a caixa inteira, e ficava na peça para sempre: cada linha da
   * tabela é um tamanho inteiro, então uma sobreposição entre duas cópias
   * punha todas as cópias daquele tamanho no retângulo em todo Optmizar
   * seguinte — e só fechar o programa trazia o contorno de volta (o caso de
   * 2026-10-27). Agora o reforço é uma margem no contorno (`margemDaPeca`) e
   * cada clique começa do contorno lido; se a sobreposição voltar, a
   * conferência acha de novo e refaz como antes.
   */
  if (!refeito) {
    pecasEncaixe.forEach((peca) => { delete peca.reforco; });
  }

  // O aviso de "procurando" aparece JÁ AQUI, antes da espera do fundo logo
  // abaixo — não depois dela. Quando alguma arte ainda estava com o fundo
  // saindo (comum logo depois de mandar um lote grande), a tela ficava
  // parada por alguns segundos sem nenhum sinal depois do clique: parecia
  // que ele não tinha feito nada. A contagem aqui é a de cópias já
  // conhecida (soma de qtd); o texto é atualizado com o número exato de
  // peças mais abaixo, depois que a lista se expande de verdade.
  pararBusca = false;
  iniciarCarregamento(pecasEncaixe.reduce((soma, p) => soma + (Number(p.qtd) || 0), 0), modoDeEncaixe);
  btnEncaixar.disabled = true;
  btnEncaixarRotulo.textContent = "Procurando…";
  btnPararBusca.disabled = false;
  btnPararBusca.textContent = "Parar";
  btnPararBusca.classList.remove("hidden");
  encaixeAndamento.classList.add("hidden");
  encaixeAndamento.textContent = "";

  // Se o fundo de alguma arte ainda estiver saindo, espera aqui.
  //
  // Tem de ser ANTES da cópia logo abaixo, e não depois: `{ ...peca }` leva
  // junto a referência do bitmap. Esperando depois, as peças ganhavam a arte
  // recortada mas `itens` continuava com o bitmap velho — que a remoção de
  // fundo já tinha transferido para o worker, e transferir desanexa. O encaixe
  // morria em "The image source is detached", e só às vezes: quando o fundo
  // terminava antes do clique, passava.
  //
  // A ESPERA NÃO É MAIS UM MODAL PARADO (pedido do dono, 2026-10-27). Desde
  // que o fundo sai da arte inteira (ver "O FUNDO É TIRADO UMA VEZ SÓ", em
  // motores/exportarEncaixe.js), ela pode levar dezenas de segundos num lote
  // grande, e o "Preparando o encaixe" ficava sozinho na frente da tela. Agora,
  // se o fundo não terminou em um instante, a mesa ganha um RASCUNHO — as
  // peças em fileiras, pela caixa, com a arte que já está na tela — e o cartão
  // diz o que está acontecendo. Não é o encaixe: é algo na mesa enquanto ele
  // não começa. O primeiro quadro de verdade da busca toma o lugar dele.
  const fundoPronto = await Promise.race([
    preparoDeFundo.then(() => true, () => true),
    new Promise((pronto) => setTimeout(() => pronto(false), 150)),
  ]);
  if (!fundoPronto) {
    atualizarCarregamento({
      etapa: "Preparando as artes",
      titulo: "Tirando o fundo das artes",
      detalhe: "A mesa mostra um rascunho enquanto isso — o encaixe começa em seguida.",
      progresso: 6,
    });
    receberTentativa(rascunhoEmFileiras());
    await preparoDeFundo;
  }
  // As prévias da tela saem agora, enquanto a busca ainda nem começou: sem
  // elas, o primeiro desenho do risco sobe cada arte inteira para a placa de
  // vídeo e trava a tela uns 600 ms (ver "A PRÉVIA DA TELA", em
  // desenhoDoEncaixe.js). Não se espera por elas: a busca leva mais.
  prepararPrevias(pecasEncaixe.map((peca) => peca.img));

  /*
   * O CONTORNO EM VOLTA DAS PEÇAS (ver motores/bordaDaPeca.js): com borda, o
   * encaixe recebe cada peça embrulhada — caixa maior e a faixa preta já na
   * imagem. A lista (`pecasEncaixe`) continua com a peça de verdade.
   */
  const bordaMm = emRisco() ? 0 : bordaPedida();
  const bordaCor = corDaBordaEscolhida;
  const pecasNoEncaixe = pecasEncaixe.map((peca) => comBorda(peca, bordaMm, bordaCor));

  // Expande pela quantidade: cada cópia é uma peça independente no encaixe.
  const itens = [];
  pecasNoEncaixe.forEach((peca, indice) => {
    if (!(peca.largura > 0) || !(peca.altura > 0)) return;
    for (let i = 0; i < peca.qtd; i++) {
      itens.push({ ...peca, indice, copia: i + 1 });
    }
  });

  if (itens.length === 0) {
    mostrarErroEncaixe("As peças precisam ter largura e altura maiores que zero.", "aviso");
    finalizarCarregamento("com-erro");
    btnEncaixar.disabled = false;
    atualizarBotaoPrincipal();
    btnPararBusca.classList.add("hidden");
    return;
  }

  // Devolve a vez ao navegador para o aviso aparecer antes do trabalho pesado.
  // O timer é de propósito: requestAnimationFrame não dispara com a aba em
  // segundo plano, e aí o encaixe nunca começaria.
  await new Promise((pronto) => setTimeout(pronto, 20));

  try {
    const { passo, raio, folgaReal } = grade(larguraTecido, espaco);

    // A silhueta é lida sempre, mesmo encaixando por retângulo: é dela que sai
    // a área real das peças, e é essa área que dá um aproveitamento honesto —
    // senão o modo retângulo contaria o vazio em volta da peça como
    // aproveitado e mostraria um número melhor do que a realidade.
    // As máscaras das peças saem nos workers, todas ao mesmo tempo (ver
    // encaixe-prepara.js). Antes era uma peça de cada vez aqui na tela, e em
    // seis arquivos de tamanho real isso custava 1,3 segundo de tela travada.
    // Peça cujo cache ainda serve nem entra na conta.
    atualizarCarregamento({
      etapa: "Preparando peças",
      titulo: "Lendo o contorno das peças",
      detalhe: `${pecasEncaixe.length} peça(s) · criando o contorno para o cálculo`,
      progresso: 5,
    });
    await prepararMascarasEmParalelo(pecasNoEncaixe, passo, raio, (prontas, total) => {
      atualizarCarregamento({
        detalhe: `${prontas} de ${total} · criando o contorno para o cálculo`,
        progresso: 5 + (prontas / Math.max(1, total)) * 20,
      });
    });
    await respirarNaTela();
    if (pararBusca) {
      encaixeAndamento.textContent = "Encaixe interrompido antes do cálculo.";
      encaixeAndamento.classList.remove("hidden");
      finalizarCarregamento("interrompido");
      return;
    }
    pecasEncaixe.forEach((peca, i) => { peca.ocupacao = pecasNoEncaixe[i]._cacheMascaras.ocupacao; });
    itens.forEach((item) => { item.mascaras = pecasNoEncaixe[item.indice]._cacheMascaras; });

    const assinatura = assinaturaDoTrabalho(pecasNoEncaixe, larguraTecido);
    // O mesmo formato que vira a assinatura, mas sem arredondar para caber
    // num texto de balde — é o que a rede das receitas usa para generalizar
    // (ver src/motores/encaixeRede.mjs e a nota em cima de `buscarMelhorEncaixe`).
    const vetorTrabalho = vetorDoTrabalho(pecasNoEncaixe, larguraTecido);
    const chave = chaveDoTrabalho(pecasNoEncaixe, larguraTecido, espaco, comprimentoBancada);
    atualizarCarregamento({
      etapa: "Consultando histórico",
      titulo: "Procurando um encaixe anterior",
      detalhe: "Se este mesmo trabalho já foi feito, o melhor resultado será reaproveitado.",
      progresso: 27,
    });
    // Com contorno não se usa nem se grava o encaixe guardado: ele é remontado
    // a partir das peças da lista, que não têm a borda.
    const recebido = bordaMm > 0 ? null : await encaixeApi.guardado(chave);
    const indicesGuardados = recebido && traduzirIndicesDoGuardado(recebido.pecas, pecasEncaixe);
    // Um recorde que a caixa venceu, de antes de ela sair da disputa, não
    // volta: seria a tela trocando o contorno pelos retângulos de novo.
    const guardadoAntes = indicesGuardados && !guardadoPelaCaixa(recebido)
      && posicoesGuardadasValidas(recebido.posicoes, pecasEncaixe, indicesGuardados) ? recebido : null;
    esconderOfertaDoGuardado();
    atualizarCarregamento({
      etapa: "Consultando histórico",
      titulo: "Carregando o que o sistema aprendeu",
      detalhe: "Usando os encaixes anteriores para começar por uma organização melhor.",
      progresso: 31,
    });
    const aprendido = await encaixeApi.memoria(assinatura);

    const alturaMax = itens.reduce((soma, it) => soma + Math.max(it.largura, it.altura) + espaco, 0);
    // Com o contorno ligado os dois encaixadores disputam: peça quase
    // retangular não ganha nada com o contorno, e aí o de retângulo gasta
    // menos. Ligar o contorno nunca piora o resultado.
    // "auto" põe os dois para disputar e fica com o que gastar menos tecido.
    // As outras duas opções existem porque nem sempre o que gasta menos é o
    // que a produção quer: quem pediu contorno quer ver a peça entrando no vão
    // da outra, mesmo que o retângulo tenha saído alguns centímetros melhor.
    // O encaixe por faixas entra na disputa mesmo perdendo na maioria dos
    // trabalhos: quem decide é o resultado, não a nossa expectativa. O que
    // impede o tempo de se diluir é a poda — receita que fica muito atrás sai
    // da roda depois da primeira chance.
    const loteGrande = itens.length >= LIMITE_LOTE_GRANDE;
    // O encaixe por faixas foi medido em vários formatos e perdeu em todos,
    // além de quase dobrar a passada inicial. Fica disponível no motor para
    // estudos futuros, mas sai do caminho normal.
    //
    // Lote grande já teve um atalho aqui: com 120 peças ou mais, o automático
    // desligava o contorno e usava só a caixa. A razão era real — no histórico
    // de 222 peças o contorno conseguia **38 tentativas** contra 1496 da
    // caixa, e perdia por 5,4 pontos de aproveitamento. Cada tentativa pelo
    // contorno custava caro demais para o tamanho do trabalho.
    //
    // O WASM (wasm/src/lib.rs) desfez essa conta: o contorno passou a fazer
    // ~3,9x mais tentativas no mesmo tempo, e em lote grande ele agora faz
    // *mais* tentativas que a caixa. Medido na bancada, 5 fatias de 5 s:
    //
    //   130 peças, rolo 160 · caixa 13,51 m (60,8%) · auto 10,81 m (75,9%)
    //   222 peças, rolo 179 · caixa 18,84 m (66,1%) · auto 15,71 m (79,3%)
    //   235 peças, rolo 160 · caixa 20,39 m (62,0%) · auto 18,00 m (70,3%)
    //
    // De 10% a 20% menos tecido, com o mesmo tempo de tela (25,2 s contra
    // 25,0 s) — a busca roda nos workers, então a tela não sente. O atalho saiu.
    // O AUTOMÁTICO PASSOU A INCLUIR O ENCAIXE POR VÃOS.
    //
    // Ele estava implementado e testado (`bancada:vaos`) e nunca tinha rodado,
    // porque esta linha nunca o mandava. Ele entra numa fatia só dele (ver "A
    // FATIA DO ENCAIXE POR VÃOS", em encaixe-motor.js): custa ~100x por
    // tentativa o que o contorno custa, então solto no portfólio ele roubaria
    // orçamento de quem faz o grosso.
    //
    // Medido nos dois sentidos do A/B: -1,45% e -1,51% de tecido, com as
    // receitas `vaos/...` vencendo três dos quatro trabalhos da bancada.
    //
    // "sempre pelo contorno" e "sempre pela caixa" continuam sendo o que dizem
    // ser: quem escolhe um encaixador na mão está pedindo aquele, e não uma
    // disputa.
    // O DE FAIXAS ENTRA NO PORTFÓLIO COMUM, e não numa fatia própria.
    //
    // Ele também estava parado, e também nunca tinha rodado — quebrava, por um
    // defeito no cache do plano do WASM que só ele exercitava (ver
    // `prepararUnidadesNoWasm`). Consertado aquilo, ele foi medido nos dois
    // sentidos: -0,21% e -0,19% de tecido.
    //
    // O ganho não vem de ele VENCER: nenhuma receita `faixas/...` venceu um
    // trabalho sequer na medição. Vem de ele e o contorno mexerem nas mesmas
    // unidades e dividirem o balde de "melhor ordem já vista" (ver
    // `listaDaReceita`) — uma ordem boa que ele descobre é reaproveitada pelo
    // contorno. Por isso ele entra junto com os outros, e não isolado numa
    // fatia: isolado, ele não teria com quem dividir o que descobre.
    // "vaos" é o do Completar: só os que encaixam pela silhueta. Sem o de
    // retângulo, que empatava na metragem e devolvia as peças em quadrados
    // empilhados em vez de nos vãos umas das outras.
    // A CAIXA NÃO DISPUTA. O encaixe sai sempre pelo contorno, para as peças
    // entrarem nos vãos umas das outras; a caixa fica só na conta de quanto o
    // trabalho daria por ela (`medirPelaCaixa`, logo abaixo), que não depende
    // deste motor. Antes ela entrava na disputa e, nos lotes grandes — em que o
    // contorno roda poucas receitas —, às vezes vencia e a produção inteira
    // saía em retângulos.
    const motores = modoDeEncaixe === "auto" ? ["contorno", "vaos", "faixas"]
      : modoDeEncaixe === "vaos" ? ["contorno", "vaos", "faixas"]
      : modoDeEncaixe === "contorno" ? ["contorno"] : ["retangulo"];

    /*
     * PRIMEIRO PELA CAIXA, DEPOIS NOS VÃOS.
     *
     * Antes da busca, o trabalho é encaixado como se cada peça fosse só o
     * retângulo da arte — a metragem de quem não tem o Optmize. A busca vem
     * depois e aproveita os vãos entre as peças; a diferença das duas é o
     * tecido poupado, que só o painel da CodeEx soma e mostra (ver
     * `midiaPelaCaixa`, acima, e `uso.routes.ts`, no backend).
     */
    /*
     * SÓ PARA O RELATÓRIO INTERNO: a tela do cliente não mostra esta conta
     * em lugar nenhum — ela aparece apenas no painel da CodeEx (aba Metragem).
     */
    const midiaCaixa = medirPelaCaixa(itens, larguraTecido, espaco, comprimentoBancada);

    // A busca vai para os workers (encaixe-paralelo.js) e volta com o melhor
    // de todas as fatias. Sem worker disponível, ela mesma cai na busca de uma
    // thread só — daqui não muda nada: mesma chamada, mesmo resultado.
    // A peça mais larga que a mídia não entra na busca (o motor a poria de
    // fora) e é assentada no fim do rolo, com aviso — ver `assentarAsLargas`.
    const largas = itens.filter((it) => !cabeNaMidia(it, larguraTecido));
    const itensDaBusca = largas.length > 0 ? itens.filter((it) => cabeNaMidia(it, larguraTecido)) : itens;
    comecarDiagnostico(itensDaBusca, larguraTecido, espaco);
    // A curva da busca: em que instante cada melhora apareceu. É dela que sai o
    // tempo recomendado dos próximos (ver servidor/encaixe-aprendizado.js).
    const curvaDaBusca = [];
    const pedidoMs = tempoDeProcuraMs();
    const inicioDaBusca = Date.now();
    const partidaGuardada = largas.length === 0 ? partidaDoGuardado(guardadoAntes, passo) : null;
    const doMotor = itensDaBusca.length === 0 ? resultadoSemBusca() : await buscarMelhorEncaixeEmParalelo(itensDaBusca, {
      larguraTecido, espaco, comprimentoBancada, passo, raio, alturaMax, motores,
      // O melhor encaixe deste trabalho exato, para a compactação continuar
      // dele (ver "O MELHOR JÁ CONSEGUIDO VIRA A PARTIDA", em encaixeParalelo.js).
      partidaGuardada,
      memoria: aprendido ? aprendido.memoria : null,
      // O RECORDE VEM DA CHAVE EXATA, NÃO DO BALDE.
      //
      // Era `aprendido.melhorAntes`, o menor consumo já visto na assinatura. A
      // assinatura é de propósito um balde LARGO — ela junta trabalhos
      // parecidos para a memória das receitas poder generalizar, e para isso
      // ela ignora a quantidade de cada peça, a folga e a bancada. Metragem
      // não sobrevive a isso: no banco, o balde `l16|9:-1` guarda 243,6 cm (6
      // peças) e 80,2 cm (2 peças) lado a lado, e o menor dos dois virava o
      // alvo do outro.
      //
      // Alvo inalcançável não é inofensivo. `perseguindo` fica ligado durante
      // os primeiros 60% do tempo, e enquanto ele está ligado a parede não
      // dispara — a busca nunca troca para "refinar" e passa mais da metade do
      // orçamento sacudindo forte. O próprio motor mediu isso em -1,55% de
      // tecido (ver o laço de melhoria em encaixe-motor.js).
      //
      // `guardadoAntes` é o melhor encaixe deste trabalho EXATO: mesmas peças,
      // mesmas quantidades, mesmo giro, mesma folga, mesma bancada (ver
      // `chaveDoTrabalho`). É o único número que a busca de agora tem obrigação
      // de alcançar, e o servidor só o substitui quando vem coisa melhor.
      alvo: guardadoAntes ? guardadoAntes.consumo : null,
      // A rede das receitas (src/motores/encaixeRede.mjs): pontua cada receita
      // candidata pela chance dela ganhar ESTE trabalho, generalizando a
      // partir do formato das peças em vez de só do balde exato da
      // assinatura. `redeMadura` só fica true depois de um bocado de
      // histórico (ver REDE_LIMIAR_MADUREZA em encaixe-memoria.js) — antes
      // disso a rede só empurra a ordem da primeira passada, nunca corta
      // receita nenhuma da disputa.
      rede: aprendido && aprendido.rede ? aprendido.rede : null,
      vetorTrabalho,
      redeMadura: aprendido ? aprendido.redeMadura === true : false,
      // Meta fixa: 95% de aproveitamento também é perseguido, do mesmo jeito
      // que o recorde da memória — e assim que é alcançado (com toda peça
      // encaixada), a busca para em vez de gastar o tempo pedido inteiro.
      // Medido: quando alcançável, corta o tempo de busca praticamente pela
      // metade sem perder tecido; quando não é (a maioria das peças de
      // vestuário fica bem abaixo de 95%), cai de volta no que a busca já
      // fazia — sem meta nenhuma, ela nunca parava mais cedo que o tempo
      // pedido, então isto só pode ajudar, nunca atrapalhar.
      metaAproveitamento: 0.95,
      tempoMaximoMs: tempoDeProcuraMs(),
      // Desistir por empacar tem que acompanhar o tempo pedido: com um limite
      // fixo de 1 segundo, pedir 30 segundos de procura não mudaria nada,
      // porque a busca encerraria antes de chegar lá.
      msSemGanho: Math.max(800, tempoDeProcuraMs() * 0.25),
      // Contorno de lote grande custa muito por tentativa. Rodar poucas
      // receitas de cada vez faz o limite e o botão de parar voltarem a valer.
      maxReceitasBase: loteGrande && modoDeEncaixe === "contorno" ? 2 : null,
      tentativasPorLote: loteGrande ? 1 : 8,
      deveParar: () => pararBusca,
      aoProgredir: (estado) => {
        const ultimo = curvaDaBusca[curvaDaBusca.length - 1];
        if (estado.consumo > 0 && (!ultimo || estado.consumo < ultimo[1])) {
          curvaDaBusca.push([Date.now() - inicioDaBusca, estado.consumo]);
        }
        mostrarAndamento(estado, aprendido);
      },
      aoDesenhar: (especieOuQuadro, resultado) => receberTentativa(especieOuQuadro, resultado, larguraTecido),
    });
    const decorridoMs = Date.now() - inicioDaBusca;
    // O que a busca entregou fecha a curva: é contra ele que ela é medida.
    if (doMotor && doMotor.consumo > 0) curvaDaBusca.push([decorridoMs, doMotor.consumo]);
    const buscaInterrompida = pararBusca;
    emitirDiagnostico(null, doMotor);
    guardarResultado(assentarAsLargas(doMotor, largas, { larguraTecido, espaco, comprimentoBancada, passo }),
      { semJanela: true });
    resultadoGeradoNesteCarregamento = true;

    ultimoResultado.modoDeEncaixe = modoDeEncaixe;
    // Só vale para o risco com todas as peças: com peça de fora, `midiaPelaCaixa`
    // responde `null` sozinha.
    if (ultimoResultado.naoEncaixadas.length === 0) ultimoResultado.midiaCaixa = midiaCaixa;
    ultimoResultado.areaReal = ultimoResultado.posicoes.reduce((soma, pos) =>
      soma + ((pos.item.mascaras || pecasEncaixe[pos.item.indice]._cacheMascaras)?.areaReal || 0), 0);
    ultimoResultado.bordaMm = bordaMm;
    ultimoResultado.bordaCor = bordaCor;
    ultimoResultado.areaCaixas = ultimoResultado.posicoes.reduce(
      (soma, pos) => soma + pos.largura * pos.altura, 0);
    ultimoResultado.larguraTecido = larguraTecido;
    // A mesa acompanha o resultado: é ela que decide se a metragem da tela é a
    // tira contínua ou a soma das páginas do PDF (ver `midiaConsumida`).
    ultimoResultado.comprimentoBancada = comprimentoBancada;
    ultimoResultado.totalItens = itens.length;
    ultimoResultado.folgaPedida = espaco;
    ultimoResultado.folgaReal = folgaReal;

    atualizarCarregamento({
      etapa: "Montando resultado",
      titulo: "Desenhando o encaixe",
      detalhe: `${ultimoResultado.posicoes.length} peças posicionadas · preparando as medidas finais`,
      progresso: 92,
    });
    await respirarNaTela();

    renderPecasEncaixe(); // mostra quanto da caixa cada silhueta ocupa
    renderResultado();

    /*
     * A CONFERÊNCIA PELA ARTE ANTES DO RECORDE. Ela começou em
     * `guardarResultado`; um encaixe que ela recusar não pode virar "o melhor
     * já conseguido". Recusou na primeira rodada: as peças envolvidas ganham
     * uma margem em volta do contorno (`reforco`, ver `margemDaPeca`) e o
     * encaixe é refeito uma vez, sozinho. Na segunda, trava e diz onde.
     */
    if (ultimoResultado.conferido) {
      atualizarCarregamento({
        etapa: "Conferindo",
        titulo: "Conferindo o encaixe pela arte",
        detalhe: "Cada par de peças vizinhas, desenhado como vai ser impresso.",
        progresso: 94,
      });
      const conferencia = await ultimoResultado.conferido;
      if (conferencia && !conferencia.ok && !conferencia.parado && !refeito && !pararBusca) {
        const indices = [...pecasDaConferencia(ultimoResultado, conferencia)];
        indices.forEach((i) => { if (pecasEncaixe[i]) pecasEncaixe[i].reforco = "margem"; });
        const nomes = indices.map((i) => pecasEncaixe[i] && pecasEncaixe[i].nome).filter(Boolean);
        refazer = `Refeito sozinho — ${recadoDaConferencia(ultimoResultado, conferencia, espaco)
          .replace(" O Exportar ficou travado.", "")} `
          + `${nomes.length === 1 ? "A peça" : "As peças"} ${nomes.join(", ")} `
          + `${nomes.length === 1 ? "ganhou" : "ganharam"} uma margem a mais em volta do contorno.`;
        finalizarCarregamento("com-erro");
        return;
      }
    }

    // Um resultado sem todas as peças parece consumir menos tecido. Guardá-lo
    // como recorde faria as próximas buscas restaurarem um trabalho incompleto.
    // Peça fora do tecido não abre janela: o texto embaixo do resultado já diz
    // quais ficaram de fora e o que fazer (ver `renderResultado`).
    //
    // A trava, sim: a busca guardou calada (`semJanela`) porque podia refazer
    // sozinha logo acima. Chegou aqui, não refez — a pessoa parou a busca, é
    // a segunda rodada, a conferência quebrou ou a conta por coluna recusou
    // (essa não se refaz) —, e o Exportar travado precisa do seu porquê.
    const trava = producaoTravada();
    if (trava) mostrarErroEncaixe(trava, "aviso");
    if (trava || ultimoResultado.naoEncaixadas.length > 0) {
      finalizarCarregamento("com-erro");
      return;
    }

    // A MESMA conta do painel, e do mesmo lugar: com bancada, o comprimento do PDF.
    // Ver "A MÍDIA QUE O TRABALHO CONSOME", em motores/encaixeMotor.js. Este
    // número vai para o recorde guardado e para a memória, então ele tem que
    // ser o mesmo que a pessoa leu na tela — senão o histórico conta uma
    // história e a faixa conta outra.
    const aproveitamento = aproveitamentoDaMidia(
      ultimoResultado.areaReal, larguraTecido,
      midiaConsumida(ultimoResultado.consumo, comprimentoBancada, ultimoResultado.posicoes)) * 100;

    // O encaixe inteiro fica guardado quando é o melhor já conseguido com
    // estas peças. Quando não é, a tela volta sozinha para o melhor — ver
    // logo abaixo, depois do resumo da busca.
    atualizarCarregamento({
      etapa: "Salvando",
      titulo: "Guardando o melhor resultado",
      detalhe: "Na próxima vez este mesmo trabalho poderá abrir mais rápido.",
      progresso: 96,
    });
    if (!(bordaMm > 0)) await encaixeApi.guardar({
      chave, assinatura, larguraTecido, espaco, comprimentoBancada,
      consumo: ultimoResultado.consumo,
      aproveitamento,
      // A ORDEM importa: as posições são gravadas por índice de linha, e é
      // esta lista que permite reencontrar a linha certa quando a tabela for
      // remontada noutra ordem (ver `traduzirIndicesDoGuardado`).
      pecas: pecasParaGuardar(pecasEncaixe),
      totalItens: itens.length,
      posicoes: posicoesParaGuardar(ultimoResultado),
      receita: ultimoResultado.receita,
    });

    const anotado = await encaixeApi.anotarNaMemoria({
      assinatura,
      // As medidas das peças e a folga, para o servidor gravar quanto o mesmo
      // trabalho gastaria PELO QUADRADO (ver servidor/encaixe-relatorio.js).
      medidas: pecasEncaixe
        .filter((peca) => peca.largura > 0 && peca.altura > 0 && peca.qtd > 0)
        .map((peca) => [peca.largura, peca.altura, peca.qtd]),
      espaco: folgaPedida(),
      receita: ultimoResultado.receita,
      placar: ultimoResultado.placar,
      larguraTecido,
      pecas: itens.length,
      consumo: ultimoResultado.consumo,
      aproveitamento,
      tentativas: ultimoResultado.tentativas,
      // O dado de treino da rede das receitas — ver a nota lá em cima de
      // `vetorTrabalho` e o cabeçalho de src/motores/encaixeRede.mjs.
      features: vetorTrabalho,
      // Em qual versão do vetor estas features foram calculadas. Vai daqui, de
      // quem calculou, e não do servidor: uma aba aberta desde antes de uma
      // atualização continua rodando o encaixe-rede.js que ela baixou, e o
      // carimbo tem que ser o dela. Ver `REDE_VERSAO_FEATURES`.
      featuresVersao: REDE_VERSAO_FEATURES,
      // Com contorno (borda) a silhueta não é a da modelagem: não se guarda.
      modelagens: bordaMm > 0 ? null : modelagensDoTrabalho(pecasNoEncaixe, passo),
      tempo: largas.length > 0 || itensDaBusca.length === 0 ? null : {
        pedidoMs, decorridoMs,
        curva: curvaDaBusca,
        formatos: pecasNoEncaixe.filter((p) => p.qtd > 0).length,
        interrompido: buscaInterrompida,
        comPartida: Boolean(partidaGuardada),
        nucleos: navigator.hardwareConcurrency || null,
      },
    });

    // Qual busca foi esta, para o relatório saber o que virou arquivo.
    if (anotado && anotado.historicoId) ultimoResultado.historicoId = anotado.historicoId;
    mostrarResumoDaBusca(ultimoResultado, aprendido, anotado, guardadoAntes);
    // O aviso do refeito também é do motor: vai para o console, com o resumo.
    if (avisoDoRefeito) console.info("[encaixe]", avisoDoRefeito);

    /*
     * A TELA FICA COM O MELHOR.
     *
     * A busca é sorteada: ela acha um encaixe muito bom numa rodada e pode não
     * chegar lá na seguinte. Antes, a rodada pior tomava a tela, e o bom só
     * voltava se a pessoa reparasse no aviso e clicasse num botão — na prática,
     * o melhor se perdia.
     *
     * Agora a troca é automática e no sentido certo: se este trabalho já tinha
     * um encaixe melhor guardado, é ele que fica na tela, e o que a procura de
     * agora deu aparece no texto. Nada é escondido, e nada de bom se perde por
     * distração.
     *
     * Isto vem DEPOIS de `guardarNaMemoria` e de `mostrarResumoDaBusca` de
     * propósito: as duas contam o que ESTA busca fez, e trocar o
     * `ultimoResultado` antes faria a memória aprender com o encaixe de ontem
     * e o resumo mentir sobre as tentativas de agora.
     */
    if (guardadoAntes && guardadoAntes.consumo < ultimoResultado.consumo - 0.05) {
      const consumoDaBusca = ultimoResultado.consumo;
      const resumoDaBusca = encaixeAndamento.textContent;
      const daBusca = ultimoResultado;
      const voltou = await usarEncaixeGuardado(guardadoAntes);
      if (voltou && voltou.sobreposto) {
        // O guardado não passou pela trava: trocar um encaixe que sai por um
        // que não sai não é "ficar com o melhor". A tela volta para o desta
        // procura, que já tinha passado, e o guardado fica de fora.
        limparErroEncaixe();
        guardarResultado(daBusca);
        renderResultado();
      } else if (voltou) {
        // Sem recado (pedido do dono, 2026-12-28): a metragem está no rodapé.
        encaixeAndamento.textContent = "";
        encaixeAndamento.classList.add("hidden");
        console.info("[encaixe]", `esta procura deu ${metrosNaTela(consumoDaBusca)} ·`, resumoDaBusca);
      } else if (traduzirIndicesDoGuardado(guardadoAntes.pecas, pecasEncaixe)) {
        // A tabela de peças mudou desde aquele encaixe: não dá para trazê-lo de
        // volta sozinho. Aí a oferta manual continua valendo.
        mostrarOfertaDoGuardado(guardadoAntes, consumoDaBusca);
      }
      // E quando nem a oferta serve — guardado de uma tabela que não é mais
      // esta, ou gravado antes de as peças irem para o banco na ordem — a tela
      // não ganha botão nenhum. Um botão que vai falhar ao ser apertado é pior
      // que a ausência dele; o resumo da busca já conta que existe um recorde.
    }

    finalizarCarregamento(pararBusca ? "interrompido" : "concluido");
  } catch (err) {
    console.error("Falha ao fazer o encaixe:", err);
    // Quebrou: antes de incomodar a pessoa, refaz UMA vez, pelo contorno de
    // novo e com os workers novos. Os velhos saem junto: um que quebrou no meio
    // da conta continuaria quebrado, e era isso que fazia o encaixe sair pela
    // caixa até fechar o programa. Pela caixa ele não é refeito: o encaixe sai
    // pelo contorno ou não sai, e aí a pessoa fica sabendo.
    if (!pararBusca && !depoisDaFalha) {
      derrubarPool();
      derrubarPoolPrepara();
      refazerDepoisDaFalha = "O encaixe deu erro no meio da conta e foi refeito do começo, pelo contorno";
      finalizarCarregamento("com-erro");
      return;
    }
    mostrarErroEncaixe(err && err.message
      ? `Não foi possível concluir o encaixe: ${err.message}`
      : "Não foi possível concluir o encaixe.");
    encaixeAndamento.textContent = "O cálculo foi encerrado. Ajuste as peças e tente novamente.";
    encaixeAndamento.classList.remove("hidden");
    finalizarCarregamento("com-erro");
  } finally {
    if (carregamentoAtivo) finalizarCarregamento(pararBusca ? "interrompido" : "com-erro");
    btnEncaixar.disabled = false;
    atualizarBotaoPrincipal();
    btnPararBusca.classList.add("hidden");
    // A segunda rodada depois do `finally`, e não dentro do `try`: ela começa
    // com a tela devolvida, como se a pessoa tivesse clicado de novo.
    rodadaMarcada = !!(refazer || refazerDepoisDaFalha);
    /*
     * A busca acabou e o risco está na tela: é a hora de começar a preparar as
     * artes sem fundo do PDF (ver "O FUNDO É TIRADO UMA VEZ", em
     * motores/exportarEncaixe.js). Depois, e não durante: os workers dela
     * disputariam os núcleos com a busca e o Optmizar ficaria mais lento.
     */
    if (!refazer && !refazerDepoisDaFalha && ultimoResultado) {
      adiantarArtesSemFundo(ultimoResultado.posicoes);
    }
    if (refazer) setTimeout(() => optmizar({ refeito: true, avisoDoRefeito: refazer, modo: modoDeEncaixe }), 0);
    if (refazerDepoisDaFalha) {
      setTimeout(() => optmizar({ modo: modoDeEncaixe, avisoDoRefeito: refazerDepoisDaFalha, depoisDaFalha: true }), 0);
    }
  }
}

/** Conta o que a busca fez e o quanto a memória já pesa. */
function mostrarResumoDaBusca(resultado, aprendido, anotado, guardadoAntes) {
  const partes = [
    `${resultado.tentativas} tentativas em ${formatarSegundos(resultado.decorridoMs)}`,
  ];
  if (resultado.ganhos && resultado.ganhos.length > 0) {
    partes.push(`melhorou ${resultado.ganhos.length}x durante a procura`);
  }
  if (resultado.receita) partes.push(`receita vencedora: ${resultado.receita}`);
  // A segunda fase (o sparrow, ver motores/encaixeEncolher.js): quanto o rolo
  // encolheu depois da busca, ou por que ela não rodou. O motivo aparece
  // porque queda calada para o caminho de sempre já escondeu defeito aqui.
  const encolhimento = resultado.encolhimento;
  if (encolhimento && encolhimento.depois < encolhimento.antes) {
    partes.push(`o rolo encolheu ${formatarCm(encolhimento.antes - encolhimento.depois)}`
      + ` depois da busca (de ${metrosNaTela(encolhimento.antes)})`);
  } else if (encolhimento && encolhimento.motivo) {
    partes.push(`sem encolher o rolo: ${encolhimento.motivo}`);
  }

  const visao = visaoDosPedidos(resultado);
  if (visao) partes.push(`${visao.legenda.length} pedidos no mesmo rolo`);

  const total = anotado ? anotado.encaixesDoTipo : (aprendido ? aprendido.encaixesDoTipo : 0);
  if (total > 0) partes.push(`memória: ${total} encaixe(s) deste tipo`);

  // O recorde comparado aqui é o deste trabalho exato, e não o do balde da
  // assinatura: o balde mistura quantidades, folgas e bancadas, e a diferença
  // percentual contra ele dizia coisas como "recorde do tipo segue em 0,80 m"
  // num trabalho que precisa de 2,40 m. Ver o `alvo` da busca.
  const recorde = guardadoAntes ? guardadoAntes.consumo : 0;
  if (recorde > 0) {
    const diferenca = ((recorde - resultado.consumo) / recorde) * 100;
    if (diferenca > 0.05) partes.push(`${formatarPorcento(diferenca)} melhor que o recorde deste trabalho`);
    else if (diferenca < -0.05) partes.push(`o melhor deste trabalho segue em ${metrosNaTela(recorde)}`);
    else partes.push("empatou com o melhor deste trabalho");
  }

  const conferencia = resultado.conferencia;
  if (conferencia && conferencia.estado === "ok") {
    partes.push(`conferido pela arte: ${conferencia.pares} pares vizinhos`
      + (Number.isFinite(conferencia.menorFolga)
        ? `, menor folga ${(conferencia.menorFolga * 10).toFixed(1).replace(".", ",")} mm` : ""));
  }

  /*
    FICA NO CONSOLE, NÃO NA TELA (desde 2026-10-21). Tentativas, receita,
    memória e conferência são números de quem cuida do motor — para o cliente
    eram ruído no topo da mesa. O resumo continua aqui para o diagnóstico.
  */
  console.info("[encaixe]", partes.join(" · "));
  encaixeAndamento.classList.add("hidden");
}

/**
 * Explica qual motor fez o encaixe e, quando os dois disputaram, quanto o
 * outro teria gasto. É o número que decide se vale trocar o modo na mão.
 */
function comoFoiEncaixado(r) {
  if (r.blocosDeCincoMetros) {
    return `Encaixe dividido em ${r.blocosDeCincoMetros.length} bloco(s) de 5 m; `
      + "cada bloco foi preenchido usando todas as peças pendentes.";
  }
  // O placar por motor vem em `consumo`; quem lê a frase está lendo metragem.
  // Ver `metrosNaTela`.
  const metros = (consumo) => metrosNaTela(consumo);
  const porMotor = r.melhorPorMotor || {};
  const modo = r.modoDeEncaixe || "auto";

  if (modo === "contorno") {
    return "Encaixe feito pelo contorno das peças.";
  }
  if (modo === "retangulo") {
    return "Encaixe feito pela caixa em volta de cada peça — o vazio ao redor do desenho "
      + "não é reaproveitado.";
  }

  const NOMES = {
    contorno: "pelo contorno",
    retangulo: "pela caixa em volta",
    faixas: "dividindo o rolo em faixas",
    // Sem esta linha, um encaixe vencido pelo motor de vãos cairia no `||
    // NOMES.retangulo` do fim e a tela diria "pela caixa em volta" — o nome de
    // outro encaixador. Agora que o de vãos ganha de verdade (ele vence três
    // dos quatro trabalhos da bancada), isso seria uma mentira frequente.
    vaos: "aproveitando os vãos entre as peças",
  };
  const disputaram = Object.entries(porMotor)
    .filter(([, consumo]) => consumo > 0)
    .sort((a, b) => a[1] - b[1]);

  // Tirado da receita vencedora ("contorno/dupla/...", "faixas/dupla/...") em
  // vez de uma bandeira por motor: com uma bandeira, cada encaixador novo
  // obrigaria a criar e manter mais uma.
  const motorVencedor = r.receita ? r.receita.split("/")[0] : (r.venceuContorno ? "contorno" : "retangulo");
  const oQueFoi = NOMES[motorVencedor] || NOMES.retangulo;
  if (disputaram.length < 2) return `Encaixe feito ${oQueFoi}.`;

  const conta = disputaram
    .map(([motor, consumo]) => `${NOMES[motor] || motor} ${metros(consumo)}`).join(", ");
  // A dica de trocar o modo à mão saiu junto com a escolha do modo, que a
  // tela não tem mais.
  return `Cada jeito de encaixar deu um resultado — ${conta} — e ficou o melhor deles, ${oQueFoi}.`;
}

/**
 * Mede o espaço horizontal realmente tomado pelo conjunto de peças.
 *
 * `x` já é a posição da peça dentro da largura total do tecido. A diferença
 * entre a ponta da peça mais à direita e o começo da mais à esquerda é a
 * largura que o encaixe ocupou; o que fica antes e depois são as sobras reais
 * dos dois lados.
 */
function medidasLateraisDoEncaixe(r) {
  const larguraTecido = Math.max(0, Number(r.larguraTecido) || 0);
  if (!larguraTecido || !Array.isArray(r.posicoes) || r.posicoes.length === 0) {
    return {
      larguraTecido,
      inicio: 0,
      fim: 0,
      larguraOcupada: 0,
      sobraEsquerda: 0,
      sobraDireita: larguraTecido,
      sobraTotal: larguraTecido,
      sobraCentralizada: larguraTecido / 2,
    };
  }

  const inicio = Math.max(0, Math.min(...r.posicoes.map((p) => Number(p.x) || 0)));
  const fim = Math.min(larguraTecido, Math.max(...r.posicoes.map((p) =>
    (Number(p.x) || 0) + (Number(p.largura) || 0))));
  const larguraOcupada = Math.max(0, fim - inicio);
  const sobraEsquerda = Math.max(0, inicio);
  const sobraDireita = Math.max(0, larguraTecido - fim);
  const sobraTotal = Math.max(0, sobraEsquerda + sobraDireita);

  return {
    larguraTecido,
    inicio,
    fim,
    larguraOcupada,
    sobraEsquerda,
    sobraDireita,
    sobraTotal,
    sobraCentralizada: sobraTotal / 2,
  };
}

function renderResultado() {
  const r = ultimoResultado;
  /*
   * A MÍDIA, E NÃO O CONSUMO.
   *
   * `consumo` é o que o motor minimiza: do zero ao pé da silhueta mais baixa.
   * Com bancada a mídia é o comprimento do PDF, a soma do que cada mesa ocupa.
   * Ver "A MÍDIA QUE O TRABALHO CONSOME", em motores/encaixeMotor.js.
   *
   * Sem bancada os dois são o mesmo número, e nada muda.
   */
  const midia = midiaConsumida(r.consumo, r.comprimentoBancada, r.posicoes);
  const areaTecido = (r.larguraTecido * midia) / 10000; // m²
  // A área das peças é sempre a da silhueta — o tecido que de fato vira peça.
  // Medir pela caixa em volta inflaria o número no modo retângulo, porque o
  // vazio ao redor da peça apareceria como aproveitado.
  const areaPecas = r.areaReal / 10000;
  const aproveitamento = aproveitamentoDaMidia(r.areaReal, r.larguraTecido, midia) * 100;
  const medidasLaterais = medidasLateraisDoEncaixe(r);
  const bancadas = bancadasDoResultado(r);
  // O mesmo aproveitamento, medido só na faixa em que as peças couberam.
  //
  // São dois números e os dois são verdade: o de cima divide pela largura
  // COMPRADA, este divide só pela faixa que as peças ocuparam. A diferença
  // entre eles é a tira lateral que ninguém usou — e ela não sai do primeiro,
  // nem deve: é tecido que foi pago. Este NÃO substitui o de cima; separa o
  // que é culpa do encaixe do que é culpa da largura do rolo.
  const areaFaixaUsada = (medidasLaterais.larguraOcupada * midia) / 10000;

  /*
   * QUANTO O CONTORNO POUPOU (pedido do dono, 2026-11-10): o mesmo trabalho
   * PELO QUADRADO — cada peça no retângulo inteiro dela, em fileiras, sempre
   * arredondado para cima — contra a metragem que a pessoa leu acima. A conta
   * é a mesma do relatório (ver motores/consumoNoQuadrado.mjs). Não mexe no
   * aproveitamento: é um segundo número, e verdadeiro.
   */
  const quadrado = quadradoParaComparar(consumoNoQuadrado(
    pecasEncaixe
      .filter((peca) => peca.largura > 0 && peca.altura > 0 && peca.qtd > 0)
      .map((peca) => [peca.largura, peca.altura, peca.qtd]),
    r.larguraTecido, r.folgaPedida), midia);
  const economia = quadrado != null && quadrado > midia && r.naoEncaixadas.length === 0
    ? { cm: quadrado - midia, porcento: ((quadrado - midia) / quadrado) * 100 }
    : null;
  const aproveitamentoNaFaixa = areaFaixaUsada > 0 ? (areaPecas / areaFaixaUsada) * 100 : 0;

  /*
   * A faixa de status leva os cinco números que a produção olha de relance —
   * os mesmos do painel web, na mesma ordem. Os outros cinco não sumiram: foram para
   * "Como este encaixe foi feito", onde se lê quando há dúvida, e não a cada
   * encaixe.
   */
  encaixeStats.innerHTML = `
    <div class="stat"><span class="stat-valor">${pecasEncaixe.length}</span><span class="stat-label">Arquivos</span></div>
    <div class="stat"><span class="stat-valor">${r.posicoes.length}</span><span class="stat-label">Peças</span></div>
    <div class="stat"><span class="stat-valor">${r.larguraTecido} cm</span><span class="stat-label">Mídia</span></div>
    <div class="stat"><span class="stat-valor">${formatarMetros(midia)}</span><span class="stat-label">Metragem</span></div>
    <div class="stat"><span class="stat-valor">${formatarPorcento(aproveitamento)}</span><span class="stat-label">Aproveitamento</span></div>
  `;

  if (encaixeNumeros) {
    encaixeNumeros.innerHTML = `
      <div class="stat stat-largura"><span class="stat-valor">${formatarCm(medidasLaterais.larguraOcupada)}</span><span class="stat-label">Largura ocupada</span></div>
      <div class="stat stat-sobra-lateral"><span class="stat-valor">${formatarCm(medidasLaterais.sobraTotal)}</span><span class="stat-label">Sobra lateral</span></div>
      <div class="stat stat-faixa"><span class="stat-valor">${formatarPorcento(aproveitamentoNaFaixa)}</span><span class="stat-label">Na faixa usada</span></div>
      <div class="stat"><span class="stat-valor">${formatarM2(areaPecas)}</span><span class="stat-label">Área das peças</span></div>
      <div class="stat"><span class="stat-valor">${formatarM2(areaTecido - areaPecas)}</span><span class="stat-label">Sobra de tecido</span></div>
      <div class="stat"><span class="stat-valor">${r.naoEncaixadas.length}</span><span class="stat-label">Fora do tecido</span></div>${
      economia ? `
      <div class="stat stat-economia"><span class="stat-valor">${formatarMetros(economia.cm)}</span><span class="stat-label">Economia × quadrado</span></div>` : ""}
    `;
  }

  // Em centímetro, que é a unidade que o campo do modal pergunta. Estava em
  // milímetro, de quando o campo também era — e ler "5 mm" de volta depois de
  // digitar "0,5" faz a pessoa conferir a conta em vez de confiar nela.
  const folga = r.folgaReal > 0
    ? `Folga entre peças: ${formatarNumero(r.folgaReal, 2)} cm` +
      (r.folgaReal > r.folgaPedida + 1e-6
        ? ` (pedi ${formatarNumero(r.folgaPedida, 2)} cm, mas nessa medida a grade do encaixe arredonda para cima — nunca para menos). `
        : ". ")
    : "";

  /*
   * O que a bancada acrescenta ao resumo: quantas mesas o trabalho vira, o
   * maior corte (a medida que precisa caber na mesa) e — o que faltava — DE
   * ONDE VEM A METRAGEM.
   *
   * A metragem é o comprimento do PDF: a soma do que cada mesa ocupa, a mesma
   * conta de `midiaConsumida`. Dita aqui para que "3,40 m" na faixa bata com o
   * arquivo que a pessoa abre.
   */
  const porBlocos = r.blocosDeCincoMetros && r.blocosDeCincoMetros.length > 0
    ? `${r.blocosDeCincoMetros.length} bloco(s) de 5 m, com meta de 95% por bloco. ` : "";
  const porBancada = bancadas.length > 1
    ? `O rolo sai em ${bancadas.length} bancadas, cortadas em `
      + `${cortesEntreBancadas(bancadas).map((c) => formatarCm(c)).join(", ")} — `
      + `a maior tem ${formatarCm(Math.max(...bancadas.map((b) => b.fundo - b.topo)))}. `
      + `A metragem é o comprimento do PDF, a soma das ${bancadas.length} páginas: `
      + `${formatarMetros(midia)}. `
    : "";

  /*
   * O resumo em texto ("na largura as peças ocupam X dos Y...") morava dentro
   * do "Como este encaixe foi feito", que saiu da tela. O cálculo continua
   * aqui, e o elemento pode não existir: quem lê o número é a faixa de baixo,
   * e quem quiser a conta inteira tem a conferência da bancada.
   */
  if (encaixeResumo) encaixeResumo.textContent = porBlocos + porBancada +
    `Na largura, as peças ocupam ${formatarCm(medidasLaterais.larguraOcupada)} ` +
    `dos ${formatarCm(medidasLaterais.larguraTecido)} do tecido; sobram ` +
    `${formatarCm(medidasLaterais.sobraEsquerda)} à esquerda e ` +
    `${formatarCm(medidasLaterais.sobraDireita)} à direita. ` + folga +
    `Aproveitamento = tecido que vira peça (${formatarM2(areaPecas)}) dividido pelo tecido gasto ` +
    `(${formatarCm(r.larguraTecido)} × ${formatarMetros(midia)} = ${formatarM2(areaTecido)}). ` +
    comoFoiEncaixado(r);

  if (r.naoEncaixadas.length > 0) {
    const nomes = [...new Set(r.naoEncaixadas.map((i) => i.nome))].join(", ");
    // Com bancada há duas razões diferentes para uma peça ficar de fora, e elas
    // pedem coisas opostas de quem lê: larga demais para o tecido, ou comprida
    // demais para a bancada. Dizer "use um tecido mais largo" para quem
    // esbarrou no comprimento da mesa manda a pessoa para o lado errado.
    const bancada = Number(encaixeComprimentoInput && encaixeComprimentoInput.value) || 0;
    const naoCabeNaBancada = bancada > 0 && r.naoEncaixadas.some(
      (i) => Math.min(i.largura, i.altura) > bancada);
    encaixeSobras.textContent = naoCabeNaBancada
      ? `${r.naoEncaixadas.length} peça(s) não couberam: ${nomes}. `
        + `Há peça mais comprida que a bancada de ${bancada} cm — nenhuma bancada comporta ela. `
        + `Aumente a bancada, ou deixe o campo vazio para o rolo correr sem corte.`
      : `${r.naoEncaixadas.length} peça(s) não couberam na largura de ${r.larguraTecido} cm: ${nomes}. `
        + `Reduza a medida dessas peças, libere o giro ou use um tecido mais largo.`;
    encaixeSobras.classList.remove("hidden");
  } else if (r.largas && r.largas.length > 0) {
    // A peça entrou, e o aviso diz quanto dela passa da mídia — ver
    // `assentarAsLargas`. Uma linha por medida: dez cópias da mesma peça são
    // um aviso só.
    const porMedida = new Map();
    r.largas.forEach(({ nome, largura }) => {
      const chave = `${nome}|${largura}`;
      const atual = porMedida.get(chave) || { nome, largura, copias: 0 };
      atual.copias += 1;
      porMedida.set(chave, atual);
    });
    const linhas = [...porMedida.values()].map(({ nome, largura, copias }) =>
      `${nome}${copias > 1 ? ` (${copias} cópias)` : ""} tem ${formatarCm(largura)}, `
      + `${formatarCm(largura - r.larguraTecido)} a mais`);
    encaixeSobras.textContent = `Atenção: ${linhas.join("; ")} que a mídia de ${formatarCm(r.larguraTecido)}. `
      + `${r.largas.length === 1 ? "Ela ficou" : "Elas ficaram"} no fim do rolo, centralizada${r.largas.length === 1 ? "" : "s"}: `
      + `o que passa sai metade de cada lado e a impressora corta. Confira antes de imprimir.`;
    encaixeSobras.classList.remove("hidden");
  } else {
    encaixeSobras.classList.add("hidden");
  }

  encaixeResultado.classList.remove("hidden");
  redesenharEncaixe();
}

// ==================== DESENHO ====================

/**
 * Monta o PDF em tamanho real. Cada peça manda a arte ORIGINAL uma vez por
 * rotação usada, com o giro ao lado; o servidor gira os pixels (ou o desenho,
 * quando a arte é PDF) e posiciona na página (ver encaixe-pdf.js).
 *
 * O giro continua sendo feito na arte, e não com uma rotação dentro do PDF:
 * é ali que um sinal trocado passa despercebido até alguém imprimir 12 metros
 * de tecido com as peças de cabeça para baixo. Só mudou de lado — o canvas
 * da tela mudava a cor e a borda da arte (ver exportarEncaixe.js).
 */
/*
 * ===========================================================================
 * ONDE SALVAR: PERGUNTA-SE ANTES, NÃO DEPOIS
 * ===========================================================================
 *
 * Exportar era `<a download>`: o arquivo caía onde o navegador quisesse, sem
 * perguntar e sem dizer. No aplicativo instalado é pior — a janela do Tauri não
 * tem barra de downloads, e o arquivo simplesmente sumia.
 *
 * Agora a primeira coisa que acontece ao escolher um formato é a caixa de
 * "salvar como": a pessoa escolhe a pasta e o nome, e SÓ ENTÃO o arquivo é
 * gerado. Quem exporta um encaixe está mandando para uma pasta de trabalho
 * combinada, não para "Downloads" — e desistir no meio não custa os vinte
 * segundos de montagem de um PDF que ninguém vai querer.
 *
 * `showSaveFilePicker` é a caixa do próprio WebView (o Tauri aqui não tem
 * plugin de diálogo: ver src-tauri/Cargo.toml). Onde ela não existe — navegador
 * antigo, ou uma janela sem permissão para abri-la — a exportação volta a ser
 * download, que é a entrega de sempre. É por isso que ela é chamada ANTES de
 * qualquer `await`: a caixa só abre enquanto o clique ainda é recente.
 */
/**
 * A caixa do Windows, pelo programa instalado. `undefined` quando não há como
 * abri-la (navegador, casca antiga); `null` quando a pessoa desistiu.
 */
const pedirACasca = async (comando, dados) => {
  const casca = window.__TAURI_INTERNALS__;
  return casca ? casca.invoke(comando, dados).catch(() => undefined) : undefined;
};

/** Onde salvar o PDF: `caminho` quando quem grava é o servidor (ver "O PDF VAI DIRETO", em encaixe-pdf.js). */
async function escolherOndeSalvarPdf(nomeSugerido) {
  if (window.__TAURI_INTERNALS__) {
    const caminho = await pedirACasca("escolher_onde_salvar", { nome: nomeSugerido });
    if (caminho === null) return null;
    if (caminho) return { nome: caminho.split(/[\\/]/).pop(), caminho };
  }
  return escolherOndeSalvar(nomeSugerido, "PDF em tamanho real", "application/pdf");
}

function escolherOndeSalvar(nomeSugerido, descricao, tipo) {
  const extensao = nomeSugerido.slice(nomeSugerido.lastIndexOf("."));

  if (!window.showSaveFilePicker) return perguntarNomeEBaixar(nomeSugerido);

  return window.showSaveFilePicker({
    suggestedName: nomeSugerido,
    types: [{ description: descricao, accept: { [tipo]: [extensao] } }],
  }).then(
    (arquivo) => ({
      nome: arquivo.name,
      /* O corpo pode ser um cano (o PDF, que escorre do servidor) ou um blob
         pronto (o PNG, que sai do canvas aqui mesmo). */
      async gravar(corpo) {
        const cano = await arquivo.createWritable();
        if (corpo instanceof ReadableStream) await corpo.pipeTo(cano);
        else { await cano.write(corpo); await cano.close(); }
      },
    }),
    (erro) => {
      // Desistir na caixa é uma resposta, não um defeito: devolve `null` e a
      // exportação para por aqui, calada.
      if (erro && erro.name === "AbortError") return null;
      console.warn("[encaixe] a caixa de salvar não abriu; vai como download:", erro);
      return perguntarNomeEBaixar(nomeSugerido);
    },
  );
}

/*
 * SEM A CAIXA DO SISTEMA, O NOME É PERGUNTADO AQUI (pedido do dono,
 * 2026-11-18: "não consigo colocar o nome nos encaixes, mesmo exportando
 * apenas 1, sem bancada"). Com bancada o nome sempre foi perguntado
 * (`escolherPastaDeSaida`); sem bancada a única chance de dar nome era a caixa
 * de "salvar como" — e onde ela não abre (a janela do app instalado, ou o
 * navegador que recusa por o clique já ter "esfriado") o arquivo caía em
 * Downloads como "encaixe-1,23m.pdf", sem ninguém escolher. E é esse nome que
 * vira o trabalho na Reposição. Agora vai para Downloads com o nome digitado.
 */
async function perguntarNomeEBaixar(nomeSugerido) {
  const ponto = nomeSugerido.lastIndexOf(".");
  const extensao = ponto > 0 ? nomeSugerido.slice(ponto) : "";
  const nome = await uiPergunta({
    titulo: "Nome do arquivo",
    kicker: "EXPORTAR",
    texto: "O arquivo será gravado na pasta de downloads com este nome.",
    confirmar: "Salvar",
    valor: extensao ? nomeSugerido.slice(0, ponto) : nomeSugerido,
    exemplo: "nome do trabalho",
  });
  if (!nome) return null;
  // Fora o que o Windows não aceita, e sem a extensão que a pessoa possa ter
  // escrito: ela é posta de volta no fim.
  const semExtensao = extensao && nome.toLowerCase().endsWith(extensao.toLowerCase())
    ? nome.slice(0, -extensao.length)
    : nome;
  const base = semExtensao.replace(/[\\/:*?"<>|]/g, "-").trim();
  if (!base) return null;
  return destinoDeDownload(base + extensao);
}

/** O plano B: o arquivo inteiro na memória e o download de sempre. */
function destinoDeDownload(nome) {
  return {
    nome,
    async gravar(corpo) {
      const blob = corpo instanceof ReadableStream
        ? await new Response(corpo).blob()
        : corpo;
      const endereco = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = endereco;
      link.download = nome;
      link.click();
      URL.revokeObjectURL(endereco);
    },
  };
}

/*
 * ===========================================================================
 * GUARDAR PARA A REPOSIÇÃO
 * ===========================================================================
 *
 * Todo encaixe EXPORTADO vira um trabalho na aba Reposição: o nome do arquivo
 * que saiu, o tecido, a metragem, uma miniatura do risco e cada peça com a
 * arte, a medida, a quantidade e o giro. Quando uma peça sair errada, é lá que
 * ela é escolhida e volta para o Encaixe — sem montar o trabalho do zero.
 *
 * Roda DEPOIS de o arquivo sair, e nunca atrapalha a exportação: se falhar,
 * fica no console, e o PDF já está na pasta. Exportar o mesmo risco de novo
 * (o PNG e depois o PDF) não guarda duas vezes.
 */
let resultadoGuardadoParaReposicao = null;

async function guardarParaReposicao(r, nomeDoArquivo) {
  if (!r || r === resultadoGuardadoParaReposicao) return;
  resultadoGuardadoParaReposicao = r;
  try {
    // Só as peças que foram para o risco: a linha zerada não é deste trabalho.
    const usadas = new Set(r.posicoes.map((p) => p.item && p.item.indice));
    const pecas = pecasEncaixe
      .map((peca, indice) => ({ peca, indice }))
      .filter(({ peca, indice }) => (Number(peca.qtd) || 0) > 0 && usadas.has(indice));
    if (pecas.length === 0) return;

    // A miniatura do risco: pequena, só para reconhecer o trabalho na lista.
    let miniatura = null;
    try {
      const tela = document.createElement("canvas");
      desenharEncaixe(tela, r, { escala: Math.min(2, 320 / Math.max(1, r.larguraTecido)), comLegenda: false });
      miniatura = tela.toDataURL("image/jpeg", 0.7);
    } catch { /* sem miniatura, o trabalho entra assim mesmo */ }

    const area = Number(r.areaReal) || 0;
    const resposta = await fetch("/api/reposicao/trabalhos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: String(nomeDoArquivo || "").replace(/\.(pdf|png)$/i, ""),
        // A busca que deu este risco: o relatório do encaixe conta por ela.
        historicoId: r.historicoId || null,
        larguraTecido: r.larguraTecido,
        consumoCm: r.consumo,
        aproveitamento: r.larguraTecido > 0 && r.consumo > 0 ? (area / (r.larguraTecido * r.consumo)) * 100 : null,
        folga: r.folgaPedida,
        miniatura,
        // A medida DE PÉ, como a arte guardada, e o giro à parte: guardar a
        // medida girada sem o giro fazia a peça voltar achatada no PDF (ver
        // `giroPelaProporcao`).
        pecas: pecas.map(({ peca }) => ({
          nome: peca.nome,
          largura: pecaSemGiro(peca).largura,
          altura: pecaSemGiro(peca).altura,
          // Sem o giro do sentido único: ele é ajuste do Optmizar, e não da
          // peça. Na volta, quem o põe de novo é o modal (`aplicarSentido`).
          rotacaoBase: (rotacaoBaseDe(peca) - (Number(peca.giroDoSentido) || 0) + 360) % 360,
          qtd: peca.qtd,
          giro: peca.giro,
          pedido: temVariosPedidos(pecasEncaixe) ? pedidoDe(peca) : null,
          sigla: peca.sigla || null,
          miniatura: peca.miniatura || null,
        })),
      }),
    });
    if (!resposta.ok) throw new Error(`o servidor respondeu ${resposta.status}`);
    const { pecas: ids } = await resposta.json();

    // As artes, uma por vez: juntas, num pedido só, passariam de centenas de MB.
    // A ORIGINAL quando é imagem (com o fundo que tinha, como a Galeria guarda:
    // o recorte é refeito na volta) ou PDF; senão, o desenho que o encaixe usou.
    for (let i = 0; i < pecas.length; i++) {
      const { peca } = pecas[i];
      const original = peca.arquivoOriginal;
      // PDF vai o próprio PDF: a prévia (`src`) é do tamanho da tela, e era ela
      // que voltava da Reposição sem qualidade (ver `abrirArteGuardada`).
      const arte = peca.pdfOriginal instanceof Blob
        ? peca.pdfOriginal
        : original instanceof Blob && /^image\//.test(original.type)
          ? original
          : await fetch(peca.src).then((resp) => resp.blob());
      await fetch(`/api/reposicao/pecas/${ids[i]}/arte`, {
        method: "PUT",
        headers: { "Content-Type": arte.type || "application/octet-stream" },
        body: arte,
      });
    }
  } catch (erro) {
    console.warn("[reposição] o trabalho não foi guardado:", erro);
  }
}

/*
 * O ARQUIVO SALVO NÃO VAI MAIS PARA A BARRA DA BANCADA: o modal do Exportar já
 * diz onde ele ficou ("Salvo em …"), e a linha da bancada é das tentativas.
 * Fica no console, para o diagnóstico.
 */
function avisarQueSalvou(nome) {
  console.info("[encaixe] salvo:", nome);
}

/**
 * Uma pasta e um nome, para o encaixe que sai em vários arquivos.
 *
 * A pasta é pedida ANTES de tudo, no mesmo clique que abriu o menu: a caixa
 * do sistema só abre enquanto o clique da pessoa ainda "vale", e qualquer
 * espera antes dela (inclusive a nossa própria caixa de perguntar o nome)
 * gasta essa permissão. Por isso a ordem é pasta → nome, e não o contrário.
 *
 * Sem `showDirectoryPicker` (navegador antigo), cada arquivo cai na pasta de
 * downloads. Continuam sendo arquivos separados, que é o que importa; só não
 * dá para escolher onde.
 */
async function escolherPastaDeSaida(quantos, tipo = "PDF") {
  let pasta = null;
  // No PDF do programa instalado, a pasta é a do Windows e quem grava é o servidor.
  let caminho;
  if (tipo === "PDF" && window.__TAURI_INTERNALS__) {
    caminho = await pedirACasca("escolher_pasta");
    if (caminho === null) return null;
  }
  if (!caminho && window.showDirectoryPicker) {
    try {
      pasta = await window.showDirectoryPicker({ id: "encaixe-pdf", mode: "readwrite" });
    } catch {
      return null; // desistiu na caixa do sistema
    }
  }

  const nome = await uiPergunta({
    titulo: "Nome dos arquivos",
    kicker: "EXPORTAR EM TAMANHO REAL",
    texto: `O rolo sai em ${quantos} bancadas, e cada uma vira um ${tipo} separado. `
      + `Eles serão gravados como "nome-bancada-01.${tipo.toLowerCase()}", "nome-bancada-02.${tipo.toLowerCase()}", e assim por diante`
      + `${caminho || pasta ? ` na pasta ${caminho || pasta.name}` : " na pasta de downloads"}.`,
    confirmar: "Gerar os arquivos",
    valor: `encaixe-${new Date().toISOString().slice(0, 10)}`,
    exemplo: "nome do trabalho",
  });
  if (!nome) return null;

  // O nome vem digitado e vira nome de arquivo: fora o que o Windows não
  // aceita, e sem o ".pdf" que a pessoa possa ter escrito (ele é acrescentado
  // depois do número da bancada).
  const base = nome.replace(/\.(pdf|plt|dxf)$/i, "").replace(/[\\/:*?"<>|]/g, "-").trim();
  if (!base) return null;

  return {
    base,
    onde: caminho || (pasta ? pasta.name : "a pasta de downloads"),
    caminhoDe: (arquivo) => (caminho ? `${caminho.replace(/[\\/]+$/, "")}\\${arquivo}` : undefined),
    async criar(arquivo) {
      if (!pasta) return destinoDeDownload(arquivo);
      const alvo = await pasta.getFileHandle(arquivo, { create: true });
      return {
        nome: arquivo,
        async gravar(corpo) {
          const cano = await alvo.createWritable();
          if (corpo instanceof ReadableStream) await corpo.pipeTo(cano);
          else { await cano.write(corpo); await cano.close(); }
        },
      };
    },
  };
}

/*
 * A SESSÃO DAS ARTES NO SERVIDOR LOCAL, uma por tela aberta: as artes enviadas
 * numa exportação servem para a seguinte. `enviadasNaSessao` lembra QUAL arte
 * (o próprio Blob) foi mandada em cada chave — trocou a arte da peça, o Blob é
 * outro e ela sobe de novo.
 */
const sessaoDasArtes = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
const enviadasNaSessao = new Map();

/*
 * ===========================================================================
 * O ANDAMENTO DO EXPORTAR
 * ===========================================================================
 *
 * O modal que fica na frente enquanto o PDF sai (pedido do dono, 2026-10-27).
 * Antes, o único sinal era o rótulo do botão — "Montando PDF…" parado por
 * minutos num trabalho grande —, e o cliente achava que tinha travado.
 *
 * O NÚMERO É DE VERDADE, etapa por etapa:
 *
 *   preparar   as artes lidas do disco da tela (rápido);
 *   enviar     os BYTES das artes que já subiram ao servidor local;
 *   montar     as PEÇAS que o servidor já pôs no PDF (ver `/pdf-andamento`,
 *              em servidor/encaixe-pdf.js);
 *   gravar     os BYTES do arquivo que já chegaram ao disco.
 *
 * O total junta as etapas com pesos fixos (`PESO_DA_ETAPA`), medidos pelo que
 * cada uma costuma tomar do tempo. Com bancada, montar e gravar se repetem por
 * arquivo, e o total anda por arquivo.
 */
const modalExportar = document.getElementById("modal-exportar");
const exportarCaixa = modalExportar ? modalExportar.querySelector(".modal-exportar") : null;
const exportarTitulo = document.getElementById("exportar-titulo");
const exportarSubtitulo = document.getElementById("exportar-subtitulo");
const exportarPorCento = document.getElementById("exportar-por-cento");
const exportarBarra = document.getElementById("exportar-barra-cheia");
const exportarDetalhe = document.getElementById("exportar-detalhe");
const exportarAviso = document.getElementById("exportar-aviso");
const exportarTempo = document.getElementById("exportar-tempo");
const btnExportarFechar = document.getElementById("btn-exportar-fechar");
const btnExportarCancelar = document.getElementById("btn-exportar-cancelar");
const btnExportarPasta = document.getElementById("btn-exportar-pasta");
const exportarEtapaMontar = document.getElementById("exportar-etapa-montar");
/** O que cancela a ripagem em curso, e o que ela gravou por último. */
let cancelarRipagem = null;
let ultimoRipado = "";

/** O pedido de esperar, como vem na tela: o fim e o erro escrevem por cima. */
const avisoOriginal = exportarAviso ? exportarAviso.innerHTML : "";
const ETAPAS = ["preparar", "enviar", "montar", "gravar"];
const PESO_DA_ETAPA = { preparar: 0.04, enviar: 0.24, montar: 0.57, gravar: 0.15 };

const mb = (bytes) => (bytes / 1048576).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function criarAndamentoDoExportar(quantosArquivos, ripando = false) {
  let relogio = null;
  const comeco = Date.now();

  /*
   * ETAPA POR ETAPA (pedido do dono, 2026-10-27).
   *
   * O número de verdade chega aos pulos — num trabalho pequeno, ler, enviar e
   * montar acontecem no mesmo instante, e o modal saltava de 0 para três
   * etapas prontas. Agora há duas contas: `alvo`, o que o trabalho JÁ FEZ, e
   * `mostrado`, o que a tela mostra. A tela anda atrás do alvo, uma etapa de
   * cada vez — a seguinte só começa a encher quando a anterior chegou a 100% —
   * e cada etapa leva pelo menos `MINIMO_DA_ETAPA_MS` para encher. Nunca passa
   * na frente do que foi feito: o 100% da tela é sempre um 100% de verdade.
   *
   * Com bancada, montar e gravar contam todos os arquivos juntos.
   */
  const MINIMO_DA_ETAPA_MS = 450;
  const alvo = Object.fromEntries(ETAPAS.map((e) => [e, 0]));
  const mostrado = Object.fromEntries(ETAPAS.map((e) => [e, 0]));
  const detalheDa = Object.fromEntries(ETAPAS.map((e) => [e, ""]));
  let quadro = 0;
  let antes = 0;
  let aoTerminar = null;

  const desenhar = () => {
    const atual = ETAPAS.find((e) => mostrado[e] < 1) || null;
    const indice = atual ? ETAPAS.indexOf(atual) : ETAPAS.length;
    for (const li of modalExportar.querySelectorAll("[data-etapa]")) {
      const i = ETAPAS.indexOf(li.dataset.etapa);
      li.dataset.estado = i < indice ? "feita" : i === indice ? "ativa" : "pendente";
      const numero = li.querySelector(".exportar-etapa-pc");
      if (numero) numero.textContent = i < indice ? "100%" : i === indice ? `${Math.floor(mostrado[li.dataset.etapa] * 100)}%` : "";
    }
    const total = ETAPAS.reduce((soma, e) => soma + PESO_DA_ETAPA[e] * mostrado[e], 0) * 100;
    // Com tudo pronto é 100, e não a soma: 0,04 + 0,24 + 0,57 + 0,15 dá
    // 0,9999999999999999 em ponto flutuante, e o floor parava a tela em 99.
    const inteiro = atual ? Math.min(99, Math.floor(total)) : 100;
    exportarPorCento.textContent = String(inteiro);
    exportarBarra.style.width = `${atual ? Math.min(99, total) : 100}%`;
    exportarBarra.parentElement.setAttribute("aria-valuenow", String(inteiro));
    if (atual && detalheDa[atual]) exportarDetalhe.textContent = detalheDa[atual];
    return atual;
  };
  const andar = (agora) => {
    const dt = antes ? Math.min(100, agora - antes) : 16;
    antes = agora;
    const atual = ETAPAS.find((e) => mostrado[e] < 1);
    if (atual && mostrado[atual] < alvo[atual]) {
      const falta = alvo[atual] - mostrado[atual];
      // No mínimo o ritmo de uma etapa inteira em MINIMO_DA_ETAPA_MS; com
      // muita diferença, corre mais para alcançar.
      const passo = Math.max(dt / MINIMO_DA_ETAPA_MS, falta * dt / 220);
      mostrado[atual] = Math.min(alvo[atual], mostrado[atual] + passo);
    }
    const ainda = desenhar();
    if (!ainda && aoTerminar) {
      const fim = aoTerminar;
      aoTerminar = null;
      quadro = 0;
      fim();
      return;
    }
    quadro = requestAnimationFrame(andar);
  };
  const passar = (etapa, fracao, detalhe, arquivo = 0) => {
    const porArquivo = etapa === "montar" || etapa === "gravar";
    const daEtapa = Math.min(1, Math.max(0, porArquivo ? (arquivo + fracao) / quantosArquivos : fracao));
    // Chegar numa etapa quer dizer que as de antes acabaram.
    for (const e of ETAPAS.slice(0, ETAPAS.indexOf(etapa))) alvo[e] = 1;
    alvo[etapa] = Math.max(alvo[etapa], daEtapa);
    detalheDa[etapa] = detalhe;
    if (!quadro) quadro = requestAnimationFrame(andar);
  };
  const parar = () => {
    if (quadro) cancelAnimationFrame(quadro);
    quadro = 0;
  };
  const deArquivo = (arquivo) => (quantosArquivos > 1 ? ` · arquivo ${arquivo + 1} de ${quantosArquivos}` : "");

  return {
    abrir() {
      delete exportarCaixa.dataset.fim;
      exportarTitulo.textContent = ripando ? "Ripando" : "Gerando o PDF";
      exportarSubtitulo.textContent = quantosArquivos > 1
        ? `${quantosArquivos} arquivos, um por bancada, em tamanho real`
        : ripando ? "Em tamanho real, com o perfil de cor escolhido" : "Em tamanho real, com as artes originais";
      exportarEtapaMontar.textContent = ripando ? "Separando as cores" : "Montando o PDF";
      btnExportarCancelar.classList.add("hidden");
      btnExportarPasta.classList.add("hidden");
      if (exportarAviso) {
        exportarAviso.innerHTML = avisoOriginal;
        exportarAviso.classList.remove("hidden");
      }
      btnExportarFechar.classList.add("hidden");
      exportarDetalhe.textContent = "Lendo as artes das peças…";
      passar("preparar", 0, "Lendo as artes das peças…");
      modalExportar.classList.remove("hidden", "saindo");
      document.body.classList.add("modal-aberto");
      const tique = () => {
        const s = Math.floor((Date.now() - comeco) / 1000);
        exportarTempo.textContent = `Tempo: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      };
      tique();
      relogio = setInterval(tique, 1000);
    },
    lendo(lidas, total) {
      passar("preparar", total ? lidas / total : 1, `Lendo a arte ${lidas} de ${total}`);
    },
    /** Nenhuma arte precisou subir: já estavam no servidor desde a exportação anterior. */
    jaEnviadas(quantas) {
      passar("enviar", 1, `As ${quantas} arte${quantas === 1 ? " já estava" : "s já estavam"} prontas da exportação anterior`);
    },
    preparado(quantas) {
      passar("preparar", 1, `${quantas} arte${quantas === 1 ? "" : "s"} lida${quantas === 1 ? "" : "s"}`);
    },
    enviando(arte, artes, bytes, totalBytes) {
      passar("enviar", totalBytes > 0 ? bytes / totalBytes : arte / artes,
        `Enviando a arte ${Math.min(arte + 1, artes)} de ${artes} · ${mb(bytes)} de ${mb(totalBytes)} MB`);
    },
    pdf(andamento, arquivo) {
      if (andamento.fase === "montando") {
        const feitas = andamento.feitas || 0;
        const total = andamento.total || 1;
        // Abrir as artes é quase tudo no PDF e pouco na ripagem, que conta por `parte`.
        const abrir = ripando ? 0.15 : 0.9;
        if (andamento.preparando && andamento.parte === undefined) {
          passar("montar", feitas / total * abrir, `Preparando a arte ${Math.min(feitas + 1, total)} de ${total}${deArquivo(arquivo)}`, arquivo);
        } else if (ripando) {
          const parte = andamento.preparando ? 0 : andamento.parte || 0;
          passar("montar", abrir + (1 - abrir) * parte,
            `${andamento.preparando ? "Preparando a folha" : `Separando as cores · ${Math.floor(parte * 100)}%`}${deArquivo(arquivo)}`, arquivo);
        } else {
          passar("montar", abrir, `Colocando as peças no PDF${deArquivo(arquivo)}`, arquivo);
        }
      } else if (andamento.fase === "conferindo") {
        passar("montar", 1, `Conferindo a metragem do plano${deArquivo(arquivo)}…`, arquivo);
      } else if (andamento.fase === "gravando") {
        const fracao = andamento.totalBytes ? andamento.bytes / andamento.totalBytes : 0;
        passar("gravar", fracao, andamento.totalBytes
          ? `${mb(andamento.bytes)} de ${mb(andamento.totalBytes)} MB gravados${deArquivo(arquivo)}`
          : `${mb(andamento.bytes)} MB gravados${deArquivo(arquivo)}`, arquivo);
      }
    },
    /** `avisos` é o que o motor quer que a pessoa saiba antes de imprimir. */
    pronto(onde, avisos = []) {
      btnExportarCancelar.classList.add("hidden");
      // O arquivo já está gravado; a tela termina de passar as etapas que
      // faltam e só então diz que acabou.
      for (const e of ETAPAS) alvo[e] = 1;
      detalheDa.gravar = detalheDa.gravar || "Gravando o arquivo…";
      // A barra tem `transition: width 0.3s`: espera ela chegar ao fim antes
      // de trocar o título, senão o "pronto" aparece com a barra ainda enchendo.
      aoTerminar = () => setTimeout(() => this.terminou(onde, avisos), 350);
      if (!quadro) quadro = requestAnimationFrame(andar);
    },
    terminou(onde, avisos) {
      clearInterval(relogio);
      exportarCaixa.dataset.fim = "ok";
      exportarTitulo.textContent = ripando ? "Pronto para imprimir" : "PDF pronto";
      exportarSubtitulo.textContent = ripando ? "O arquivo da impressora foi gerado" : "Em tamanho real, com as artes originais";
      exportarDetalhe.textContent = `Salvo em ${onde}`;
      if (exportarAviso) {
        exportarAviso.classList.toggle("hidden", avisos.length === 0);
        exportarAviso.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#circle-alert" /></svg>'
          + `<span><b>Antes de imprimir:</b> ${avisos.map(escapeHtml).join("; ")}.</span>`;
      }
      btnExportarPasta.classList.toggle("hidden", !ripando);
      btnExportarFechar.classList.remove("hidden");
      btnExportarFechar.focus();
    },
    falhou(mensagem) {
      parar();
      aoTerminar = null;
      clearInterval(relogio);
      exportarCaixa.dataset.fim = "erro";
      exportarTitulo.textContent = ripando ? "A ripagem não saiu" : "O PDF não saiu";
      btnExportarCancelar.classList.add("hidden");
      exportarSubtitulo.textContent = "Nada foi gravado pela metade de propósito";
      exportarDetalhe.textContent = mensagem;
      if (exportarAviso) {
        exportarAviso.classList.remove("hidden");
        exportarAviso.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="icones.svg#circle-alert" /></svg>'
          + "<span><b>Deu errado.</b> Feche e tente exportar de novo. Se repetir, fale com o suporte.</span>";
      }
      btnExportarFechar.classList.remove("hidden");
      btnExportarFechar.focus();
    },
    /** Quem desistiu na caixa do sistema nem chegou a ver o modal. */
    fechar() {
      parar();
      clearInterval(relogio);
      modalExportar.classList.add("hidden");
      document.body.classList.remove("modal-aberto");
    },
  };
}

if (btnExportarCancelar) {
  escopo.ouvir(btnExportarCancelar, "click", () => {
    if (!cancelarRipagem) return;
    btnExportarCancelar.classList.add("hidden");
    exportarDetalhe.textContent = "Cancelando…";
    cancelarRipagem();
  });
  escopo.ouvir(btnExportarPasta, "click", () => { encaixeApi.abrirRipados(ultimoRipado).catch(() => {}); });
}
if (btnExportarFechar) {
  escopo.ouvir(btnExportarFechar, "click", () => {
    modalExportar.classList.add("hidden");
    document.body.classList.remove("modal-aberto");
    btnExportar.focus();
  });
}

/**
 * O PDF em tamanho real.
 *
 * O trabalho aqui é mandar as artes: o ORIGINAL de cada peça, uma vez por
 * peça, de pé (ver `prepararArtes`), e o giro de cada posição junto com ela.
 * O servidor embute a arte uma vez e a põe em cada lugar com o giro na matriz
 * da página (ver "O GIRO É DA PÁGINA, NÃO DOS PIXELS", em
 * servidor/encaixe-pdf.js). Um sinal trocado ali imprimiria 12 metros de
 * tecido com as peças de cabeça para baixo — e é por isso que a bancada
 * (`conferir-cor-e-vetor.mjs`) desenha o PDF e confere onde cada giro caiu.
 *
 * ---------------------------------------------------------------------------
 * COM BANCADA, UM ARQUIVO POR BANCADA — E NÃO UM ARQUIVO COM VÁRIAS PÁGINAS
 * ---------------------------------------------------------------------------
 *
 * Um rolo de 50 m com bancada de 500 cm vira dez pedaços, e cada pedaço é um
 * trabalho separado na produção: vai para uma mesa, numa hora, muitas vezes
 * para uma impressora diferente. Num PDF de dez páginas isso obriga quem
 * imprime a escolher a página certa toda vez, e o erro que isso produz —
 * imprimir a página errada — só aparece com o tecido já gasto.
 *
 * Então cada bancada sai no próprio arquivo, numerado. As artes sobem UMA vez
 * (são as mesmas nos dez) e o servidor as guarda até o último pedido: é o que
 * o `manterSessao` diz a ele.
 *
 * Sem bancada, nada disso acontece: é um rolo só, um arquivo só, e a caixa de
 * salvar do sistema como sempre foi.
 */
/**
 * PARA RIPAR: o nome, que vira o do arquivo na pasta dos ripados, e a chance de
 * desistir quando o encaixe é mais largo que a máquina. O arquivo não passa
 * pela tela (ver `encaixeApi.rip`), por isso não há caixa de salvar.
 */
async function prepararRipagem(r, sugestao, quantos) {
  const saida = useSaidaDoRip.getState();
  if (!saida.catalogo) await saida.carregar();
  const { catalogo, erro } = useSaidaDoRip.getState();
  const { nome: padrao, modo: id, icc, ajustes } = padraoAtual(useSaidaDoRip.getState());
  const modo = catalogo && catalogo.modos.find((m) => m.id === id);
  if (!modo) {
    await uiAlert(catalogo ? "Escolha a saída do RIP, ao lado do Exportar." : erro || "O motor do RIP não respondeu. Feche e abra o Optmize.");
    return null;
  }
  if (modo.extensao === "prt" && r.larguraTecido * 10 > modo.larguraMm) {
    const cm = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    const seguir = await uiConfirm(`O encaixe tem ${cm(r.larguraTecido)} cm de largura e a saída "${modo.nome}" imprime até ${cm(modo.larguraMm / 10)} cm. `
      + "O que passar disso não sai. Ripar assim mesmo?");
    if (!seguir) return null;
  }
  const nome = await uiPergunta({
    titulo: "Nome do arquivo",
    kicker: "RIPAR",
    texto: `${padrao}: ${modo.nome}. ${quantos > 1 ? `São ${quantos} bancadas, um arquivo para cada. ` : ""}Vai para a pasta ${catalogo.pasta}.`,
    confirmar: "Ripar",
    valor: sugestao,
    exemplo: "nome do trabalho",
  });
  const base = nome && nome.replace(/\.(prt|tiff?)$/i, "").replace(/[\\/:*?"<>|]/g, "-").trim();
  return base ? { base, onde: catalogo.pasta, rip: { modo: modo.id, icc, ajustes } } : null;
}

const baixarEncaixeEmPdf = () => tirarEncaixe(false);
const riparEncaixe = () => tirarEncaixe(true);

/** O risco em PLT ou DXF, do contorno exato de cada molde. Um arquivo por bancada. */
async function exportarRisco(formato) {
  const r = ultimoResultado;
  if (!r || r.posicoes.length === 0 || recusouPorTrava()) return;
  const bancadas = bancadasDoResultado(r);
  const riscos = bancadas.length > 1
    ? bancadas.map((b) => montarRisco(r.posicoes.filter((p) => (p.bancada || 0) === b.numero), r.larguraTecido, b.fundo - b.topo, b.topo))
    : [montarRisco(r.posicoes, r.larguraTecido, r.consumo)];
  const cruzam = riscos.reduce((soma, x) => soma + cruzamentosDoRisco(x).length, 0);
  if (cruzam && !await uiConfirm(`${cruzam === 1 ? "Um par de peças se cruza" : `${cruzam} pares de peças se cruzam`} no contorno exato. `
    + "Aumente o espaço entre as peças e refaça o risco. Exportar assim mesmo?")) return;
  try {
    if (riscos.length === 1) {
      const enfesto = enfestos.get(areaAtiva);
      const saida = await escolherOndeSalvar(`${enfesto ? nomeDoEnfesto(enfesto).replace(/ · /g, " - ").replace(/[\\/:*?"<>|]/g, "-") : "risco"}-${(r.consumo / 100).toFixed(2).replace(".", ",")}m.${formato}`,
        formato === "plt" ? "PLT para o plotter" : "DXF para a mesa de corte", "application/octet-stream");
      if (saida) await saida.gravar(arquivoDoRisco(riscos[0], formato));
      return;
    }
    const saida = await escolherPastaDeSaida(riscos.length, formato.toUpperCase());
    if (!saida) return;
    for (let i = 0; i < riscos.length; i++) {
      const destino = await saida.criar(`${saida.base}-bancada-${String(i + 1).padStart(2, "0")}.${formato}`);
      await destino.gravar(arquivoDoRisco(riscos[i], formato));
    }
  } catch (err) {
    console.error("[encaixe] falhou ao exportar o risco:", err);
    mostrarErroEncaixe(`Não consegui exportar o risco: ${err.message}`);
  }
}

async function tirarEncaixe(ripando) {
  const r = ultimoResultado;
  if (!r || r.posicoes.length === 0) return;
  // O PDF é a saída que mais interessa travar: é ele que vai para a impressora.
  if (recusouPorTrava()) return;

  const metros = (cm) => (cm / 100).toFixed(2).replace(".", ",");
  const nome = `encaixe-${metros(r.consumo)}m`;
  const bancadas = bancadasDoResultado(r);
  const emPedacos = bancadas.length > 1;

  /*
   * QUANTO DA CAIXA CADA METRO DESTE ENCAIXE VALE, para o relatório da
   * empresa (ver `midiaPelaCaixa`). Vai como razão, e não em metros, porque
   * com bancada saem vários PDFs e cada um desconta só o seu pedaço: o
   * servidor multiplica a metragem de cada arquivo por ela, e a soma dos
   * arquivos fecha com a caixa do trabalho inteiro.
   */
  const midia = midiaConsumida(r.consumo, r.comprimentoBancada, r.posicoes);
  const caixa = midiaPelaCaixa(r);
  const razaoCaixa = caixa != null && midia > 0 ? Math.max(1, caixa / midia) : null;

  /*
   * PRIMEIRO onde, depois o quê. A caixa do sistema é a primeira coisa que
   * acontece — antes de qualquer `await`, senão ela já não abre (ver
   * `escolherOndeSalvar`) — e desistir nela não custa os vinte segundos de
   * montagem de um PDF que ninguém ia querer.
   */
  const saida = ripando ? await prepararRipagem(r, nome, bancadas.length) : emPedacos
    ? await escolherPastaDeSaida(bancadas.length)
    : await escolherOndeSalvarPdf(`${nome}.pdf`);
  if (!saida) return;

  // O andamento vai no modal (ver "O ANDAMENTO DO EXPORTAR"); o botão só
  // trava, para ninguém pedir um segundo PDF por cima do primeiro.
  travarSaidas(true);
  if (!ripando) btnExportarRotulo.textContent = "Exportando…";
  const andamento = criarAndamentoDoExportar(Math.max(1, bancadas.length), ripando);
  andamento.abrir();
  await new Promise((pronto) => setTimeout(pronto, 20));

  try {
    const artes = await prepararArtes(r.posicoes, (lidas, total) => andamento.lendo(lidas, total));
    andamento.preparado(artes.size);

    // Cada arte sobe sozinha, em binário. Mandá-las dentro do JSON em base64
    // engordava tudo em um terço e derrubava o servidor com arte de verdade.
    // Sobem UMA vez por peça, mesmo que ela apareça em quatro giros e saiam dez
    // arquivos: o giro vai em cada posição (ver `chaveDaArte`).
    //
    // E sobem UMA vez por sessão: a mesma arte que já está no servidor desde a
    // exportação anterior não sobe de novo (ver "EXPORTAR DE NOVO NÃO REFAZ",
    // em servidor/encaixe-pdf.js). A sessão é da tela, e não do clique.
    const sessao = sessaoDasArtes;
    const noServidor = await encaixeApi.artesDaSessao(sessao);
    let enviados = 0;
    let subiram = 0;
    let bytesProntos = 0;
    const bytesTotais = [...artes.values()].reduce((soma, { arte }) => soma + (arte.size || 0), 0);
    andamento.enviando(0, artes.size, 0, bytesTotais);
    for (const [chave, { arte, recorte, peca }] of artes) {
      if (noServidor.has(chave) && enviadasNaSessao.get(chave) === arte) {
        enviados++;
        bytesProntos += arte.size || 0;
        andamento.enviando(enviados, artes.size, Math.min(bytesTotais, bytesProntos), bytesTotais);
        continue;
      }
      const contar = (bytes) => andamento.enviando(enviados, artes.size,
        Math.min(bytesTotais, bytesProntos + bytes), bytesTotais);
      // O original vai como está; o que o servidor não abre (formato que ele
      // não conhece, PDF quebrado) vai desenhado, que é o caminho antigo.
      let usouReserva = false;
      if (!(await encaixeApi.mandarArte(sessao, chave, arte, contar))) {
        const desenhada = await arteDesenhadaDaPeca(peca);
        if (!(await encaixeApi.mandarArte(sessao, chave, desenhada))) {
          throw new Error(`o servidor não conseguiu abrir a arte "${peca.nome || chave}".`);
        }
        usouReserva = true;
      }
      // O RECORTE (alfa da remoção de fundo) acompanha a arte original, na chave
      // `<chave>.__recorte` — o servidor o vira /SMask e a cor fica dele. A
      // reserva desenhada já vem recortada e colorida, então dispensa o recorte.
      if (recorte && !usouReserva) {
        await encaixeApi.mandarArte(sessao, `${chave}.__recorte`, recorte);
      }
      enviadasNaSessao.set(chave, arte);
      subiram++;
      enviados++;
      bytesProntos += arte.size || 0;
      andamento.enviando(enviados, artes.size, Math.min(bytesTotais, bytesProntos), bytesTotais);
    }
    if (subiram === 0 && artes.size > 0) andamento.jaEnviadas(artes.size);

    /*
     * O CONTORNO EM VOLTA DAS PEÇAS (ver motores/bordaDaPeca.js): a faixa preta
     * de cada peça vai em VETOR, dentro do próprio pedido (`bordas`), uma vez
     * por arte. O servidor a desenha como caminho na caixa inteira e põe a arte
     * original por cima, encolhida a borda de cada lado (ver "A BORDA DA PEÇA",
     * em servidor/encaixe-pdf.js).
     */
    const bordas = {};
    for (const p of r.posicoes) {
      if (!(p.item.bordaCm > 0) || !p.item.imgSemBorda) continue;
      const chaveBorda = `${chaveDaArte(p.item)}.__borda${p.item.bordaMm}`;
      if (!bordas[chaveBorda]) {
        bordas[chaveBorda] = contornoVetorialDaBorda(p.item);
        await respirarNaTela();
      }
    }

    // `recorte` diz ao servidor que esta arte tem fundo removido nESTE export.
    // Sem a marca, um recorte antigo guardado na sessão seria aplicado de novo
    // mesmo com a remoção de fundo já desligada.
    const imagens = [...artes.entries()].map(([chave, dados]) => ({ chave, recorte: !!dados.recorte }));
    const visao = visaoDosPedidos(r);
    const indiceDa = new Map(r.posicoes.map((p, i) => [p, i]));
    const daPeca = (p, deslocamento) => ({
      chave: chaveDaArte(p.item),
      // O giro total da peça: o servidor o aplica na matriz da página.
      giro: giroDaPosicao(p),
      x: p.x,
      y: p.y - deslocamento,
      largura: p.largura,
      altura: p.altura,
      // O contorno em volta da peça, em cm, e a imagem da faixa (ver acima).
      ...(p.item.bordaCm > 0 && p.item.imgSemBorda
        ? { borda: p.item.bordaCm, bordaCor: p.item.bordaCor, bordaChave: `${chaveDaArte(p.item)}.__borda${p.item.bordaMm}` }
        : {}),
      // A bancada vai junto: é ela que vira página no servidor
      // (`paginasDoEncaixe`, em encaixe-pdf.js).
      bancada: p.bancada || 0,
      marca: visao ? marcaParaOPdf(visao.marcas[indiceDa.get(p)], deslocamento) : undefined,
    });

    if (ripando) {
      const partes = emPedacos ? bancadas : [{ topo: 0, fundo: r.consumo }];
      const avisos = new Set();
      for (let i = 0; i < partes.length; i++) {
        const { numero, topo, fundo } = partes[i];
        const daParte = emPedacos ? r.posicoes.filter((p) => (p.bancada || 0) === numero) : r.posicoes;
        const feito = await encaixeApi.rip({
          sessao,
          larguraTecido: r.larguraTecido,
          consumo: fundo - topo,
          nome: emPedacos ? `${saida.base}-bancada-${String(i + 1).padStart(2, "0")}` : saida.base,
          imagens,
          bordas,
          razaoCaixa,
          posicoes: daParte.map((p) => ({ ...daPeca(p, topo), bancada: 0 })),
          manterSessao: true,
          ...saida.rip,
        }, (a) => {
          // Cobrada a metragem, não há mais o que cancelar.
          if (a.fase === "conferindo") btnExportarCancelar.classList.add("hidden");
          andamento.pdf(a, i);
        }, (cancelar) => {
          cancelarRipagem = cancelar;
          btnExportarCancelar.classList.remove("hidden");
        });
        feito.avisos.forEach((a) => avisos.add(a));
        ultimoRipado = feito.arquivo;
      }
      andamento.pronto(partes.length > 1 ? `${partes.length} arquivos em ${saida.onde}` : `${saida.onde}\\${ultimoRipado}`, [...avisos]);
      avisarSemSigla(visao);
      void guardarParaReposicao(r, saida.base);
      return;
    }

    if (!emPedacos) {
      // O PDF escorre do servidor direto para o arquivo escolhido: ele não
      // passa inteiro pela memória do navegador em nenhum momento.
      const cano = await encaixeApi.pdf({
        sessao,
        larguraTecido: r.larguraTecido,
        consumo: r.consumo,
        nome,
        imagens,
        bordas,
        razaoCaixa,
        posicoes: r.posicoes.map((p) => daPeca(p, 0)),
        // As artes ficam para a próxima exportação (ver `sessaoDasArtes`).
        manterSessao: true,
        salvarEm: saida.caminho,
      }, (a) => andamento.pdf(a, 0));
      if (cano) await saida.gravar(cano);
      andamento.pronto(saida.caminho || saida.nome);
      avisarQueSalvou(saida.nome);
      avisarSemSigla(visao);
      void guardarParaReposicao(r, saida.nome);
      return;
    }

    for (let i = 0; i < bancadas.length; i++) {
      const faixa = bancadas[i];
      const arquivo = `${saida.base}-bancada-${String(i + 1).padStart(2, "0")}.pdf`;

      /*
       * Cada arquivo recebe só as peças da sua bancada, e o `y` delas passa a
       * contar do começo dela — o servidor monta uma página que vai de zero ao
       * comprimento desta bancada, e não do rolo inteiro.
       */
      const posicoes = r.posicoes
        .filter((p) => (p.bancada || 0) === faixa.numero)
        .map((p) => ({ ...daPeca(p, faixa.topo), bancada: 0 }));

      const cano = await encaixeApi.pdf({
        sessao,
        larguraTecido: r.larguraTecido,
        consumo: faixa.fundo - faixa.topo,
        nome: arquivo.replace(/\.pdf$/i, ""),
        imagens,
        bordas,
        razaoCaixa,
        posicoes,
        // As artes ficam no servidor para os outros arquivos e para a próxima
        // exportação (ver `sessaoDasArtes`).
        manterSessao: true,
        salvarEm: saida.caminhoDe(arquivo),
      }, (a) => andamento.pdf(a, i));

      if (cano) await (await saida.criar(arquivo)).gravar(cano);
    }

    andamento.pronto(`${bancadas.length} arquivos em ${saida.onde}`);
    avisarQueSalvou(`${bancadas.length} arquivos em ${saida.onde}`);
    avisarSemSigla(visao);
    void guardarParaReposicao(r, saida.base);

  } catch (err) {
    // O recado amigável não pode ser o fim da linha: erro de programa aqui
    // (função que não existe, resposta fora do formato) sairia disfarçado de
    // "arte ruim" e ninguém acharia.
    if (err.cancelado) { andamento.fechar(); return; }
    console.error(`[encaixe] falhou ao ${ripando ? "ripar" : "gerar o PDF"}:`, err);
    andamento.falhou(err.message);
    mostrarErroEncaixe(`Não consegui ${ripando ? "ripar" : "gerar o PDF"}: ${err.message}`);
  } finally {
    cancelarRipagem = null;
    travarSaidas(!!producaoTravada());
    btnExportarRotulo.textContent = ROTULO_EXPORTAR;
  }
}

/*
 * AS SAÍDAS SÃO O PDF EM TAMANHO REAL (2026-10-19) E O ARQUIVO DA IMPRESSORA
 * (2026-12-28). As duas são feitas pelo motor, das artes originais.
 *
 * Havia também o PNG e o "Imprimir" do navegador, num menu. Os dois saíam do
 * DESENHO DA TELA — prévia reduzida, cor convertida pelo navegador — e não da
 * arte original, e a produção os usava como se fossem a arte. O PDF é o único
 * caminho que leva a arte do jeito que ela chegou.
 */
escopo.ouvir(btnExportar, "click", () => {
  const formato = document.getElementById("risco-formato").value;
  if (formato !== "pdf" && ultimoResultado?.posicoes.every((p) => p.item.molde)) void exportarRisco(formato);
  else void baixarEncaixeEmPdf();
});
if (btnRipar) escopo.ouvir(btnRipar, "click", riparEncaixe);

/*
 * ---------------------------------------------------------------------------
 * A MESA VAZIA
 * ---------------------------------------------------------------------------
 *
 * Desenha o rolo de tecido enquanto não há risco nenhum — ver o cabeçalho de
 * `desenharMidiaVazia`, em `motores/desenhoDoEncaixe.js`, para o porquê de ele
 * sumir na ponta em vez de terminar.
 *
 * Sai fora quando o risco está na tela: ali a camada está escondida pelo CSS,
 * e desenhar num canvas que ninguém vê é trabalho jogado fora — o pai tem
 * `clientWidth` zero, e o desenho sairia errado se um dia a camada voltasse
 * sem redesenho.
 */
function redesenharMesaVazia() {
  if (!encaixeCanvasVazio) return;
  if (!encaixeResultado.classList.contains("hidden")) return;
  const larguraTecido = Number(encaixeLarguraInput.value) || 0;
  if (larguraTecido > 0 && encaixeCanvasVazio.parentElement.clientHeight > 40 && folhasNaMesa.length) arrumarFolhas(larguraTecido);
  else {
    comprimentoDasFolhas = 0;
    prenderCamera(); // tirou o último arquivo com a mesa longe: volta para os 5 m
  }
  pintarMesaVazia();
}

/** Só o tecido, a grade e as réguas, com a câmera de agora; os quadrados andam junto. */
function pintarMesaVazia() {
  if (!encaixeCanvasVazio || !encaixeResultado.classList.contains("hidden")) return;
  encaixeFolhas?.style.setProperty("--camera", `${camera.x}px ${camera.y}px`);
  atualizarBarrasDaMesa();
  desenharMidiaVazia(encaixeCanvasVazio, {
    larguraTecido: Number(encaixeLarguraInput.value) || 0,
    comprimento: folhasNaMesa.length ? Infinity : MESA_VAZIA_CM,
    zoom: zoomDoRisco,
    camera,
  });
}

/*
 * O ROLO NÃO SEGUE O CAMPO DA LARGURA ENQUANTO SE DIGITA.
 *
 * Aqui havia um `ouvir(encaixeLarguraInput, "input", ...)`: a faixa engordava
 * e emagrecia a cada tecla. Parecia útil e não era. Trocar 160 por 320 passa
 * por "3", "32" e só então "320" — o rolo ia a três centímetros de largura,
 * depois a trinta e dois, e só no fim ao número certo. Três redesenhos, dois
 * deles de um rolo que ninguém pediu, piscando embaixo do cartão.
 *
 * Saiu em 2026-09-21, a pedido. Quem redesenha agora é o Optmizar (ver
 * `encaixarAgora`), o primeiro quadro da tela e o redimensionamento da
 * janela — momentos em que a medida já está inteira.
 */

/*
 * REDESENHA O QUE ESTIVER NA TELA DO ENCAIXE.
 *
 * Mesa vazia ou risco pronto: quem decide é o estado, não quem chama. Os dois
 * dependem do TAMANHO da caixa que os contém, então todo momento em que esse
 * tamanho pode ter mudado passa por aqui — a janela redimensionada e a
 * chegada à tela do Encaixe (ver `navegar`).
 */
function redesenharEncaixe() {
  if (!ultimoResultado || encaixeResultado.classList.contains("hidden")) {
    redesenharMesaVazia();
    return;
  }
  vistaDoRisco = desenharEncaixe(encaixeCanvas, ultimoResultado,
    { escala: null, comLegenda: true, zoom: zoomDoRisco, selecao: selecaoNoRisco, pedidos: visaoDosPedidos(ultimoResultado), camera });
  atualizarBarrasDaMesa();
}

// Redesenha ao mudar o tamanho da janela para o encaixe continuar cabendo.
let redimensionarTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(redimensionarTimer);
  // A espera é a mesma para os dois: é o mesmo gesto de arrastar a janela.
  redimensionarTimer = setTimeout(redesenharEncaixe, 150);
});
// A mesa também pode mudar de tamanho sem a janela mudar (as barras em volta
// dela aparecem e somem). Durante a busca quem desenha é a prévia dela.
if (encaixeResultado?.parentElement && typeof ResizeObserver === "function") {
  const olhoNaMesa = new ResizeObserver(() => {
    clearTimeout(redimensionarTimer);
    redimensionarTimer = setTimeout(() => { if (!carregamentoAtivo || tipoDoCarregamento === "arquivos") redesenharEncaixe(); }, 60);
  });
  olhoNaMesa.observe(encaixeResultado.parentElement);
}
// E ao trocar de tema: o canvas não acompanha o CSS sozinho (ver `coresDaTela`).
escopo.ouvir(window, "optmize:tema", () => redesenharEncaixe());

renderPecasEncaixe();

/*
 * O PRIMEIRO DESENHO DO ROLO.
 *
 * Vai num `requestAnimationFrame` porque a medida do rolo sai do TAMANHO da
 * caixa que o contém, e neste ponto o navegador ainda não fez a conta: o
 * controlador roda quando o React monta a tela, antes do primeiro quadro, e
 * ali `clientWidth` e `clientHeight` ainda são zero. Desenhar agora daria um
 * canvas de tamanho nenhum, e nada na tela acusaria — só a mesa continuaria
 * preta, como antes.
 *
 * `requestAnimationFrame` espera exatamente o que falta: o quadro em que o
 * espaço já foi repartido.
 */
requestAnimationFrame(redesenharMesaVazia);
// ==================== SELEÇÃO POR ÁREA NO RISCO ====================

/**
 * Arrastar uma caixa sobre o risco pega as peças daquela área.
 *
 * O giro é do arquivo, não da cópia: virar uma peça vira todas as cópias dela,
 * e é assim que a produção pensa — "essa manga pode deitar". Só que achar a
 * peça certa na lista da esquerda, num trabalho com dezenas de arquivos, é o
 * caminho longo. Olhando o risco dá para VER quais estão atravessadas; a
 * seleção por área é o atalho de lá para cá.
 *
 * O que a caixa seleciona são cópias posicionadas; o que ela marca são os
 * ARQUIVOS dessas cópias, porque é neles que o giro mora. Selecionar uma cópia
 * de "manga x8" marca a manga inteira.
 *
 * Mudar o giro obriga a encaixar de novo — o encaixe é consequência do giro, e
 * não dá para girar uma peça já assentada sem refazer a conta. Por isso o
 * botão diz "Aplicar e encaixar".
 */

const selecaoNoRisco = new Set();
let vistaDoRisco = null; // { px, regua, deitado, larguraTecido } do desenho na tela

const btnZoomMenos = document.getElementById("btn-zoom-menos");
const btnZoomMais = document.getElementById("btn-zoom-mais");
const btnZoomAjustar = document.getElementById("btn-zoom-ajustar");

function mostrarZoom() {
  const valor = document.getElementById("zoom-valor");
  if (valor) valor.textContent = `${Math.round(zoomDoRisco * 100)}%`;
}

/** Onde o canto do tecido descansa: logo depois das réguas, que são da mesa. */
function cantoDaMesa() { return { x: REGUA_DA_MESA, y: REGUA_DA_MESA }; }

function riscoNaTela() {
  return !!ultimoResultado && !encaixeResultado.classList.contains("hidden");
}

/** Muda o zoom mantendo no lugar o ponto da tela dado (sem ele, o meio da mesa). */
function mexerNoZoom(fator, ponto) {
  if (carregamentoAtivo) return;
  const antes = zoomDoRisco;
  zoomDoRisco = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomDoRisco * fator));
  if (zoomDoRisco === antes) return;
  mostrarZoom();

  const lugar = mesaInteira.getBoundingClientRect();
  const x = ponto ? ponto.x - lugar.left : lugar.width / 2;
  const y = ponto ? ponto.y - lugar.top : lugar.height / 2;
  const cresceu = zoomDoRisco / antes;
  camera = { x: x - (x - camera.x) * cresceu, y: y - (y - camera.y) * cresceu };

  encaixeFolhas?.classList.add("no-zoom"); // os quadrados acompanham na hora, sem deslizar
  prenderCamera();
  redesenharEncaixe();
  requestAnimationFrame(() => encaixeFolhas?.classList.remove("no-zoom"));
}

/** O zoom de 100% no começo do rolo. Não redesenha. */
function voltarAVista() {
  zoomDoRisco = 1;
  camera = cantoDaMesa();
  mostrarZoom();
}

/** O tamanho do conteúdo na tela. */
function tamanhoDaMesa() {
  const larguraTecido = Number(encaixeLarguraInput.value) || 0;
  const noRisco = riscoNaTela();
  const tecido = noRisco ? ultimoResultado.larguraTecido : larguraTecido;
  const comprimento = noRisco ? ultimoResultado.consumo : comprimentoDasFolhas || MESA_VAZIA_CM;
  const px = tecido > 0 ? escalaDaMesa(mesaInteira.clientHeight, tecido) * zoomDoRisco : 1;
  return { w: comprimento * px, h: tecido * px };
}

/**
 * Segura a câmera. Com trabalho na mesa ela anda livre, e um pedaço dele sempre
 * fica à vista. A mesa vazia para nas pontas dos 5 m, sem sobra depois do fim.
 * À esquerda nada passa do 0 da régua, nem arrastando nem no zoom (pedido do
 * dono, 2026-12-28): antes do começo do rolo não há o que ver.
 */
function prenderCamera() {
  const vazia = !riscoNaTela() && !folhasNaMesa.length;
  const { w, h } = tamanhoDaMesa();
  const prender = (v, tamanho, vista) => {
    const [de, ate] = vazia
      ? [Math.min(REGUA_DA_MESA, vista - tamanho), Math.max(REGUA_DA_MESA, vista - tamanho)]
      : [Math.min(80, tamanho) - tamanho, vista - 80];
    return Math.min(ate, Math.max(de, v));
  };
  camera = { x: Math.min(REGUA_DA_MESA, prender(camera.x, w, mesaInteira.clientWidth)), y: prender(camera.y, h, mesaInteira.clientHeight) };
}

let quadroDaCamera = 0;
function moverCamera(x, y) {
  if (carregamentoAtivo) return;
  camera = { x, y };
  prenderCamera();
  if (quadroDaCamera) return;
  quadroDaCamera = requestAnimationFrame(() => {
    quadroDaCamera = 0;
    if (riscoNaTela()) redesenharEncaixe(); else pintarMesaVazia();
  });
}

/*
 * AS BARRAS DE ROLAGEM DA MESA. O trilho vai do conteúdo até onde a pessoa já
 * levou a mesa; com tudo à vista, fica só o trilho.
 *
 * Na de baixo, com trabalho na mesa, o tecido continua depois dele: o trilho vai
 * até onde a câmera chega (`prenderCamera`), e a barra não some ao encostar na
 * esquerda.
 */
function trilhos() {
  const { w, h } = tamanhoDaMesa();
  const trilho = (v, tamanho, vista) => {
    const de = Math.min(0, -v);
    const total = Math.max(tamanho, -v + vista) - de;
    return { de, total, vista };
  };
  const vazia = !riscoNaTela() && !folhasNaMesa.length;
  const ateOnde = vazia ? w : w - Math.min(80, w) + mesaInteira.clientWidth;
  return { x: trilho(camera.x, ateOnde, mesaInteira.clientWidth), y: trilho(camera.y, h, mesaInteira.clientHeight) };
}

function atualizarBarrasDaMesa() {
  const t = trilhos();
  for (const eixo of ["x", "y"]) {
    const barra = mesaInteira.parentElement.querySelector(`.mesa-barra[data-eixo="${eixo}"]`);
    if (!barra) continue;
    const { de, total, vista } = t[eixo];
    barra.classList.toggle("cheia", total <= vista + 2);
    barra.style.setProperty("--de", `${((-camera[eixo] - de) / total) * 100}%`);
    barra.style.setProperty("--tamanho", `${(vista / total) * 100}%`);
  }
}

/**
 * Os pedidos do risco que está na tela, guardados no próprio resultado: a
 * conta do lugar da sigla passa por todas as células de cada peça, e o risco é
 * redesenhado a cada zoom. A chave muda quando um pedido ou uma sigla muda.
 */
function visaoDosPedidos(r) {
  if (!r) return null;
  // O nome e a quantidade entram na chave: a sigla automática sai do nome de agora.
  const chave = pecasEncaixe.map((p) => `${pedidoDe(p)}/${p.sigla || ""}/${p.nome}/${p.qtd}`).join("|");
  if (!r._pedidos || r._pedidos.chave !== chave) {
    r._pedidos = { chave, valor: marcasDoRisco(r, pecasEncaixe) };
  }
  return r._pedidos.valor;
}

/** Peça estreita demais para a sigla sai sem ela; a pessoa precisa saber quais. */
function avisarSemSigla(visao) {
  if (!visao || visao.semSigla.length === 0) return;
  const lista = visao.semSigla.slice(0, 8).join(", ") + (visao.semSigla.length > 8 ? "…" : "");
  mostrarErroEncaixe(`${visao.semSigla.length} peça(s) saíram sem a sigla do pedido — não cabia `
    + `dentro delas: ${lista}. Separe essas pela tela.`, "aviso");
}

function redesenharRisco() {
  if (riscoNaTela()) redesenharEncaixe();
}

/*
 * AQUI FICAVA A BARRA DA SELEÇÃO: "1 peça", o giro, "Aplicar e encaixar" e
 * "Limpar", em cima do risco, a cada clique numa peça. Saiu em 2026-10-27, a
 * pedido — o clique só destaca a peça, e o giro se muda na lista.
 */

function limparSelecaoDoRisco({ redesenhar = true } = {}) {
  if (selecaoNoRisco.size === 0) return;
  selecaoNoRisco.clear();
  if (redesenhar) redesenharRisco();
}

/** As peças que a caixa (em centímetros de tecido) encosta. */
function pecasNaArea(area) {
  const escolhidas = new Set();
  for (const p of ultimoResultado.posicoes) {
    const cruza = p.x < area.x2 && p.x + p.largura > area.x1 &&
                  p.y < area.y2 && p.y + p.altura > area.y1;
    if (cruza) escolhidas.add(p.item.indice);
  }
  return escolhidas;
}

escopo.ouvir(encaixeCanvas, "pointerdown", (evento) => {
  if (evento.button !== 0 || !ultimoResultado || !vistaDoRisco) return;

  const caixaDoRisco = encaixeCanvas.getBoundingClientRect();
  const wrap = encaixeCanvas.parentElement;
  const caixaDoWrap = wrap.getBoundingClientRect();
  // O canto da janela do risco quando o clique começou (ver "A JANELA DO
  // RISCO", em desenhoDoEncaixe.js). Rolar no meio do arrasto muda a janela, e
  // cada ponta do arrasto é medida com a janela do seu momento.
  const origemNaPartida = { ...(vistaDoRisco.origem || { x: 0, y: 0 }) };

  const partida = { x: evento.clientX, y: evento.clientY };
  let chegada = partida;

  // A marcação é um retângulo por cima, e não um redesenho do canvas: o risco
  // de um rolo grande custa caro demais para refazer a cada movimento do mouse.
  const marca = document.createElement("div");
  marca.className = "pointer-events-none absolute z-20 rounded-[3px] border-2 border-ambar bg-[var(--accent-soft)]";
  wrap.appendChild(marca);

  const desenharMarca = () => {
    marca.style.left = `${Math.min(partida.x, chegada.x) - caixaDoWrap.left + wrap.scrollLeft}px`;
    marca.style.top = `${Math.min(partida.y, chegada.y) - caixaDoWrap.top + wrap.scrollTop}px`;
    marca.style.width = `${Math.abs(chegada.x - partida.x)}px`;
    marca.style.height = `${Math.abs(chegada.y - partida.y)}px`;
  };
  desenharMarca();

  const aoMover = (e) => { chegada = { x: e.clientX, y: e.clientY }; desenharMarca(); };

  const aoSoltar = (e) => {
    window.removeEventListener("pointermove", aoMover);
    window.removeEventListener("pointerup", aoSoltar);
    marca.remove();

    /*
     * De pixel na tela para centímetro de tecido.
     *
     * Em pé: X é a largura (descontada a régua da esquerda) e Y o comprimento.
     * Deitado, os eixos trocam e a largura ainda vira ao contrário — o giro é
     * anti-horário, então o começo da largura fica embaixo.
     */
    const { px, regua, deitado, larguraTecido } = vistaDoRisco;
    // O pixel do canvas mais o canto da janela é o pixel do risco inteiro.
    const emCm = (clientX, clientY, origem) => {
      const cx = clientX - caixaDoRisco.left + origem.x;
      const cy = clientY - caixaDoRisco.top + origem.y;
      return deitado
        ? { x: larguraTecido - cy / px, y: cx / px }
        : { x: (cx - regua) / px, y: cy / px };
    };

    const a = emCm(partida.x, partida.y, origemNaPartida);
    const b = emCm(e.clientX, e.clientY, vistaDoRisco.origem || { x: 0, y: 0 });
    const arrastou = Math.abs(e.clientX - partida.x) > 4 || Math.abs(e.clientY - partida.y) > 4;

    // Clique seco vira uma caixinha de meio centímetro: pega a peça debaixo do
    // cursor sem obrigar a arrastar por cima dela.
    const area = arrastou
      ? { x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x), y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y) }
      : { x1: a.x - 0.25, x2: a.x + 0.25, y1: a.y - 0.25, y2: a.y + 0.25 };

    const achadas = pecasNaArea(area);

    // Segurando Shift a seleção soma, como em qualquer editor; no clique seco,
    // Shift alterna a peça.
    if (!e.shiftKey) selecaoNoRisco.clear();

    if (!arrastou && e.shiftKey) {
      for (const indice of achadas) {
        if (selecaoNoRisco.has(indice)) selecaoNoRisco.delete(indice);
        else selecaoNoRisco.add(indice);
      }
    } else {
      for (const indice of achadas) selecaoNoRisco.add(indice);
    }

    redesenharRisco();
  };

  window.addEventListener("pointermove", aoMover);
  window.addEventListener("pointerup", aoSoltar);
  evento.preventDefault();
});

/*
 * A RODA DO MOUSE É O ZOOM (pedido do dono, 2026-12-28), no ponto embaixo do
 * cursor. Para andar: segurar a roda e arrastar, Shift + roda ou as barras. O
 * botão esquerdo é só para escolher, comece o arrasto dentro ou fora do tecido.
 */
let zoomPendente = 0; // soma da roda até o próximo quadro
let pontoDoZoom = null;
escopo.ouvir(mesaInteira, "wheel", (e) => {
  if (e.target.closest(".encaixe-carregamento")) return;
  e.preventDefault();
  const linha = e.deltaMode === 1 ? 33 : 1;
  if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    moverCamera(camera.x - (e.deltaX || e.deltaY) * linha, camera.y - (e.deltaX ? e.deltaY * linha : 0));
    return;
  }
  if (!zoomPendente) requestAnimationFrame(() => {
    const fator = Math.exp(-zoomPendente * 0.0018);
    zoomPendente = 0;
    mexerNoZoom(fator, pontoDoZoom);
  });
  zoomPendente += e.deltaY * linha;
  pontoDoZoom = { x: e.clientX, y: e.clientY };
}, { passive: false });

/** Segue o mouse até soltar; `andar` recebe o quanto ele andou desde o começo. */
function seguirArrasto(e, andar, acabou) {
  const mover = (m) => andar(m.clientX - e.clientX, m.clientY - e.clientY);
  const soltar = () => {
    window.removeEventListener("pointermove", mover);
    window.removeEventListener("pointerup", soltar);
    window.removeEventListener("pointercancel", soltar);
    acabou?.();
  };
  window.addEventListener("pointermove", mover);
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", soltar);
}

escopo.ouvir(mesaInteira, "pointerdown", (e) => {
  if (e.target.closest(".encaixe-carregamento")) return;
  if (e.button === 1) {
    const de = { ...camera };
    mesaInteira.classList.add("andando");
    seguirArrasto(e, (dx, dy) => moverCamera(de.x + dx, de.y + dy), () => mesaInteira.classList.remove("andando"));
  } else if (e.button === 0 && !riscoNaTela() && pecasEncaixe.length) {
    marcarFolhas(e);
  }
});

/** A caixa que escolhe os quadrados que ela encosta; com Ctrl ou Shift, soma aos que já estavam. */
function marcarFolhas(e) {
  const antes = e.ctrlKey || e.metaKey || e.shiftKey ? [...escolhidas] : [];
  const mesa = mesaInteira.getBoundingClientRect();
  let marca = null;
  seguirArrasto(e, (dx, dy) => {
    if (!marca && Math.hypot(dx, dy) < 4) return; // ainda é um clique
    if (!marca) {
      marca = document.createElement("div");
      marca.className = "mesa-marca";
      mesaInteira.append(marca);
      mesaArrastada = true;
    }
    const caixa = {
      left: Math.min(e.clientX, e.clientX + dx), right: Math.max(e.clientX, e.clientX + dx),
      top: Math.min(e.clientY, e.clientY + dy), bottom: Math.max(e.clientY, e.clientY + dy),
    };
    Object.assign(marca.style, {
      left: `${caixa.left - mesa.left}px`, top: `${caixa.top - mesa.top}px`,
      width: `${caixa.right - caixa.left}px`, height: `${caixa.bottom - caixa.top}px`,
    });
    escolhidas.clear();
    antes.forEach((id) => escolhidas.add(id));
    folhasNaMesa.forEach((f) => {
      if (!f.peca) return;
      const r = f.el.getBoundingClientRect();
      if (r.left < caixa.right && r.right > caixa.left && r.top < caixa.bottom && r.bottom > caixa.top) escolhidas.add(f.peca.id);
    });
    pintarSelecao();
  }, () => {
    if (!marca) return;
    marca.remove();
    ancoraDaEscolha = [...escolhidas].pop() ?? null;
    setTimeout(() => { mesaArrastada = false; }); // o clique que vem do soltar não desfaz a escolha
  });
}
// Sem a rolagem automática do navegador no botão do meio.
escopo.ouvir(mesaInteira, "mousedown", (e) => { if (e.button === 1) e.preventDefault(); });

mesaInteira.parentElement.querySelectorAll(".mesa-barra").forEach((barra) => {
  escopo.ouvir(barra, "pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const eixo = barra.dataset.eixo;
    const { total, vista } = trilhos()[eixo];
    const de = { ...camera };
    seguirArrasto(e, (dx, dy) => {
      const andou = (eixo === "x" ? dx : dy) * (total / vista);
      moverCamera(de.x - (eixo === "x" ? andou : 0), de.y - (eixo === "y" ? andou : 0));
    });
  });
});

if (btnZoomMenos) escopo.ouvir(btnZoomMenos, "click", () => mexerNoZoom(1 / ZOOM_PASSO));
if (btnZoomMais) escopo.ouvir(btnZoomMais, "click", () => mexerNoZoom(ZOOM_PASSO));
if (btnZoomAjustar) {
  escopo.ouvir(btnZoomAjustar, "click", () => {
    if (carregamentoAtivo) return;
    voltarAVista();
    redesenharEncaixe();
  });
}

// Trocar de tela larga a seleção junto: voltar depois com peças marcadas de um
// trabalho que já mudou seria marcação fantasma.
document.addEventListener("optimize:trocou-de-tela", () => limparSelecaoDoRisco({ redesenhar: false }));

// ==================== O MODAL DE OPTMIZAR ====================

/*
 * Optmizar não dispara direto: abre este modal.
 *
 * Os ajustes moravam num `<details>` dentro da coluna dos arquivos. Abrir
 * empurrava a lista de peças para baixo — justo a lista, que é o que se
 * olha o tempo todo — e, pior, ninguém abria: o serviço saía com a largura
 * do serviço anterior e só se descobria depois de imprimir.
 *
 * Pendurar o modal no próprio Optmizar resolve os dois: some da coluna, e
 * o rolo e a bancada passam na frente dos olhos uma vez por serviço, no
 * único instante em que isso importa. A busca gasta minutos e toma os
 * núcleos da máquina; um confere de dois segundos é barato perto disso.
 *
 * O desenho é o do painel web (`OptimizeModal.tsx`): selo, contagem do
 * trabalho e as medidas grandes em fonte de números. Quem usa os dois não
 * deveria ter que aprender a mesma tela duas vezes.
 */

const modalAjustes = document.getElementById("modal-ajustes");
const btnFecharAjustes = document.getElementById("btn-fechar-ajustes");
const btnAjustesOptmizar = document.getElementById("btn-ajustes-optmizar");
const ajustesContagem = document.getElementById("ajustes-contagem");
const giroOpcoes = [...document.querySelectorAll(".giro-op[data-giro]")];
const sentidoOpcoes = [...document.querySelectorAll(".sentido-op")];

let saidaDoModalAjustes = null;

function ajustesAberto() {
  return !modalAjustes.classList.contains("hidden") && !modalAjustes.classList.contains("saindo");
}

/** A lista como a janela do Risco a desenha: o molde já girado e na medida da linha. */
const pecasDaJanela = () => pecasEncaixe.map((p, i) => ({
  ...moldeNaMedida(p), id: p.id, fio: p.giro === "fixa" ? String(Number(p.giroDoSentido) || 0) : "vira", nome: p.molde.nome, tamanho: p.molde.tamanho, qtd: Number(p.qtd) || 0, cor: CORES_PECA[i % CORES_PECA.length],
}));
const tamanhosDaLista = () => ordenarTamanhos([...new Set(pecasEncaixe.map((p) => p.molde.tamanho))]);

/** A lista mudou com a janela aberta; sem molde, ou noutra área, ela fecha. */
function acompanharRisco() {
  const { aberta, fechar, trocarPecas } = useRisco.getState();
  if (!aberta) return;
  if (!emRisco() || aberta.area !== areaAtiva) fechar();
  else trocarPecas(pecasDaJanela(), tamanhosDaLista());
}

/** O comprimento da mesa de corte, em cm (0 é sem limite). Volta de uma abertura para a outra. */
let mesaDeCorte = 0;

function abrirRisco() {
  const enfesto = enfestos.get(areaAtiva);
  useRisco.getState().abrir({
    area: areaAtiva,
    pecas: pecasDaJanela(),
    tamanhos: tamanhosDaLista(),
    enfesto: enfesto ? { nome: nomeDoEnfesto(enfesto), camadas: enfesto.camadas } : null,
    ajustes: {
      largura: Number(encaixeLarguraInput.value) || 160,
      espaco: Number(encaixeEspacoInput.value) || 0,
      espacoY: Number(encaixeEspacoYInput.value) || 0,
      minutos: Number(document.getElementById("encaixe-tempo").value) || 1,
      mesa: mesaDeCorte,
    },
    mudarPeca: (ids, { qtd, nome, tamanho, fio }) => {
      for (const p of pecasEncaixe) {
        if (!ids.includes(p.id)) continue;
        if (qtd) { p.qtd = qtd; p.qtdDoArquivo = false; }
        if (fio) {
          p.giro = fio === "vira" ? "180" : "fixa";
          p.giroProprio = true;
          p.fio = Number(fio) || 0;
        }
        if (nome) p.molde = { ...p.molde, nome };
        if (tamanho !== undefined) p.molde = { ...p.molde, tamanho: tamanho.toUpperCase() || "único" };
        p.nome = nomeDoMolde(p.molde);
      }
      if (fio) aplicarSentido();
      renderPecasEncaixe();
    },
    montar: (ajustes, plano, tecido) => { void montarDaJanela(ajustes, plano, tecido); },
  });
}

async function montarDaJanela(ajustes, plano, tecido) {
  if (carregamentoAtivo || rodadaMarcada || !emRisco()) return;
  useRisco.getState().fechar();
  const escrever = (campo, valor) => { campo.value = valor; campo.dispatchEvent(new Event("input", { bubbles: true })); campo.dispatchEvent(new Event("change", { bubbles: true })); };
  escrever(encaixeLarguraInput, ajustes.largura);
  escrever(encaixeEspacoInput, ajustes.espaco);
  escrever(encaixeEspacoYInput, ajustes.espacoY);
  // O risco não se divide em bancadas; a da arte volta no fim.
  const bancada = encaixeComprimentoInput.value;
  escrever(encaixeComprimentoInput, "");
  escrever(document.getElementById("encaixe-tempo"), ajustes.minutos);
  mesaDeCorte = ajustes.mesa;
  guardarAjustes();
  aplicarSentido();
  try {
    if (plano) await montarEnfestos(plano, tecido);
    else await optmizar();
  } finally {
    escrever(encaixeComprimentoInput, bancada);
    guardarAjustes();
  }
}

function abrirAjustes() {
  if (emRisco()) { abrirRisco(); return; }
  clearTimeout(saidaDoModalAjustes);
  encaixeQtdTodas.value = ""; // a de um serviço não passa calada para o outro
  atualizarContagemDosAjustes();
  tempoDigitadoAgora = false;
  void recomendarTempo();
  modalAjustes.classList.remove("hidden", "saindo");
  document.body.classList.add("modal-aberto");
  // O foco vai para a largura da mídia, já selecionada: é o campo que muda
  // de um serviço para o outro, e quem abriu quase sempre veio por causa dele.
  encaixeLarguraInput.focus();
  encaixeLarguraInput.select();
}

function fecharAjustes(devolverFoco) {
  if (modalAjustes.classList.contains("hidden")) return;
  abrirCorDaBorda(false);
  modalAjustes.classList.add("saindo");
  document.body.classList.remove("modal-aberto");
  clearTimeout(saidaDoModalAjustes);
  saidaDoModalAjustes = setTimeout(() => {
    modalAjustes.classList.add("hidden");
    modalAjustes.classList.remove("saindo");
  }, 130);
  // Cancelar devolve o foco ao botão que abriu; confirmar não, porque logo
  // em seguida ele fica desabilitado e o foco cairia no vazio.
  if (devolverFoco) btnEncaixar.focus();
}

/* A contagem no topo, montada a cada abertura. É o último lugar em que dá
   para notar que faltou arte antes de gastar minutos de busca. */
function atualizarContagemDosAjustes() {
  const arquivos = pecasEncaixe.length;
  const copias = copiasDoTrabalho();
  ajustesContagem.textContent =
    `${arquivos} arquivo${arquivos === 1 ? "" : "s"} · ${copias} peça${copias === 1 ? "" : "s"} no encaixe`;
}
escopo.ouvir(encaixeQtdTodas, "input", () => { atualizarContagemDosAjustes(); void recomendarTempo(); });

// ==================== O COMPLEMENTO ====================
/*
 * Depois do encaixe, o "Optmizar" vira "Complementar". A caixa mede o tecido
 * que sobrou sem peça, procura o que cabe ali — nas artes da Galeria (a tela
 * de Projetos) e nas peças do próprio encaixe — e a pessoa escolhe quantas de
 * cada entram. A medida dos vãos (`analisarComplemento`) só SUGERE as
 * quantidades; ao complementar, o encaixe é refeito do zero com tudo junto
 * (ver `complementarOtimizando`), para aproveitar o tecido ao máximo.
 *
 * As artes da Galeria que entram viram peças da lista, como se tivessem sido
 * mandadas de um projeto: é o que faz o PDF, a impressão e a lista saírem com
 * elas sem caminho novo nenhum.
 */
const modalComplemento = document.getElementById("modal-complemento");
const complementoJeito = document.getElementById("complemento-jeito");
const complementoFonte = document.getElementById("complemento-fonte");
const btnComplementoAplicarRotulo = document.getElementById("btn-complemento-aplicar-rotulo");
const complementoEstado = document.getElementById("complemento-estado");
const complementoLista = document.getElementById("complemento-lista");
const btnFecharComplemento = document.getElementById("btn-fechar-complemento");
const complementoJeitoCaixa = document.getElementById("complemento-jeito-caixa");
const complementoJeitoBotao = document.getElementById("complemento-jeito-botao");
const complementoJeitoLista = document.getElementById("complemento-jeito-lista");
const complementoAte = document.getElementById("complemento-ate");
const complementoMeta = document.getElementById("complemento-meta");
const btnComplementoAplicar = document.getElementById("btn-complemento-aplicar");
const btnComplementoDesfazer = document.getElementById("btn-complemento-desfazer");

let saidaDoModalComplemento = null;
/* Até quantas cópias de cada arte a procura conta. */
const LIMITE_DA_ANALISE = 200;
/* O que a última procura achou. Vale só para o risco em que foi feita. */
let analiseDoComplemento = null;
/* As artes da Galeria já preparadas, pelo id da arte. Tirar o fundo de uma
   arte de 30 megapixels custa segundos: a segunda procura não paga de novo. */
const galeriaPreparada = new Map();


function avisarNoComplemento(texto, erro = false) {
  complementoEstado.textContent = texto;
  complementoEstado.classList.toggle("erro", erro);
  complementoEstado.classList.toggle("hidden", !texto);
}

/** O botão diz o que vai acontecer: Completar refaz o encaixe, Preencher só os vãos. */
const jeitoDoComplemento = () => (complementoJeito.value === "preencher" ? "preencher" : "completar");
function rotularComplemento() {
  const preencher = jeitoDoComplemento() === "preencher";
  btnComplementoAplicarRotulo.textContent = preencher ? "Preencher" : "Completar";
  // O campo da metragem fica à vista nos dois, mas só vale no Completar.
  complementoMeta.disabled = preencher;
  complementoAte.classList.toggle("desativado", preencher);
}

/** A metragem de agora do risco, em cm. */
const metragemDoRisco = (r) => midiaConsumida(r.consumo, r.comprimentoBancada, r.posicoes);

/*
 * A META DO COMPLETAR, em cm: a que a pessoa escreveu, nunca menos que a de
 * agora (otimizar de novo não tira peça do pedido). No Preencher é zero: só
 * os vãos, sem esticar o rolo.
 */
function metaDoComplemento(r) {
  if (jeitoDoComplemento() === "preencher") return 0;
  const escrita = Math.round((Number(String(complementoMeta.value).replace(",", ".")) || 0) * 100);
  const agora = metragemDoRisco(r);
  return escrita > agora ? escrita : 0;
}

/*
 * O SELETOR DO JEITO: um botão que abre a lista das duas opções, com a
 * animação no CSS (`.jeito.aberto`). Fecha ao escolher, no Esc ou ao
 * clicar fora; as setas andam entre as opções.
 */
function abrirJeito(abrir) {
  complementoJeitoCaixa.classList.toggle("aberto", abrir);
  complementoJeitoBotao.setAttribute("aria-expanded", String(abrir));
  if (abrir) {
    const atual = complementoJeitoLista.querySelector('[aria-selected="true"]');
    (atual || complementoJeitoLista.firstElementChild).focus();
  }
}
function escolherJeito(opcao) {
  complementoJeito.value = opcao.dataset.jeito;
  complementoJeitoLista.querySelectorAll(".jeito-opcao").forEach((o) => o.setAttribute("aria-selected", String(o === opcao)));
  document.getElementById("complemento-jeito-nome").textContent = opcao.querySelector("b").textContent;
  document.getElementById("complemento-jeito-desc").textContent = opcao.querySelector("small").textContent;
  document.getElementById("complemento-jeito-icone").setAttribute("href", `icones.svg#${opcao.dataset.icone}`);
  rotularComplemento();
  abrirJeito(false);
  complementoJeitoBotao.focus();
  // O que cabe muda com o jeito (o Completar pode ir até a meta): procura de novo.
  void procurarComplemento();
}

/** Zera as contagens das abas: valem só para a procura que as fez. */
function esconderSugestao() {
  document.getElementById("complemento-conta-galeria").textContent = "0";
  document.getElementById("complemento-conta-encaixe").textContent = "0";
}

/*
 * AS ABAS GALERIA | ENCAIXE: filtram a lista pelo atributo `data-fonte` do
 * `<ul>` (o CSS esconde as linhas da outra fonte). Os campos escondidos
 * continuam valendo no Completar/Preencher — a aba é só o que se vê.
 */
function escolherFonte(fonte) {
  complementoFonte.dataset.fonte = fonte;
  complementoLista.dataset.fonte = fonte;
  escopo.ouvir(document.getElementById("btn-complemento-atualizar"), "click", () => { void procurarComplemento(); });
complementoFonte.querySelectorAll(".fonte-aba").forEach((aba) => {
    aba.setAttribute("aria-selected", String(aba.dataset.fonte === fonte));
  });
}

function abrirComplemento() {
  clearTimeout(saidaDoModalComplemento);
  analiseDoComplemento = null;
  complementoLista.replaceChildren();
  complementoLista.classList.add("hidden");
  btnComplementoAplicar.disabled = true;
  btnComplementoDesfazer.classList.toggle("hidden", !antesDoComplemento);
  avisarNoComplemento("");
  esconderSugestao();
  rotularComplemento();
  abrirJeito(false);
  rotularComplemento();
  // A meta nasce com a metragem de agora; quem quer ir além escreve outra.
  complementoMeta.value = (metragemDoRisco(ultimoResultado) / 100).toFixed(2);
  modalComplemento.classList.remove("hidden", "saindo");
  document.body.classList.add("modal-aberto");
  complementoJeitoBotao.focus();
  // A LISTA APARECE SOZINHA: a Galeria e as peças deste encaixe, sempre as
  // duas, já com a sugestão do que usar.
  void procurarComplemento();
}

function fecharComplemento(devolverFoco) {
  if (modalComplemento.classList.contains("hidden")) return;
  modalComplemento.classList.add("saindo");
  document.body.classList.remove("modal-aberto");
  clearTimeout(saidaDoModalComplemento);
  saidaDoModalComplemento = setTimeout(() => {
    modalComplemento.classList.add("hidden");
    modalComplemento.classList.remove("saindo");
  }, 130);
  if (devolverFoco) btnEncaixar.focus();
}

const complementoAberto = () => !modalComplemento.classList.contains("hidden");

/**
 * As artes da Galeria viram peças, prontas para o motor.
 *
 * O mesmo caminho de "Levar pro Encaixe" (`mandarProjetoParaOEncaixe`): baixa
 * a arte original, tira o fundo nos workers e usa a medida gravada no projeto.
 * A diferença é que aqui as peças NÃO entram na lista — só as que couberem e
 * forem escolhidas entram, na hora de complementar.
 */
async function pecasDaGaleria(artes) {
  const faltando = artes.filter((a) => !galeriaPreparada.has(a.id));
  if (faltando.length > 0) {
    const imagens = [];
    const blobs = [];
    const abertas = [];
    for (let i = 0; i < faltando.length; i++) {
      avisarNoComplemento(`Abrindo as artes da Galeria · ${i + 1} de ${faltando.length}`);
      const blob = await fetch(faltando[i].url).then((r) => {
        if (!r.ok) throw new Error(`a arte "${faltando[i].nome}" não abriu (${r.status})`);
        return r.blob();
      });
      blobs.push(blob);
      const teto = ladoDeTrabalho(Math.max(faltando[i].largura, faltando[i].altura));
      const aberta = await abrirArteGuardada(blob, faltando[i].url, faltando[i].nome, teto);
      abertas.push(aberta);
      imagens.push(aberta.img);
      await respirarNaTela();
    }
    const semFundos = await tirarFundoDosArquivos(blobs.map((b, i) => (abertas[i].pdf ? null : b)), false, async (i, total) => {
      avisarNoComplemento(`Tirando o fundo das artes da Galeria · ${i + 1} de ${total}`);
      await respirarNaTela();
    }, faltando.map((a) => ladoDeTrabalho(Math.max(a.largura, a.altura))));
    for (let i = 0; i < faltando.length; i++) {
      const arte = faltando[i];
      const pdf = abertas[i].pdf;
      const cortada = pdf ? null : semFundos[i];
      const img = cortada ? cortada.img : imagens[i];
      if (cortada) imagens[i].close?.();
      galeriaPreparada.set(arte.id, {
        nome: arte.nome,
        src: abertas[i].endereco,
        ...(pdf ? { pdfOriginal: pdf } : { arquivoOriginal: blobs[i] }),
        fundoNaExportacao: cortada ? "auto" : null,
        miniatura: arte.miniatura || await miniaturaDaArte(img),
        img,
        pxW: img.naturalWidth || img.width,
        pxH: img.naturalHeight || img.height,
        largura: arte.largura,
        altura: arte.altura,
        qtd: 0,
        qtdDoArquivo: false,
        giro: giroPadrao(),
        contorno: "auto",
        origem: `galeria · ${arte.cliente} / ${arte.projeto}${cortada ? " · fundo removido" : ""}`,
      });
      if (cortada) enderecoQuandoPronto(galeriaPreparada.get(arte.id), cortada);
    }
  }
  return artes.map((a) => ({ arte: a, peca: galeriaPreparada.get(a.id) }));
}

/** A configuração do motor para o risco de agora — a mesma com que ele foi feito. */
function configDoRisco(r) {
  const { passo, raio } = grade(r.larguraTecido, r.folgaPedida);
  return {
    larguraTecido: r.larguraTecido,
    espaco: r.folgaPedida,
    comprimentoBancada: r.comprimentoBancada || 0,
    passo,
    raio,
  };
}

/* A procura mais nova: uma procura antiga que termina depois não vale mais. */
let procuraDoComplemento = 0;

async function procurarComplemento() {
  const r = ultimoResultado;
  if (!podeComplementar()) return;
  const estaProcura = ++procuraDoComplemento;
  // Sempre as duas fontes. A meta é a do campo no Completar (nunca menos
  // que a de agora) e zero no Preencher — ver `metaDoComplemento`.
  const usarGaleria = true;
  const usarEncaixe = true;
  const metaCm = metaDoComplemento(r);

  const config = configDoRisco(r);
  // A grade é a do risco: as máscaras dos candidatos têm que falar com as
  // do encaixe célula por célula.
  const passoDoRisco = r.posicoes[0] && r.posicoes[0].passo;
  if (passoDoRisco && Math.abs(passoDoRisco - config.passo) > 1e-9) {
    avisarNoComplemento("Este encaixe foi feito com outra medida de grade. Optmize de novo para complementar.", true);
    return;
  }

  btnComplementoAplicar.disabled = true;
  complementoLista.classList.add("hidden");
  esconderSugestao();
  try {
    const candidatos = [];
    if (usarEncaixe) {
      pecasEncaixe.forEach((peca, indice) => {
        if (!(peca.largura > 0) || !(peca.altura > 0)) return;
        candidatos.push({ peca, indice, daGaleria: false, origem: "deste encaixe" });
      });
    }
    if (usarGaleria) {
      avisarNoComplemento("Lendo a Galeria…");
      const resposta = await fetch("/api/projetos/galeria/artes");
      if (!resposta.ok) throw new Error("a Galeria não respondeu");
      const { artes } = await resposta.json();
      const validas = (artes || []).filter((a) => a.largura > 0 && a.altura > 0);
      (await pecasDaGaleria(validas)).forEach(({ arte, peca }) => {
        candidatos.push({ peca, indice: null, daGaleria: true, origem: `Galeria · ${arte.cliente} / ${arte.projeto}` });
      });
    }

    avisarNoComplemento("Lendo o contorno das peças…");
    // O complemento entra com o mesmo contorno do risco (ver motores/bordaDaPeca.js).
    const bordaDoRisco = r.bordaMm || 0;
    await prepararMascarasEmParalelo(candidatos.map((c) => comBorda(c.peca, bordaDoRisco, r.bordaCor)), config.passo, config.raio);
    await respirarNaTela();

    const mapa = prepararComplemento(r.posicoes, config);
    if (!mapa) {
      avisarNoComplemento("Não deu para ler este encaixe. Optmize de novo para complementar.", true);
      return;
    }

    // Os índices das artes da Galeria são provisórios: o definitivo sai na
    // hora de complementar, quando elas entram na lista.
    let proximo = pecasEncaixe.length;
    candidatos.forEach((c) => {
      const noEncaixe = comBorda(c.peca, bordaDoRisco, r.bordaCor);
      c.item = {
        ...noEncaixe,
        indice: c.daGaleria ? proximo++ : c.indice,
        copia: 0,
        mascaras: noEncaixe._cacheMascaras,
      };
    });

    for (let i = 0; i < candidatos.length; i++) {
      avisarNoComplemento(`Medindo os espaços · ${i + 1} de ${candidatos.length}`);
      await respirarNaTela();
      // O risco mudou, ou outra procura começou: esta para aqui.
      if (ultimoResultado !== r || estaProcura !== procuraDoComplemento) return;
      [candidatos[i].cabem] = analisarComplemento(mapa, [candidatos[i].item],
        { metaCm, limite: LIMITE_DA_ANALISE });
    }

    candidatos.sort((a, b) => b.cabem - a.cabem);
    sugerirComplemento(mapa, candidatos, metaCm);
    analiseDoComplemento = { resultado: r, config, metaCm, candidatos };
    mostrarCandidatos(candidatos);
    mostrarSugestao(candidatos);

    const cabem = candidatos.filter((c) => c.cabem > 0).length;
    avisarNoComplemento(cabem === 0
      ? (metaCm > 0
        ? "Nenhuma peça da Galeria nem deste encaixe cabe até essa metragem."
        : "Nenhuma peça da Galeria nem deste encaixe cabe nos espaços vazios sem aumentar a metragem.")
      : "");
    btnComplementoAplicar.disabled = cabem === 0;
  } catch (erro) {
    console.error("[complemento] falhou ao procurar:", erro);
    avisarNoComplemento(`Não deu para procurar: ${erro && erro.message ? erro.message : erro}`, true);
  } finally {
    // nada a soltar: a procura não trava botão nenhum além do Aplicar
  }
}

/*
 * A SUGESTÃO DO OPTMIZE: quais artes e quantas de cada.
 *
 * O "cabem" de cada candidato é dele SOZINHO — dois candidatos disputam os
 * mesmos vãos, e somar os números prometia mais do que cabe. A sugestão
 * assenta todos JUNTOS num mapa de rascunho, os maiores primeiro (só eles
 * entram nos vãos grandes; os miúdos fecham o que sobra), e o que entrou de
 * cada um é a quantidade sugerida — as artes da Galeria antes das peças do
 * próprio encaixe. É a mesma conta do Preencher, então a sugestão é o que de
 * fato cabe sem mexer no encaixe.
 */
function sugerirComplemento(mapa, candidatos, metaCm) {
  const rascunho = { ...mapa, colunas: mapa.colunas.map((lista) => lista.slice()) };
  candidatos.forEach((c) => { c.sugerido = 0; });
  // A GALERIA PRIMEIRO: repetir peça do próprio pedido é decisão de quem
  // vende, então elas só fecham o que as artes da Galeria deixaram.
  for (const daGaleria of [true, false]) {
    const vez = candidatos.filter((c) => c.cabem > 0 && c.daGaleria === daGaleria);
    if (vez.length === 0) continue;
    const { colocadas } = complementarNosVaos(rascunho,
      vez.map((c) => ({ item: c.item, quantidade: c.cabem })), { metaCm });
    vez.forEach((c, i) => { c.sugerido = colocadas[i] || 0; });
  }
}

/** Quantas artes cabem de cada fonte, nas abas; abre na que tem o que oferecer. */
function mostrarSugestao(candidatos) {
  const daGaleria = candidatos.filter((c) => c.cabem > 0 && c.daGaleria).length;
  const doEncaixe = candidatos.filter((c) => c.cabem > 0 && !c.daGaleria).length;
  document.getElementById("complemento-conta-galeria").textContent = String(daGaleria);
  document.getElementById("complemento-conta-encaixe").textContent = String(doEncaixe);
  escolherFonte(daGaleria > 0 || doEncaixe === 0 ? "galeria" : "encaixe");
}

/** A lista do que cabe: uma linha por arte, com a quantidade editável. */
function mostrarCandidatos(candidatos) {
  const linhas = candidatos.map((c, i) => {
    const li = document.createElement("li");
    li.className = `complemento-item${c.cabem > 0 ? "" : " nao-cabe"}`;
    li.dataset.fonte = c.daGaleria ? "galeria" : "encaixe";

    const img = document.createElement("img");
    img.alt = "";
    img.src = c.peca.miniatura || c.peca.src;
    li.append(img);

    const texto = document.createElement("div");
    texto.style.minWidth = "0";
    const nome = document.createElement("div");
    nome.className = "complemento-nome";
    nome.textContent = c.peca.nome || "arte";
    const origem = document.createElement("div");
    origem.className = "complemento-origem";
    origem.textContent = `${formatarCm(c.peca.largura)} × ${formatarCm(c.peca.altura)} · ${c.origem}`;
    texto.append(nome, origem);
    li.append(texto);

    const qtd = document.createElement("label");
    qtd.className = "complemento-qtd";
    if (c.cabem > 0) {
      /*
       * SEM O "CABEM N". O número era de cada peça sozinha, e juntas elas
       * disputam o mesmo espaço — dizia mais do que era verdade. Agora o
       * complemento refaz o encaixe inteiro (ver `complementar`), e quem
       * decide quantas couberam é a otimização. A conta continua servindo de
       * sugestão: é a quantidade que o campo já traz.
       */
      const campo = document.createElement("input");
      campo.type = "number";
      campo.min = "0";
      campo.step = "1";
      // O campo já nasce com a SUGESTÃO do Optmize (ver `sugerirComplemento`):
      // a quantidade que, junto com as outras, cabe de verdade.
      campo.value = String(c.sugerido || 0);
      if (c.sugerido > 0) li.classList.add("sugerido");
      campo.dataset.candidato = String(i);
      campo.setAttribute("aria-label", `Quantas de ${c.peca.nome || "arte"}`);
      qtd.append(campo);
    } else {
      qtd.append("não cabe");
    }
    li.append(qtd);
    return li;
  });
  // Só o que tem chance: a peça que não entra em vão nenhum não vira linha.
  complementoLista.replaceChildren(...linhas.filter((_, i) => candidatos[i].cabem > 0));
  complementoLista.classList.toggle("hidden", linhas.length === 0);
}

function complementar() {
  const analise = analiseDoComplemento;
  if (!analise || analise.resultado !== ultimoResultado) {
    // O encaixe mudou por baixo (a conferência pela arte refaz o risco, por
    // exemplo): a lista é refeita sozinha, e a pessoa só confere de novo.
    avisarNoComplemento("O encaixe mudou desde a lista. Ela foi refeita: confira as quantidades e aperte de novo.", true);
    void procurarComplemento();
    return;
  }

  const pedidos = [];
  complementoLista.querySelectorAll("input[data-candidato]").forEach((campo) => {
    const c = analise.candidatos[Number(campo.dataset.candidato)];
    const quantidade = Math.max(0, Math.floor(Number(campo.value) || 0));
    if (quantidade > 0) pedidos.push({ c, item: c.item, quantidade });
  });
  if (pedidos.length === 0) {
    avisarNoComplemento("Escolha a quantidade de pelo menos uma peça.", true);
    return;
  }

  if (jeitoDoComplemento() === "preencher") preencherNosVaos(analise, pedidos);
  else void complementarOtimizando(analise, pedidos);
}

/*
 * PREENCHER: SÓ OS VÃOS, SEM OTIMIZAR DE NOVO.
 *
 * O risco de antes fica intocado e as peças escolhidas se ajeitam onde sobra,
 * as maiores primeiro (`complementarNosVaos`). É o jeito de antes do
 * Completar refazer o encaixe, e voltou como escolha: rápido, e o que já
 * estava posto não sai do lugar.
 */
function preencherNosVaos(analise, pedidos) {
  const r = analise.resultado;
  const mapa = prepararComplemento(r.posicoes, analise.config);
  const { novas, colocadas } = complementarNosVaos(mapa,
    pedidos.map((p) => ({ item: p.item, quantidade: p.quantidade })), { metaCm: analise.metaCm });
  const total = colocadas.reduce((soma, quantas) => soma + quantas, 0);
  if (total === 0) {
    avisarNoComplemento("Juntas, as peças escolhidas não couberam nos vãos. Escolha menos ou outras.", true);
    return;
  }

  const antes = { resultado: r, pecas: pecasEncaixe.map((p) => ({ ...p })) };

  // As peças entram na lista: as da Galeria como peças novas, as do encaixe
  // somando na quantidade. O índice definitivo vai para as posições novas.
  const indiceFinal = new Map();
  const copias = new Map();
  pedidos.forEach((p, i) => {
    if (!colocadas[i]) return;
    if (p.c.daGaleria) {
      const indice = pecasEncaixe.length;
      pecasEncaixe.push({
        ...p.c.peca, id: proximoIdPeca++, qtd: colocadas[i],
        pedido: p.c.peca.pedido || ultimoPedido(pecasEncaixe),
      });
      indiceFinal.set(p.item, indice);
      copias.set(indice, 0);
    } else {
      const peca = pecasEncaixe[p.c.indice];
      copias.set(p.c.indice, Number(peca.qtd) || 0);
      peca.qtd = (Number(peca.qtd) || 0) + colocadas[i];
      indiceFinal.set(p.item, p.c.indice);
    }
  });
  novas.forEach((pos) => {
    const indice = indiceFinal.get(pos.item);
    const copia = copias.get(indice) + 1;
    copias.set(indice, copia);
    pos.item = { ...pos.item, indice, copia };
  });

  const posicoes = [...r.posicoes, ...novas];
  const peDaArte = posicoes.reduce((m, p) => Math.max(m, p.y + p.altura), 0);
  guardarResultado({
    ...r,
    posicoes,
    consumo: Math.max(r.consumo, peDaArte),
    areaReal: r.areaReal + novas.reduce((soma, p) => soma + p.item.mascaras.areaReal, 0),
    areaCaixas: (r.areaCaixas || 0) + novas.reduce((soma, p) => soma + p.largura * p.altura, 0),
    totalItens: (r.totalItens || r.posicoes.length) + total,
    complementado: (r.complementado || 0) + total,
  });
  antesDoComplemento = antes;

  analiseDoComplemento = null;
  complementoLista.replaceChildren();
  complementoLista.classList.add("hidden");
  esconderSugestao();
  btnComplementoAplicar.disabled = true;
  fecharComplemento(false);
  renderPecasEncaixe();
  renderResultado();
}

/*
 * O COMPLEMENTO REFAZ O ENCAIXE INTEIRO.
 *
 * Antes, as peças escolhidas eram encaixadas só nos vãos do risco pronto — o
 * risco de antes ficava intocado e as novas se ajeitavam onde sobrava. Agora
 * elas entram na lista e o Optmizar roda de novo, do zero, com tudo junto:
 * a otimização reposiciona as peças de antes para abrir espaço às novas, e o
 * tecido sai aproveitado ao máximo.
 *
 * O "Desfazer" volta a lista e o risco de antes, como sempre voltou.
 */
async function complementarOtimizando(analise, pedidos) {
  const r = analise.resultado;
  const antes = { resultado: r, pecas: pecasEncaixe.map((p) => ({ ...p })) };
  // O teto: a meta que a pessoa definiu, ou a metragem de agora se não houver.
  const metragemDeAntes = Math.max(metragemDoRisco(r), analise.metaCm || 0);

  for (const p of pedidos) {
    if (p.c.daGaleria) {
      // Peça do próprio encaixe já tem pedido (o spread leva); da Galeria,
      // entra no pedido do último lote.
      pecasEncaixe.push({
        ...p.c.peca, id: proximoIdPeca++, qtd: p.quantidade,
        pedido: p.c.peca.pedido || ultimoPedido(pecasEncaixe),
      });
    } else {
      const peca = pecasEncaixe[p.c.indice];
      peca.qtd = (Number(peca.qtd) || 0) + p.quantidade;
    }
  }
  const total = pedidos.reduce((soma, p) => soma + p.quantidade, 0);

  analiseDoComplemento = null;
  complementoLista.replaceChildren();
  complementoLista.classList.add("hidden");
  esconderSugestao();
  btnComplementoAplicar.disabled = true;
  fecharComplemento(false);
  renderPecasEncaixe();

  // Só os motores que encaixam pela silhueta: as peças vão para os vãos
  // umas das outras, e não para quadrados empilhados (ver `motores`).
  await optmizar({ modo: "vaos" });

  if (ultimoResultado === r || !ultimoResultado) {
    // A otimização não trouxe risco novo (cancelada, ou falhou): a lista volta
    // a ser a de antes, para não ficar com peças que não estão no risco.
    pecasEncaixe = antes.pecas;
    guardarResultado(antes.resultado);
    renderPecasEncaixe();
    renderResultado();
    return;
  }
  /*
   * O COMPLETAR NUNCA ESTICA O ROLO. Se a otimização de novo saiu mais
   * comprida que o encaixe de antes, ela é desfeita e as mesmas peças vão só
   * para os vãos (o Preencher), que por construção não passa da metragem.
   */
  const novo = ultimoResultado;
  const metragemNova = midiaConsumida(novo.consumo, novo.comprimentoBancada, novo.posicoes);
  if (metragemNova > metragemDeAntes + 0.5) {
    pecasEncaixe = antes.pecas;
    guardarResultado(antes.resultado);
    renderPecasEncaixe();
    renderResultado();
    preencherNosVaos(analise, pedidos);
    void uiAlert(`Otimizar de novo passava dos ${formatarMetros(metragemDeAntes)} definidos, então as peças `
      + "foram encaixadas sem refazer o que já estava posto, dentro dessa metragem.", { title: "Completado sem passar da metragem" });
    return;
  }

  // `guardarResultado` zera o "o que desfazer"; o do complemento vem depois.
  antesDoComplemento = antes;
  ultimoResultado.complementado = (r.complementado || 0) + total;
}

function desfazerComplemento() {
  if (!antesDoComplemento) return;
  const { resultado, pecas } = antesDoComplemento;
  pecasEncaixe = pecas;
  guardarResultado(resultado);
  renderPecasEncaixe();
  renderResultado();
  btnComplementoDesfazer.classList.add("hidden");
  avisarNoComplemento("O último complemento foi desfeito.");
}

escopo.ouvir(btnFecharComplemento, "click", () => fecharComplemento(true));
escopo.ouvir(btnComplementoAplicar, "click", complementar);
complementoFonte.querySelectorAll(".fonte-aba").forEach((aba) => {
  escopo.ouvir(aba, "click", () => escolherFonte(aba.dataset.fonte));
});
// Mudar a meta refaz a lista do que cabe, meio segundo depois de parar de digitar.
let procuraDaMeta = null;
escopo.ouvir(complementoMeta, "input", () => {
  clearTimeout(procuraDaMeta);
  procuraDaMeta = setTimeout(() => { if (complementoAberto()) void procurarComplemento(); }, 500);
});
escopo.ouvir(complementoJeitoBotao, "click", () => abrirJeito(!complementoJeitoCaixa.classList.contains("aberto")));
complementoJeitoLista.querySelectorAll(".jeito-opcao").forEach((opcao) => {
  escopo.ouvir(opcao, "click", () => escolherJeito(opcao));
  escopo.ouvir(opcao, "keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); escolherJeito(opcao); }
    if (e.key === "ArrowDown") { e.preventDefault(); (opcao.nextElementSibling || opcao).focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); (opcao.previousElementSibling || opcao).focus(); }
    if (e.key === "Escape") { e.stopPropagation(); abrirJeito(false); complementoJeitoBotao.focus(); }
  });
});
escopo.ouvir(document, "mousedown", (e) => {
  if (complementoJeitoCaixa.classList.contains("aberto") && !complementoJeitoCaixa.contains(e.target)) abrirJeito(false);
});
escopo.ouvir(btnComplementoDesfazer, "click", desfazerComplemento);
fecharNoVeu(modalComplemento, () => fecharComplemento(true));
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && complementoAberto()) fecharComplemento(true);
});

/*
 * Optmizar abre o confere. A lista vazia é barrada AQUI e não lá dentro:
 * abrir um modal de tecido para depois dizer "não há peças" é fazer a
 * pessoa atravessar uma porta para ouvir que a sala está fechada.
 */
escopo.ouvir(btnEncaixar, "click", () => {
  limparErroEncaixe();
  // Lista vazia não é erro: é o começo do trabalho. Acusar "adicione pelo
  // menos uma peça" é dizer à pessoa o que ela já sabe e deixá-la procurar
  // sozinha onde se faz isso. Optmizar sem nada na mesa só pode significar
  // uma coisa, então abrimos o seletor de arquivo e ela já está no passo
  // seguinte — o mesmo que o botão Trabalho faria.
  if (pecasEncaixe.length === 0) {
    encaixeFilesInput.click();
    return;
  }
  // Com encaixe pronto na tela, o botão é o "Complementar".
  if (podeComplementar()) {
    abrirComplemento();
    return;
  }
  abrirAjustes();
});

// O mesmo caminho do primeiro Optmizar, mesmo com encaixe na tela: abre os
// ajustes e refaz o risco com tudo o que está na lista.
escopo.ouvir(btnOptmizarDeNovo, "click", () => {
  if (btnEncaixar.disabled) return;
  limparErroEncaixe();
  abrirAjustes();
});

// Daqui sai o serviço. Fecha antes de começar: a busca segura a tela por
// minutos, e um modal parado por cima dela pareceria travamento.
escopo.ouvir(btnAjustesOptmizar, "click", () => {
  aplicarQtdEmTodos();
  fecharAjustes();
  guardarAjustes();
  // A peça que entrou depois da escolha do sentido ainda não o tem.
  aplicarSentido();
  optmizar();
});

/**
 * O PEDIDO DE CORTE: cores e quantidades viram enfestos, e cada enfesto ganha a
 * área dele ao lado desta, com o risco montado. Esta fica como está: é dela que
 * sai o pedido se a pessoa quiser mudar.
 */
async function montarEnfestos(plano, tecido) {
  const base = pecasEncaixe;
  let feitos = 0;
  const compridos = [];
  for (const e of plano) {
    if (!abrirAreaNova(`Enfesto ${feitos + 1}`)) break;
    enfestos.set(areaAtiva, { numero: feitos + 1, tecido, camadas: e.camadas });
    pecasEncaixe = base.filter((p) => e.composicao[p.molde.tamanho])
      .map((p) => ({ ...p, id: proximoIdPeca++, qtd: copiasNoEnfesto(p.qtd, p.molde.tamanho, e) }));
    renderPecasEncaixe();
    const desta = areaAtiva;
    await optmizar();
    // A conferência pode pedir uma segunda rodada, que começa sozinha.
    while (carregamentoAtivo || rodadaMarcada) await new Promise((pronto) => setTimeout(pronto, 200));
    if (areaAtiva !== desta || !ultimoResultado) break;
    feitos++;
    if (mesaDeCorte && ultimoResultado.consumo + 2 * PONTA_DO_ENFESTO > mesaDeCorte + 0.01) compridos.push(feitos);
  }
  if (compridos.length) {
    mostrarErroEncaixe(`Passou do comprimento da mesa: enfesto ${compridos.join(", ")}. Dê mais tempo de procura ou diminua as peças.`, "aviso");
  }
  if (feitos < plano.length) {
    mostrarErroEncaixe(`Montei ${feitos} de ${plano.length} enfestos. Os outros ficaram de fora.`, "aviso");
  }
}

escopo.ouvir(btnFecharAjustes, "click", () => fecharAjustes(true));

// Clique no véu fecha; clique DENTRO da caixa — ou que começou dentro dela —
// não. Ver `fecharNoVeu`, no começo do arquivo.
fecharNoVeu(modalAjustes, () => fecharAjustes(true));

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && ajustesAberto()) fecharAjustes(true);
});

/*
 * A ESCOLHA DO GIRO
 *
 * Botões no lugar de um <select>: Máxima e Equilibrada em cima, e embaixo o
 * sentido único, com o "A" apontando para cima, para a direita, para baixo
 * ou para a esquerda. Os três de baixo são todos o "fixa" do <select>; o lado fica em
 * `sentidoUnico`.
 *
 * O <select> continua na página, oculto, e continua sendo o DONO do valor:
 * é ele que `giroPadrao()` lê e é nele que o resto da tela já escuta o
 * `change`. Os botões só escrevem nele e disparam o evento — assim nada
 * mais precisou saber que o controle mudou de cara.
 */
function marcarGiro() {
  const valor = giroPadrao();
  for (const op of giroOpcoes) {
    op.setAttribute("aria-pressed", String(op.dataset.giro === valor));
  }
  for (const op of sentidoOpcoes) {
    op.setAttribute("aria-pressed", String(valor === "fixa" && Number(op.dataset.sentido) === sentidoUnico));
  }
}

for (const op of giroOpcoes) {
  escopo.ouvir(op, "click", () => {
    if (encaixeGiroTodasSelect.value === op.dataset.giro) return;
    encaixeGiroTodasSelect.value = op.dataset.giro;
    encaixeGiroTodasSelect.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

for (const op of sentidoOpcoes) {
  escopo.ouvir(op, "click", () => {
    sentidoUnico = Number(op.dataset.sentido);
    if (encaixeGiroTodasSelect.value !== "fixa") {
      encaixeGiroTodasSelect.value = "fixa";
      encaixeGiroTodasSelect.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    aplicarSentido();
    marcarGiro();
  });
}

/*
 * AQUI FICAVA O AVISO DO EIXO.
 *
 * Quando o vão de X e o de Y eram diferentes, uma nota aparecia no modal
 * explicando que o encaixe usaria só um deles — o maior. Ela saiu em
 * 2026-09-21, a pedido.
 *
 * O QUE ELA DIZIA CONTINUA VERDADE: o motor engorda a peça por um disco de
 * raio único, então um vão por eixo não tem como sair diferente hoje, e quem
 * decide é o `folgaPedida()` lá em cima — o maior dos dois. Só não é mais
 * dito na tela.
 */
escopo.ouvir(encaixeGiroTodasSelect, "change", marcarGiro);
escopo.ouvir(bordaCorBotao, "click", () => abrirCorDaBorda(!bordaCorCaixa.classList.contains("aberto")));
document.querySelectorAll("[data-borda-cor]").forEach((opcao) => {
  const escolher = () => { escolherCorDaBorda(opcao.dataset.bordaCor); abrirCorDaBorda(false); bordaCorBotao.focus(); };
  escopo.ouvir(opcao, "click", escolher);
  escopo.ouvir(opcao, "keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); escolher(); }
    if (e.key === "ArrowDown") { e.preventDefault(); (opcao.nextElementSibling || opcao).focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); (opcao.previousElementSibling || opcao).focus(); }
    // Esc fecha só a lista, não o modal Optmizar inteiro.
    if (e.key === "Escape") { e.stopPropagation(); abrirCorDaBorda(false); bordaCorBotao.focus(); }
    if (e.key === "Tab") abrirCorDaBorda(false);
  });
});
escopo.ouvir(document, "mousedown", (e) => {
  if (bordaCorCaixa.classList.contains("aberto") && !bordaCorCaixa.contains(e.target)) abrirCorDaBorda(false);
});
marcarCorDaBorda();

marcarGiro();

/*
 * ===========================================================================
 * OS AJUSTES DO ÚLTIMO OPTMIZAR VOLTAM NO PRÓXIMO
 * ===========================================================================
 *
 * O que foi confirmado no modal fica guardado na máquina, e é o que o modal
 * mostra da próxima vez — inclusive depois de fechar o programa. É o que
 * deixa a produção padronizada: o espaço e a largura de hoje são os de ontem,
 * a não ser que alguém mude de propósito. O arquivo e o porquê de não ser o
 * `localStorage` estão em `servidor/ajustes-encaixe-api.js`.
 *
 * O TEMPO só é guardado quando a pessoa o mexeu. Sem isso ele é sugerido
 * pelo tamanho do trabalho (`tempoSugerido`), e guardar a sugestão de um
 * serviço de duas peças prenderia o de duzentas no mesmo tempo curto.
 *
 * O projeto que chega com ajustes próprios (`mandarProjeto`) continua
 * mandando nos campos: é o ajuste daquele trabalho.
 */
function guardarAjustes() {
  const ajustes = {
    largura: Number(encaixeLarguraInput.value),
    espaco: Number(encaixeEspacoInput.value),
    espacoY: Number(encaixeEspacoYInput.value),
    borda: bordaPedida(),
    bordaCor: corDaBordaEscolhida,
    giro: encaixeGiroTodasSelect.value,
    sentido: sentidoUnico,
    comprimento: Number(encaixeComprimentoInput.value) || 0,
    mesaDeCorte,
    // Em segundos, com nome novo: o `tempo` antigo (10–300 s da sugestão)
    // não volta por cima do padrão de 5 min.
    tempoS: tempoAjustadoPeloUsuario ? tempoDeProcuraS() : null,
  };
  // Sem esperar e sem aviso: falhar em guardar não pode atrasar o encaixe,
  // só faz o próximo modal abrir como abria antes.
  fetch("/api/encaixe/ajustes", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ajustes),
  }).catch(() => {});
}

async function lerAjustesGuardados() {
  let ajustes;
  try {
    const resposta = await fetch("/api/encaixe/ajustes");
    if (!resposta.ok) return;
    ajustes = await resposta.json();
  } catch {
    return;
  }
  if (ajustes.mesaDeCorte) mesaDeCorte = ajustes.mesaDeCorte;
  // Quem já abriu o modal e está digitando não perde o que digitou.
  if (ajustesAberto()) return;
  if (ajustes.largura) encaixeLarguraInput.value = ajustes.largura;
  if (ajustes.espaco !== undefined) encaixeEspacoInput.value = ajustes.espaco;
  if (ajustes.espacoY !== undefined) encaixeEspacoYInput.value = ajustes.espacoY;
  // O contorno NÃO volta do último encaixe: começa sempre em 0 (pedido do dono,
  // 2026-11-18). Esquecer um contorno ligado gastaria mídia sem ninguém ver.
  if (ajustes.bordaCor) escolherCorDaBorda(ajustes.bordaCor, { aoVivo: false });
  if (ajustes.comprimento !== undefined) encaixeComprimentoInput.value = bancadaGuardada(ajustes.comprimento) || "";
  if (SENTIDOS.includes(ajustes.sentido)) sentidoUnico = ajustes.sentido;
  if (ajustes.giro) encaixeGiroTodasSelect.value = ajustes.giro;
  marcarGiro();
  if (ajustes.tempoS > 0) {
    encaixeTempoInput.value = String(Math.round((ajustes.tempoS / 60) * 10) / 10);
    tempoAjustadoPeloUsuario = true;
  }
  atualizarPainelDoTrabalho();
}

void lerAjustesGuardados();

/*
 * Aqui morava a TELA DE MOLDES, em ~1.400 linhas imperativas: a estante, o
 * passo a passo de criar molde e o painel de arte, com sete variáveis de
 * módulo guardando o que estava na tela e um `renderX()` chamado à mão depois
 * de cada mexida. Ela foi para o React:
 *
 *   `src/telas/Moldes.tsx`                    a estante
 *   `src/telas/moldes/EditorDeMolde.tsx`      o passo a passo
 *   `src/telas/moldes/EnvioParaEncaixe.tsx`   a arte, a prévia e o envio
 *   `src/telas/moldes/vocabulario.ts`         os tipos, os papéis e as frases
 *   `src/api/moldes.ts`                       a conversa com o servidor
 *
 * Duas coisas desceram para lugares compartilhados no caminho, porque o
 * Encaixe — que continua aqui — também as usa: `motores/nomeDeArquivo.js` (o
 * "5x" no nome do arquivo) e `utils/coresDePeca.ts` (as dez cores das peças).
 *
 * O que ficou deste lado é a ponte `mandarMolde`, no objeto de controle.
 */

/*
 * Aqui morava a TELA DE PROJETOS, em 620 linhas imperativas: `innerHTML` para
 * a estante, `getElementById` para cada campo do editor, e uma lista de peças
 * de módulo que o DOM e o objeto tentavam manter iguais. Ela foi para o React:
 * `src/telas/Projetos.tsx` tem a tela e o estado, `src/api/projetos.ts` tem a
 * conversa com o servidor, e `medidasDoArquivo` desceu para
 * `src/motores/medidaDoArquivo.js`, onde já morava a leitura irmã dela.
 *
 * O que ficou deste lado é a ponte `mandarProjeto` (lá embaixo, no objeto de
 * controle): o Encaixe ainda é imperativo, então quem leva um projeto até ele
 * ainda passa por aqui.
 */

/*
 * Aqui morava a TELA DE COR, em 352 linhas imperativas. Ela foi para o React
 * (`src/telas/Cor.tsx`) e depois saiu do programa, em 2026-09-21 — junto com
 * as de Vetor e Imagem. O aviso de cor do próprio Encaixe (`seloDeCor`)
 * não dependia dela e ficou.
 *
 * A ponte `adicionarArquivos` continua no objeto de controle lá embaixo: era
 * por ela que a Cor entregava as artes ao Encaixe, e é a porta que uma tela
 * React usaria para fazer o mesmo.
 */

return {
 /*
  * A ponte com a tela de Cor, que é React.
  *
  * Ela recebe as artes, conserta a cor e entrega o trabalho todo ao Encaixe —
  * inclusive o que já estava certo, porque quem chegou lá trouxe o trabalho
  * inteiro e mandar a pessoa arrastar de novo o que não precisava de conserto
  * seria devolver o trabalho que aquela tela existe para poupar.
  *
  * É a única função deste controlador que alguém de fora chama. Vai pelo
  * objeto de controle, e não por um evento, porque quem entrega precisa saber
  * QUANDO terminou: as artes são grandes, a leitura é assíncrona, e a Cor só
  * limpa a própria lista depois que o Encaixe aceitou tudo.
  */
 adicionarArquivos,

 /*
  * A ponte com a tela de Projetos, que é React.
  *
  * Ela manda o projeto inteiro: os ajustes guardados vão para os campos do
  * Encaixe e as artes entram na lista, já sem fundo. Os AJUSTES VÃO ANTES das
  * peças, e não é detalhe — o giro de cada peça é lido do seletor geral no
  * momento em que ela entra, então inverter a ordem faria o projeto voltar com
  * o giro da última vez em vez do que ele guarda.
  *
  * Escrever nos campos com `value` é o que existe enquanto o Encaixe for
  * dirigido por `getElementById`. Quando ele virar React, os ajustes viram
  * estado e esta função some junto com o arquivo.
  *
  * A PERGUNTA DO PEDIDO VEM ANTES DOS AJUSTES: quem desiste não pode ficar
  * com a largura do tecido, a folga e o giro do projeto na lista que já
  * estava montada — o próximo "Optmizar" sairia na largura errada.
  */
 /*
  * A ponte com a tela de Moldes, que é React.
  *
  * As peças chegam com a arte JÁ DESENHADA dentro do contorno (o `desenho` de
  * cada uma), no dpi que a pessoa escolheu. Desenhar é caro e é trabalho de
  * tela — quem tem a arte na mão e o ajuste aberto é aquela tela; aqui só
  * entra na lista o que ela montou. A peça que chega sem `desenho` vale como
  * contorno pintado, que é o bastante para calcular o encaixe.
  */
 async mandarMolde({ nome, tamanho, pecas, unidades }) {
   await mandarMoldeParaOEncaixe(nome, tamanho, pecas, unidades);
 },

 async mandarProjeto({ nome, pecas, unidades, ajustes, novaArea = false }) {
   if (carregamentoAtivo) throw new Error("Aguarde o trabalho atual terminar antes de enviar mais peças.");
   // A Reposição pede área própria. Com a área da vez vazia, ela mesma serve
   // (e ganha o nome); com trabalho nela, abre outra ao lado.
   if (novaArea) {
     if (pecasEncaixe.length || ultimoResultado) {
       if (!abrirAreaNova(nome)) throw new Error("Aguarde o trabalho atual terminar antes de enviar mais peças.");
     } else {
       areaDaVez().nome = nome;
       renderAreas();
     }
   }
   // Sem pergunta: numa lista vazia vale o pedido guardado de cada peça (a
   // Reposição traz); numa lista com peças, tudo cai no pedido do último lote
   // — o P1 de um rolo antigo não é o P1 de hoje (`pedidosDaReposicao`).
   const pedidos = pedidosDaReposicao(pecasEncaixe, pecas, ultimoPedido(pecasEncaixe));

   const escrever = (campo, valor) => {
     if (!campo || valor === null || valor === "" || !Number.isFinite(Number(valor))) return;
     campo.value = valor;
   };
   escrever(encaixeLarguraInput, ajustes.larguraTecido);
   escrever(encaixeEspacoInput, ajustes.espaco);
   escrever(encaixeEspacoYInput, ajustes.espaco);
   escrever(encaixeComprimentoInput, ajustes.comprimentoBancada);
   if (encaixeGiroTodasSelect && ajustes.giro) encaixeGiroTodasSelect.value = ajustes.giro;

   /*
    * Uma pausa curta para a aba do Encaixe aparecer antes de o trabalho pesado
    * começar. É `setTimeout`, e NÃO `requestAnimationFrame`: rAF só dispara
    * quando a página está sendo pintada, então numa aba em segundo plano (ou
    * com a janela minimizada) a espera nunca terminava e o envio ficava
    * pendurado para sempre, sem erro nenhum na tela.
    */
   await new Promise((seguir) => setTimeout(seguir, 60));
   await mandarProjetoParaOEncaixe(nome, pecas, unidades, pedidos);
 },

 navegar(pagina) {
   document.dispatchEvent(new CustomEvent("optimize:trocou-de-tela", { detail: { pagina } }));
   raiz.dataset.tela = pagina;
   raiz.querySelectorAll(".page[data-page]").forEach(el => el.classList.toggle("active", el.dataset.page === pagina));
   if (pagina !== "encaixe") return;

   /*
    * CHEGOU AO ENCAIXE: REDESENHA.
    *
    * Enquanto a tela da vez era outra, este editor inteiro estava com
    * `hidden` (ver `Producao.tsx`) — e elemento escondido tem largura zero.
    * O primeiro desenho da mesa, lá no fim da montagem, saiu num canvas de
    * tamanho nenhum, e nada na tela acusava: a mesa ficava preta, sem grade,
    * até alguém apertar F5 ou arrastar a janela.
    *
    * Era o que acontecia com quem abria o programa no Moldes e clicava em
    * Encaixe — ou seja, com todo mundo. Quem abria direto em /encaixe via a
    * grade, porque ali a montagem acontecia com a tela já visível.
    *
    * `requestAnimationFrame` porque o `hidden` acabou de sair neste mesmo
    * ciclo: a conta do espaço só existe no quadro seguinte.
    */
   requestAnimationFrame(() => {
     if (ultimoResultado) renderResultado();
     else redesenharMesaVazia();
   });
 },
 /*
  * TEM TRABALHO GUARDADO?
  *
  * Quem pergunta é o `Producao.tsx`, ao sair do Encaixe: com trabalho, o
  * editor fica montado e escondido; sem trabalho, ele sai da página inteira.
  *
  * "Trabalho" é peça na lista ou risco pronto — as duas coisas que custam
  * minutos e que ninguém quer refazer por ter ido ver o Histórico. Os campos
  * de ajuste não contam: têm valor padrão e se preenchem de novo num
  * segundo.
  */
 temTrabalho() {
   // As outras abas contam: sair do Encaixe não pode jogar fora uma área guardada.
   return pecasEncaixe.length > 0 || !!ultimoResultado
     || areas.some((a) => a.estado && (a.estado.pecas.length > 0 || a.estado.resultado));
 },

 destruir() {
   pararBusca = true; escopo.destruir(); derrubarPool(); derrubarPoolPrepara();
   for (const p of pecasEncaixe) p.img?.close?.();
   for (const a of areas) for (const p of a.estado?.pecas || []) p.img?.close?.();
 }
};
} catch (erro) { escopo.destruir(); throw erro; }
}
