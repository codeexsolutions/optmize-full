/** Os campos do Corte: rótulo em cima, número com vírgula. */
import { useEffect, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

export const CAIXA = "h-9 w-full min-w-0 rounded-lg border border-linha bg-painel-suave px-2.5 text-[13px] text-tinta placeholder:text-tinta-apagada focus:border-[var(--accent-line)] focus:outline-none";

export function Campo({ rotulo, dica, className = "", children }: { rotulo: string; dica?: string; className?: string; children: ReactNode }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${className}`} title={dica}>
      <span className="text-[11.5px] text-tinta-fraca">{rotulo}</span>
      {children}
    </label>
  );
}
export const Texto = (p: InputHTMLAttributes<HTMLInputElement>) => <input type="text" {...p} className={CAIXA} />;
export const Escolha = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={CAIXA} />;

const escrever = (n: number) => (Number.isFinite(n) ? String(n).replace(".", ",") : "");

/** Vazio vira 0. O que não é número volta ao último valor ao sair do campo. */
export function Numero({ valor, aoMudar, inteiro, className = CAIXA, ...resto }: {
  valor: number; aoMudar: (n: number) => void; inteiro?: boolean; className?: string; "aria-label"?: string; disabled?: boolean; placeholder?: string;
}) {
  const [texto, setTexto] = useState(escrever(valor));
  const ler = (t: string) => (t.trim() === "" ? 0 : Number(t.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")));
  useEffect(() => { setTexto((t) => (ler(t) === valor && t !== "" ? t : escrever(valor))); }, [valor]);
  return (
    <input
      {...resto} type="text" inputMode={inteiro ? "numeric" : "decimal"} className={`${className} font-mono`} value={texto}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setTexto(e.target.value);
        const n = ler(e.target.value);
        if (Number.isFinite(n) && n >= 0) aoMudar(inteiro ? Math.floor(n) : n);
      }}
      onBlur={() => setTexto(escrever(valor))}
    />
  );
}

export const n = (v: number, casas = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
export const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));
