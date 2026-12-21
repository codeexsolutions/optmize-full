/**
 * ===========================================================================
 * A COBRANÇA DO DIA 10 — um modal por cima do programa, que NÃO tranca nada
 * ===========================================================================
 *
 * Desde 2026-12-20 ninguém cai por falta de pagamento: todo cliente vence no
 * dia 10, e passado o dia sem a mensalidade o backend diz `paymentDue` — o
 * programa abre normalmente e este modal aparece na frente, com o Pix.
 *
 * Fechar é "pagar depois": o modal some até o dia seguinte (guardado nesta
 * máquina), e volta enquanto a fatura estiver em aberto. Pago o Pix, a sessão
 * é conferida de novo e ele some sozinho.
 *
 * Quem decide se há cobrança, e de quanto, é o backend
 * (`FaturaService.cobrancaDoBloqueio`); aqui só se desenha o que veio.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { Icone } from "./Icone";
import { Modal } from "./Modal";

/** De quanto em quanto tempo o modal pergunta se o Pix caiu. */
const PERGUNTA_MS = 4000;
/** Onde fica o "pagar depois" — o dia em que a pessoa fechou o modal. */
const ADIADO = "optmize:cobranca-adiada-em";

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

const hoje = () => new Date().toLocaleDateString("sv-SE");

function adiadoHoje(): boolean {
  try {
    return localStorage.getItem(ADIADO) === hoje();
  } catch {
    return false;
  }
}

export function CobrancaDoDia10({
  aoConferir,
}: {
  /** Pergunta de novo ao servidor; pago, o `cobrar` some e o modal fecha. */
  aoConferir: () => Promise<void>;
}) {
  const [aberto, setAberto] = useState(() => !adiadoHoje());
  const [cobranca, setCobranca] = useState<Cobranca | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [pago, setPago] = useState(false);
  const confere = useRef(aoConferir);
  confere.current = aoConferir;

  const gerarPix = useCallback(async () => {
    setGerando(true);
    setErro(null);
    try {
      const resposta = await fetch("/api/sessao/cobranca", { method: "POST" });
      const dados = await resposta.json().catch(() => ({}));
      if (resposta.ok && dados.cobranca) setCobranca(dados.cobranca);
      // Sem cobrança: já foi paga por outro caminho.
      else if (resposta.ok) await confere.current();
      else setErro(dados.message || "Não foi possível gerar o Pix agora.");
    } catch {
      setErro("O Optmize não conseguiu falar com o servidor. Confira a internet.");
    } finally {
      setGerando(false);
    }
  }, []);

  useEffect(() => {
    if (aberto && !cobranca) gerarPix();
  }, [aberto, cobranca, gerarPix]);

  // Enquanto o QR está na tela: "já caiu?".
  const idDaCobranca = aberto ? cobranca?.id : undefined;
  useEffect(() => {
    if (!idDaCobranca) return;
    const relogio = setInterval(async () => {
      try {
        const resposta = await fetch(`/api/sessao/cobranca/${encodeURIComponent(idDaCobranca)}`);
        const dados = await resposta.json();
        if (resposta.ok && dados.pago) {
          setPago(true);
          clearInterval(relogio);
          setTimeout(() => confere.current(), 1800);
        }
      } catch {
        /* rede instável: pergunta de novo no próximo tique */
      }
    }, PERGUNTA_MS);
    return () => clearInterval(relogio);
  }, [idDaCobranca]);

  function pagarDepois() {
    try {
      localStorage.setItem(ADIADO, hoje());
    } catch {
      /* sem armazenamento: some só nesta abertura */
    }
    setAberto(false);
  }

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

  async function abrirNoNavegador() {
    if (!cobranca?.link) return;
    await fetch("/api/sessao/abrir-pagamento", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: cobranca.link }),
    }).catch(() => {});
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={pagarDepois}
      titulo={pago ? "Pagamento confirmado" : "Mensalidade do dia 10"}
      subtitulo={pago ? "Obrigado! Tudo certo até o próximo dia 10." : undefined}
      icone={pago ? "icones.svg#badge-check" : "icones.svg#qr-code"}
      largura={420}
      rodape={
        pago ? null : (
          <>
            <button
              type="button"
              onClick={pagarDepois}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] px-4 py-3 text-[14px] text-tinta-fraca transition-colors hover:border-[var(--accent-line)] hover:text-tinta"
            >
              Pagar depois
            </button>
            <button
              type="button"
              onClick={copiar}
              disabled={!cobranca}
              className="botao-entrar flex-1 gap-2 px-4 text-[14px]"
            >
              <Icone referencia="icones.svg#qr-code" className="size-4" />
              {copiado ? "Copiado!" : "Copiar Pix"}
            </button>
          </>
        )
      }
    >
      {pago ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-[var(--accent-soft)] text-ambar">
            <Icone referencia="icones.svg#check" className="size-8" />
          </span>
          <p className="m-0 text-[13.5px]">O Pix caiu. Pode fechar e seguir trabalhando.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[13.5px] leading-relaxed">
            A mensalidade do Optmize venceu no dia 10.
            Pague pelo Pix abaixo — a confirmação é automática.
          </p>

          <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-hover)] p-4">
            {cobranca ? (
              <>
                <div className="text-center">
                  <p className="m-0 text-[11.5px] uppercase tracking-wider text-tinta-apagada">{cobranca.plano}</p>
                  <p className="m-0 font-titulo text-[28px] leading-tight text-ambar">{reais(cobranca.totalCents)}</p>
                </div>
                <img src={cobranca.qrCodeImage} alt="QR Code do Pix" className="size-48 rounded-xl bg-white p-2" />
                <p className="m-0 flex items-center gap-1.5 text-[12px] text-tinta-apagada">
                  <Icone referencia="icones.svg#loader-circle" className="size-3.5 animate-spin text-ambar" />
                  Aguardando o pagamento…
                </p>
                {cobranca.link && (
                  <button
                    type="button"
                    onClick={abrirNoNavegador}
                    className="border-0 bg-transparent p-0 text-[12.5px] text-ambar hover:underline"
                  >
                    Pagar no Mercado Pago (cartão ou Pix)
                  </button>
                )}
              </>
            ) : gerando ? (
              <p className="m-0 flex items-center gap-2 py-16 text-[13px]">
                <Icone referencia="icones.svg#loader-circle" className="size-4 animate-spin text-ambar" />
                Gerando o Pix…
              </p>
            ) : (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <p className="m-0 text-[13px] text-[var(--danger)]">{erro}</p>
                <button type="button" onClick={gerarPix} className="border-0 bg-transparent p-0 text-[13px] text-ambar">
                  Tentar de novo
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
