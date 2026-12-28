/**
 * O MOLDE LIDO DO ARQUIVO: DXF-AAMA, PLT (com o `.adsx`, se vier junto) ou só os
 * contornos. Serve às Modelagens do Corte e ao Encaixe, que reconhece o PLT solto
 * na lista (`producao/risco.js`).
 */
import type { P } from "../../api/corte";
import { lerAdsx } from "../../motores/audacesAdsx";
import { lerAama } from "../../motores/corteAama";
import { areaDoContorno, caixaDosPontos } from "../../motores/corteGeometria";
import { lerMoldeVetorial } from "../../motores/moldes";
import { agruparTamanhos, casarComOGabarito, lacosDoPLT, pecasDoAgrupamento } from "../../motores/pltGraduado";

export type Laco = { pontos: P[]; furos?: P[][]; caixa: { x0: number; y0: number; x1: number; y1: number }; largura: number; altura: number; area: number };
/** `porTamanho` usa a posição do tamanho na grade: renomear o tamanho não mexe na peça. */
export type Peca = { nome: string; quantidade: number; espelhar: boolean; deitar: boolean; usar: boolean; porTamanho: Record<string, Laco> };
export type Lido = { letras?: number; nome: string; origem: string; grade: string[]; base: number; pecas: Peca[]; avisos: string[] };

const GRADES: Record<number, string[]> = { 1: ["único"], 2: ["P", "M"], 3: ["P", "M", "G"], 4: ["P", "M", "G", "GG"], 5: ["PP", "P", "M", "G", "GG"], 6: ["PP", "P", "M", "G", "GG", "XG"] };
const gradePadrao = (q: number) => GRADES[q] ?? Array.from({ length: q }, (_, i) => `T${i + 1}`);

export function adivinharPapel(nome: string): string {
  const l = nome.toLowerCase();
  const achado = ([[/manga/, "manga"], [/frente|front/, "frente"], [/costa|back/, "costas"], [/gola|colar/, "gola"], [/punho/, "punho"],
    [/c[óo]s\b/, "cós"], [/bolso|pocket/, "bolso"], [/vista/, "vista"], [/forro/, "forro"]] as const).find(([r]) => r.test(l));
  return achado ? achado[1] : "outro";
}

const semExtensao = (nome: string) => nome.replace(/\.[^.]+$/, "");
/** Par por padrão quando a quantidade é par: espelhar peça simétrica não muda nada. */
const pecaLida = (p: any, grade: string[]): Peca => ({
  nome: p.nome, quantidade: p.quantidade, espelhar: p.espelhar ?? p.quantidade % 2 === 0, deitar: false, usar: true,
  porTamanho: Object.fromEntries(grade.map((t, i) => [String(i), p.porTamanho[t]]).filter(([, l]) => l)),
});

/** Menos que isto (cm²) no arquivo que não nomeia as peças costuma ser letra desenhada, e não peça. */
export const AREA_DE_LETRA = 50;
/** Grandes primeiro; as miúdas entram desmarcadas, à vista, para a pessoa decidir. */
function separarLetras(l: Lido): Lido {
  const area = (p: Peca) => Math.max(...Object.values(p.porTamanho).map((x) => x.area));
  const pecas = l.pecas.map((p) => (area(p) < AREA_DE_LETRA ? { ...p, usar: false } : p)).sort((a, b) => area(b) - area(a));
  const fora = pecas.filter((p) => !p.usar).length;
  return { ...l, pecas, letras: fora };
}

export async function lerArquivos(arquivos: File[]): Promise<Lido> {
  const achar = (r: RegExp) => arquivos.find((a) => r.test(a.name));
  const adsx = achar(/\.adsx$/i);
  const desenho = achar(/\.(dxf|plt|hpgl|svg|pdf)$/i);
  if (!desenho) {
    throw new Error(adsx || achar(/\.ads$/i)
      ? "O arquivo da Audaces sozinho não traz os contornos. Exporte também o PLT (ou o DXF-AAMA) do mesmo modelo e escolha os dois juntos."
      : "Escolha um DXF, PLT, SVG ou PDF do molde.");
  }
  if (/\.dxf$/i.test(desenho.name)) {
    const a = lerAama(await desenho.text()) as any;
    if (a.erro) throw new Error(a.erro);
    if (!a.naoEhAama) {
      return { nome: a.nome || semExtensao(desenho.name), origem: "DXF-AAMA", grade: a.tamanhos, base: a.tamanhos.indexOf(a.base), pecas: a.pecas.map((p: any) => pecaLida(p, a.tamanhos)), avisos: a.avisos };
    }
  }
  if (/\.(plt|hpgl)$/i.test(desenho.name)) {
    const bytes = new Uint8Array(await desenho.arrayBuffer());
    // O PE do HP-GL usa bytes acima de 127: lê como 8 bits, e não como UTF-8.
    let texto = "";
    for (let i = 0; i < bytes.length; i += 8192) texto += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const r = lacosDoPLT(texto) as any;
    if (r.erro) throw new Error(r.erro);
    const avisos: string[] = [...(r.avisos ?? [])];
    if (adsx) {
      const g = await lerAdsx(new Uint8Array(await adsx.arrayBuffer())) as any;
      if (!g.erro) {
        const c = casarComOGabarito(r.lacos, g) as any;
        const avulsas = c.semDono.map((l: Laco, i: number) => ({ nome: `Avulsa ${i + 1}`, quantidade: 1, porTamanho: Object.fromEntries(g.tamanhos.map((t: string) => [t, l])) }));
        const pecas = [...c.pecas.map((p: any) => pecaLida(p, g.tamanhos)), ...avulsas.map((p: any) => ({ ...pecaLida(p, g.tamanhos), usar: false }))];
        return { nome: g.nome || semExtensao(desenho.name), origem: "PLT + ADSX", grade: g.tamanhos, base: Math.max(0, g.tamanhos.indexOf(g.base)), pecas, avisos: [...avisos, ...c.avisos] };
      }
      avisos.push(`O .adsx não serviu: ${g.erro}`);
    }
    const agrupado = agruparTamanhos(r.lacos) as any;
    // Sem tamanhos uns sobre os outros é um arquivo de peças lado a lado: segue para
    // o leitor geral, que deixa as letras desenhadas presas à peça delas.
    if (agrupado.tamanhos > 1) {
    const grade = gradePadrao(agrupado.tamanhos);
    avisos.push("O PLT não diz o nome das peças, a quantidade nem os tamanhos: eles foram agrupados pela forma. Confira cada peça.");
    return separarLetras({ nome: semExtensao(desenho.name), origem: "PLT", grade, base: Math.floor((grade.length - 1) / 2), pecas: (pecasDoAgrupamento(agrupado, grade) as any[]).map((p) => pecaLida(p, grade)), avisos });
    }
  }
  const r = await lerMoldeVetorial(desenho) as any;
  if (r.erro) throw new Error(r.erro);
  const pecas = r.moldes.map((m: any) => {
    const caixa = caixaDosPontos(m.contorno);
    return pecaLida({ nome: m.nome, quantidade: 1, porTamanho: { único: { pontos: m.contorno, furos: m.furos, caixa, largura: m.largura, altura: m.altura, area: areaDoContorno(m.contorno) } } }, ["único"]);
  });
  return separarLetras({ nome: semExtensao(desenho.name), origem: r.formato, grade: ["único"], base: 0, pecas, avisos: [...(r.avisos ?? []), "Este arquivo não diz os tamanhos: cada contorno entrou como uma peça de tamanho único."] });
}
