/**
 * ===========================================================================
 * ESPERA — a conta entrou, mas ainda não pode trabalhar
 * ===========================================================================
 *
 * O programa tinha dois estados: fora (tela de entrar) e dentro (o Optmize
 * inteiro). Faltava este terceiro, e a falta era visível de fora: quem
 * cadastrava num plano pago entrava e via o programa completo, com a
 * assinatura pendente — enquanto a tela de cadastro prometia, com todas as
 * letras, que o plano seria liberado quando a CodeEx confirmasse o pagamento.
 *
 * ---------------------------------------------------------------------------
 * POR QUE UMA TELA, E NÃO UM AVISO POR CIMA DO PROGRAMA
 * ---------------------------------------------------------------------------
 *
 * Porque um aviso se fecha, e o que está por trás dele funciona. Quem abre o
 * Optmize para encaixar um pedido e encontra o programa inteiro atrás de uma
 * tarja entende que pode trabalhar — e trabalha, até esbarrar na primeira
 * operação que o servidor recusa, no meio do serviço. A tela cheia responde a
 * pergunta antes de o trabalho começar.
 *
 * ---------------------------------------------------------------------------
 * O QUE ELA NÃO DECIDE
 * ---------------------------------------------------------------------------
 *
 * Nada. Quem diz se a conta pode trabalhar, e quanto ela deve, é o backend.
 * Esta tela desenha o Pix que ele mandou, pergunta se caiu, e dá o caminho de
 * falar com quem resolve.
 *
 * E ELA NÃO É SEGURANÇA — pelo mesmo motivo que a tela de entrar não é: é a
 * TELA que se esconde. A trava de verdade é no servidor, a cada operação que
 * depende dele. Esta aqui existe para ser honesta com quem está esperando, e
 * não para impedir quem quiser contornar.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { Icone } from "../casca/Icone";
import type { Acesso } from "../casca/usuario";
import { Porta } from "./Porta";

/** O contato de quem resolve. O mesmo que a tela de cadastro já dava. */
const CONTATO = "@codeexsolutions";

/** De quanto em quanto tempo a tela pergunta se o Pix caiu. */
const PERGUNTA_MS = 4000;

/** O Pix do plano, como o backend o mandou (`FaturaService.cobrancaDoBloqueio`). */
interface Cobranca {
  id: string;
  plano: string;
  totalCents: number;
  qrCode: string;
  qrCodeImage: string;
  link: string | null;
}

const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function Espera({
  acesso,
  nome,
  aoConferir,
  aoSair,
}: {
  acesso: Acesso;
  /** Nome de quem entrou — a tela fala com a pessoa, não com "o usuário". */
  nome: string;
  /** Pergunta de novo ao servidor e relê a sessão. */
  aoConferir: () => Promise<void>;
  aoSair: () => void;
}) {
  const [conferindo, setConferindo] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [erroDoPagamento, setErroDoPagamento] = useState<string | null>(null);
  const [cobranca, setCobranca] = useState<Cobranca | null>(null);
  const [gerando, setGerando] = useState(!acesso.pendente);
  /** O Mercado Pago falhou agora, e vale tentar de novo. */
  const [falhouOPix, setFalhouOPix] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const confere = useRef(aoConferir);
  confere.current = aoConferir;

  /*
    DUAS ESPERAS DIFERENTES, e a diferença é o que a pessoa faz a seguir.

    `pendente` é "está na mão da CodeEx": pagou, ou escolheu o plano por
    crédito, e falta alguém liberar. Não há nada a fazer além de avisar.

    O outro caso é "está na sua mão": a assinatura não foi acertada. Mandar as
    duas ao mesmo lugar faria metade das pessoas esperar por um telefonema que
    não vai vir, porque quem tem de agir são elas.
  */
  const naMaoDeles = acesso.pendente;

  /*
    A COBRANÇA SAI SOZINHA ao abrir a tela. O backend reaproveita a que estiver
    em aberto, então abrir o programa de novo mostra o mesmo Pix. Quando não há
    Pix para esta conta (funcionário, plano vitalício, backend antigo), a tela
    fica como era: o checkout, se houver, e o contato.
  */
  const gerarPix = useCallback(async () => {
    setGerando(true);
    setFalhouOPix(false);
    try {
      const resposta = await fetch("/api/sessao/cobranca", { method: "POST" });
      const dados = await resposta.json().catch(() => ({}));
      if (resposta.ok && dados.cobranca) setCobranca(dados.cobranca);
      // Sem cobrança: a conta já está liberada, e a conferência abre o programa.
      else if (resposta.ok) await confere.current();
      else setFalhouOPix(resposta.status >= 500);
    } catch {
      setFalhouOPix(true);
    } finally {
      setGerando(false);
    }
  }, []);

  useEffect(() => {
    if (!naMaoDeles) gerarPix();
  }, [naMaoDeles, gerarPix]);

  // Enquanto o QR está na tela: "já caiu?". Pago, o programa abre sozinho.
  const idDaCobranca = cobranca?.id;
  useEffect(() => {
    if (!idDaCobranca) return;
    const relogio = setInterval(async () => {
      try {
        const resposta = await fetch(`/api/sessao/cobranca/${encodeURIComponent(idDaCobranca)}`);
        const dados = await resposta.json();
        if (resposta.ok && dados.pago) await confere.current();
      } catch {
        /* rede instável: pergunta de novo no próximo tique */
      }
    }, PERGUNTA_MS);
    return () => clearInterval(relogio);
  }, [idDaCobranca]);

  async function copiar() {
    if (!cobranca) return;
    try {
      await navigator.clipboard.writeText(cobranca.qrCode);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* sem área de transferência: o QR continua na tela */
    }
  }

  /** Plano que se paga pelo checkout — só quando não há Pix na tela. */
  const podePagar = !naMaoDeles && !cobranca && !gerando && Boolean(acesso.podePagar);

  async function pagar() {
    if (pagando) return;
    setPagando(true);
    setErroDoPagamento(null);
    try {
      const resposta = await fetch("/api/sessao/pagar", { method: "POST" });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) setErroDoPagamento(dados.message || "Não foi possível abrir o pagamento.");
      // Já liberado (sem link): a conferência abaixo tira a pessoa daqui.
      else if (!dados.checkoutUrl) await aoConferir();
    } catch {
      setErroDoPagamento("O Optmize não respondeu. Tente de novo.");
    } finally {
      setPagando(false);
    }
  }

  async function conferir() {
    if (conferindo) return;
    setConferindo(true);
    try {
      await aoConferir();
    } finally {
      setConferindo(false);
    }
  }

  return (
    <Porta
      rodape={
        <button
          type="button"
          onClick={aoSair}
          className="mt-5 flex w-full items-center justify-center gap-2 border-0 bg-transparent p-0 text-[13px] text-tinta-apagada transition-colors hover:text-ambar"
        >
          <Icone referencia="icones.svg#log-out" className="size-4" />
          Sair desta conta
        </button>
      }
    >
      <div className="flex flex-col gap-5 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-[var(--accent-line)] bg-[var(--accent-soft)]">
          <Icone
            referencia={naMaoDeles ? "icones.svg#clock" : "icones.svg#info"}
            className="size-7 text-ambar"
          />
        </span>

        <div>
          <h2 className="m-0 font-titulo text-xl  text-tinta">
            {naMaoDeles ? "Estamos liberando a sua conta" : "Falta acertar o plano"}
          </h2>
          <p className="mt-2 mb-0 text-[13.5px] leading-relaxed text-tinta-fraca">
            {naMaoDeles
              ? `${nome}, o seu cadastro chegou aqui. Assim que a CodeEx Solutions confirmar, o Optmize abre — não é preciso instalar nada de novo.`
              : `${nome}, fale com a CodeEx Solutions.`}
          </p>
        </div>

        {gerando && (
          <p className="m-0 flex items-center justify-center gap-2 text-[13px] text-tinta-fraca">
            <Icone referencia="icones.svg#loader-circle" className="size-4 animate-spin text-ambar" />
            Gerando o Pix…
          </p>
        )}

        {cobranca && (
          <div className="flex flex-col items-center gap-3">
            <p className="m-0 font-titulo text-2xl text-ambar">{reais(cobranca.totalCents)}</p>
            <img src={cobranca.qrCodeImage} alt="QR Code do Pix" className="size-44 rounded-xl bg-white p-2" />
            <button type="button" onClick={copiar} className="botao-entrar w-full gap-2 px-4 text-[15px]">
              <Icone referencia="icones.svg#qr-code" className="size-4" />
              {copiado ? "Copiado!" : "Copiar Pix copia e cola"}
            </button>
            <p className="m-0 text-[12px] text-tinta-apagada">
              Pago o Pix, o programa abre sozinho.
            </p>
          </div>
        )}

        {falhouOPix && (
          <button
            type="button"
            onClick={gerarPix}
            className="border-0 bg-transparent p-0 text-[13px] text-ambar"
          >
            Não foi possível gerar o Pix. Tentar de novo
          </button>
        )}

        {acesso.plano && (
          <p className="m-0 flex items-center justify-center gap-2 text-[12px] text-tinta-apagada">
            <Icone referencia="icones.svg#badge-check" className="size-3.5 text-ambar" />
            Plano: {cobranca?.plano || acesso.plano}
          </p>
        )}

        {podePagar && (
          <button
            type="button"
            onClick={pagar}
            disabled={pagando}
            className="botao-entrar w-full gap-2 px-4 text-[15px]"
          >
            <Icone referencia="icones.svg#external-link" className="size-4" />
            {pagando ? "Abrindo o pagamento…" : "Pagar agora"}
          </button>
        )}
        {erroDoPagamento && (
          <p className="m-0 text-[12.5px] text-[var(--danger)]">{erroDoPagamento}</p>
        )}

        {/*
          Com o pagamento na frente, o conferir vira o segundo botão —
          contornado, e não cheio: são dois passos, e o primeiro é pagar.
        */}
        <button
          type="button"
          onClick={conferir}
          disabled={conferindo}
          className={podePagar || cobranca
            ? "flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent-line)] bg-[var(--accent-soft)] px-4 py-3 text-[14px]  text-ambar transition-colors hover:border-[var(--accent)]"
            : "botao-entrar w-full gap-2 px-4 text-[15px]"}
        >
          <Icone referencia="icones.svg#refresh-cw" className="size-4" />
          {conferindo ? "Conferindo…" : podePagar || cobranca ? "Já paguei — conferir" : "Já liberaram — conferir de novo"}
        </button>

        <p className="m-0 text-[12px] leading-relaxed text-tinta-apagada">
          <span className="text-ambar">{CONTATO}</span>
        </p>
      </div>
    </Porta>
  );
}
