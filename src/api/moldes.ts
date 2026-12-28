/**
 * OS TIPOS DO MOLDE — o contorno em centímetros, as peças e as marcações.
 *
 * A estante de Moldes saiu do programa em 2026-12-27; os moldes que os clientes
 * guardaram continuam no banco, com a rota `servidor/moldes-api.js`. Estes tipos
 * servem à camiseta de exemplo (`telas/moldes/exemplo.ts`), usada pelo
 * Digitalizar e pela tela de entrar.
 */

/** Um nó do contorno, com as alças da curva que entra e da que sai. */
export interface NoDoRisco {
  x: number;
  y: number;
  entrada: { x: number; y: number };
  saida: { x: number; y: number };
  canto?: boolean;
  /** O trecho deste nó até o seguinte é reta, e não curva. */
  retaDepois?: boolean;
  /** Nó simétrico (as duas alças do mesmo tamanho). Sem o campo, e sem `canto`, o nó é suave. */
  simetrico?: boolean;
  /** Nó liso automático: a abertura de cada lado e o giro (ver `motores/edicaoDeNos.js`). */
  auto?: { antes: number; depois: number; giro: number };
}

/** Um ponto do contorno, em centímetros. */
export type Ponto = { x: number; y: number };

/** Rascunho: acabou de sair do Digitalizar e ainda não vai ao Encaixe. */
export type SituacaoDoMolde = "rascunho" | "pronto";

/** As marcações da Montagem. Ver `motores/montagem.js`. */
export interface Marcacoes {
  /** Margem de costura em cm. 0 = o risco já é o corte. */
  margem: number;
  espelhar: boolean;
  /** Centro, ângulo em graus (0 = vertical) e comprimento, em cm. */
  fio: { x: number; y: number; angulo: number; comprimento: number };
  /** Presos ao traço: trecho que começa no nó `no`, em `t` (0..1). */
  piques: { no: number; t: number; profundidade: number }[];
  pontos: Ponto[];
}

/** Um tamanho da grade, com a cor em que a Audaces o desenha. */
export interface TamanhoDoMolde {
  nome: string;
  /** `#rrggbb`. */
  cor: string;
  ordem: number;
  /** O tamanho de onde os outros foram graduados. Um só por molde. */
  base: boolean;
}

/** Quanto um ponto anda, em cm (x para a direita, y para baixo). */
export interface Deslocamento { dx: number; dy: number }

/** A regra de um nó. Ver `motores/graduacao.js`. */
export type RegraDeGraduacao =
  | { no: number; modo: "igual"; passo: Deslocamento }
  | { no: number; modo: "porTamanho"; deslocamentos: Record<string, Deslocamento> };

/** A graduação de uma peça, guardada na linha do tamanho base. */
export interface Graduacao {
  jeito: "pontos" | "porcentagem" | "medida";
  regras: RegraDeGraduacao[];
  /** % por tamanho, no jeito "porcentagem" (o de antes; igual nos dois sentidos). */
  porcentagem: number;
  /** A peça inteira em cm por tamanho, no jeito "medida": o salto da largura e o da altura. */
  medida?: { largura: number; altura: number };
  /** Regras perdidas quando nós do base foram apagados (a tela avisa). */
  perdidos?: number;
}

/** Uma peça do molde: o contorno de UMA parte, num tamanho. */
export interface PecaDoMolde {
  id?: number;
  tamanho: string;
  /** "frente", "costas", "manga direita"… — é por ele que a arte encontra a peça. */
  papel: string;
  nome: string;
  quantidade: number;
  largura: number;
  altura: number;
  contorno: Ponto[];
  furos: Ponto[][];
  origem: string | null;
  nos?: NoDoRisco[] | null;
  marcacoes?: Marcacoes | null;
  ordem?: number;
  /** Linhas com o mesmo grupo são a mesma peça em tamanhos diferentes. */
  grupo?: number | null;
  /** Só na linha do base: a regra que gera os outros tamanhos. */
  graduacao?: Graduacao | null;
}

export interface MoldeParaGravar {
  nome: string;
  observacoes: string;
  situacao?: SituacaoDoMolde;
  pecas: Omit<PecaDoMolde, "id">[];
  /** Sem o campo, o servidor mantém a grade guardada (o passo a passo antigo). */
  tamanhos?: TamanhoDoMolde[];
  /** A linha em volta da peça, em mm. Sem o campo, o servidor mantém a guardada. */
  linha?: number;
}
