/**
 * ===========================================================================
 * A PORTA — a moldura de quem ainda não entrou
 * ===========================================================================
 *
 * Grafite, o risco de uma camiseta bem apagado e um cartão redondo por cima (a marca
 * está na barra da janela). Pedido do dono, 2026-12-27.
 *
 * Há várias telas antes de entrar — login, cadastro, senha, espera — e todas
 * usam esta moldura. O que muda entre elas é só o miolo do cartão
 * (`children`) e o pé dele (`rodape`).
 */

import {
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

import { Icone } from "../casca/Icone";
import { RiscoDeMoldes } from "./RiscoDeMoldes";

export function Porta({
  children,
  rodape,
  consumido = false,
  grande = false,
}: {
  /**
   * O cartão se desfaz: encolhe, desfoca e some, enquanto a entrada no
   * programa acende por cima (ver `telas/Entrada.tsx`).
   */
  consumido?: boolean;
  /** O cartão do login: três campos só, desenhados maiores. */
  grande?: boolean;
  /** O miolo do cartão. */
  children: ReactNode;
  /** O pé do cartão, debaixo de um traço. */
  rodape?: ReactNode;
}) {
  return (
    <div className="porta relative h-screen w-full overflow-hidden font-texto antialiased">
      <RiscoDeMoldes />

      <div className="relative flex h-full w-full justify-center overflow-y-auto px-6 py-8">
        {/*
          `my-auto`, E NÃO `items-center`: centrado pelo `items-center`, um
          cartão mais alto que a janela (o cadastro) tem o TOPO CORTADO, e a
          rolagem não alcança o que ficou acima do zero.
        */}
        <div className={`${consumido ? "consumido" : "entrada-sobe"} porta-cartao my-auto w-full ${grande ? "grande max-w-[420px]" : "max-w-[480px]"}`}>
          <div className="porta-folha">
            <div className="p-7">{children}</div>
            {rodape && <div className="porta-folha-pe px-7 py-4">{rodape}</div>}
          </div>
        </div>
      </div>

      {/* Quem liga para o suporte quase sempre está parado nesta tela. */}
      <span className="absolute bottom-3 left-4 text-[11.5px] text-tinta-apagada">Versão {__VERSAO__}</span>
    </div>
  );
}


/**
 * O CNPJ **ou** o CPF com máscara enquanto se digita.
 *
 * UM CAMPO SÓ, sem escolher o tipo antes. Onze dígitos viram
 * `529.982.247-25`; catorze viram `11.222.333/0001-81`. Como nenhum CPF tem
 * catorze dígitos e nenhum CNPJ tem onze, o tamanho decide sozinho — e um
 * seletor "CPF/CNPJ" seria um clique a mais para dizer o que o próprio número
 * já diz.
 *
 * NO CAMINHO ATÉ ONZE DÍGITOS a máscara é a do CPF, porque é o formato que os
 * dois compartilham no começo (`000.000.000`). Ao chegar no décimo segundo,
 * ela vira CNPJ inteira. O pulo é visível e é o certo: quem está digitando um
 * CNPJ vê a barra aparecer na hora em que ele deixa de caber num CPF.
 *
 * A máscara é só da TELA: o que viaja é o que a pessoa escreveu, e quem
 * normaliza e confere os dígitos verificadores é o servidor
 * (`domain/documento.ts`). Conferir aqui também daria duas respostas para a
 * mesma pergunta no dia em que uma das duas mudasse.
 */
export function mascararDocumento(texto: string): string {
  const d = texto.replace(/\D/g, "").slice(0, 14);

  if (d.length <= 11) {
    if (d.length <= 3) return d;
    if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
    if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }

  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/**
 * O CAMPO DA FOLHA — uma caixa com o rótulo DENTRO, em cima do que se digita,
 * e, na senha, o olho.
 *
 * O ícone (`icone`) fica à esquerda, em linha fina, e acende junto com o
 * rótulo quando o campo está em uso. A caixa inteira é clicável e acende em laranja no foco.
 *
 * `senha` liga o olho e cuida do `type` sozinho. Todo o resto vai direto para o `<input>`.
 */
export function Campo({
  rotulo,
  icone,
  senha = false,
  dica,
  acessorio,
  classe = "",
  className = "",
  ...props
}: {
  rotulo: string;
  icone?: string;
  senha?: boolean;
  /** Uma regra curta debaixo do campo ("Ao menos 8 caracteres"). */
  dica?: ReactNode;
  /** Algo à direita do rótulo, na mesma linha ("Esqueci a senha"). */
  acessorio?: ReactNode;
  /** Classe do bloco de fora (o `entrada-degrau`, por exemplo). */
  classe?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  const [aberta, setAberta] = useState(false);
  const idGerado = useId();
  const id = props.id ?? idGerado;

  return (
    <div className={`flex flex-col gap-2 ${classe}`}>
      {/*
        A caixa toda leva ao campo: o clique no rótulo ou na borda cai no
        `<input>`, que é onde a pessoa queria escrever.
      */}
      <div className={`porta-campo${icone ? " com-icone" : ""}`} onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          document.getElementById(id)?.focus();
        }
      }}>
        {icone && <Icone referencia={icone} className="porta-campo-icone" />}
        <label htmlFor={id} className="porta-campo-rotulo">
          {rotulo}
        </label>
        <input
          {...props}
          id={id}
          type={senha ? (aberta ? "text" : "password") : props.type}
          className={`porta-campo-entrada${senha ? " pr-10" : ""} ${className}`}
        />
        {/*
          O OLHO. Senha digitada errada às cegas é a causa mais comum de "não
          consigo entrar" — e no chão de fábrica, com teclado sujo e pressa,
          ver o que se escreveu poupa um telefonema.
        */}
        {senha && (
          <button
            type="button"
            onClick={() => setAberta((v) => !v)}
            title={aberta ? "Esconder a senha" : "Mostrar a senha"}
            aria-label={aberta ? "Esconder a senha" : "Mostrar a senha"}
            className="absolute right-2.5 bottom-2 grid size-8 place-items-center rounded-md text-tinta-apagada transition-colors hover:text-ambar"
          >
            <Icone referencia={aberta ? "icones.svg#eye-off" : "icones.svg#eye"} className="size-4" />
          </button>
        )}
      </div>
      {(dica || acessorio) && (
        <div className="flex items-baseline justify-between gap-3">
          {dica ? <span className="text-[11.5px] text-tinta-apagada">{dica}</span> : <span />}
          {acessorio}
        </div>
      )}
    </div>
  );
}

/**
 * O CABEÇALHO DA FOLHA: o título e uma linha dizendo o que se faz ali. `children` é o que
 * vem embaixo — a trilha dos passos, no cadastro.
 */
export function Cabecalho({
  titulo,
  subtitulo,
  children,
}: {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="entrada-degrau flex flex-col gap-5">
      <div>
        <h2 className="m-0 font-titulo text-[22px] leading-[1.15] text-tinta">
          {titulo}
        </h2>
        {subtitulo && (
          <p className="mt-1.5 mb-0 text-[13.5px] leading-relaxed text-tinta-fraca">{subtitulo}</p>
        )}
      </div>
      {children}
    </header>
  );
}

/**
 * O BOTÃO PRINCIPAL da folha: chapado, na cor da marca, com o texto no meio.
 * O ícone vem depois do texto e anda um pouco com o mouse em cima; enquanto
 * espera, o anel gira no lugar dele.
 *
 * `botao-entrar`, e NÃO `btn primary`: aquela classe vive em
 * `:where(.producao)`, e estas telas não estão dentro da produção. Ver
 * `estilo/entrada.css`.
 */
export function BotaoPrincipal({
  icone,
  esperando = false,
  children,
  className = "",
  ...props
}: {
  icone?: string;
  esperando?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="submit" {...props} className={`entrada-degrau botao-entrar w-full gap-2 text-[14.5px] ${className}`}>
      {esperando && <Icone referencia="icones.svg#loader-circle" className="gira size-4" />}
      {children}
      {icone && !esperando && <Icone referencia={icone} className="botao-entrar-icone size-4" />}
    </button>
  );
}

/**
 * O CANHOTO: a pergunta à esquerda e o caminho para a outra tela à direita.
 * É o mesmo desenho no login ("Ainda não tem conta?"), no cadastro e na senha
 * ("Já tem conta?"), para ir e voltar serem o mesmo gesto dos dois lados.
 */
export function Alternativa({
  pergunta,
  icone,
  children,
  onClick,
}: {
  pergunta: string;
  icone: string;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <span className="text-[13px] text-tinta-apagada">{pergunta}</span>
      <button
        type="button"
        onClick={onClick}
        className="group/alt flex items-center gap-2 border-0 bg-transparent p-0 text-[13.5px] text-ambar transition-colors hover:text-[var(--accent-bright)]"
      >
        <Icone referencia={icone} className="size-4" />
        <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-left-bottom bg-no-repeat pb-px transition-[background-size] duration-300 group-hover/alt:bg-[length:100%_1px]">
          {children}
        </span>
      </button>
    </div>
  );
}
