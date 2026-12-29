/**
 * ===========================================================================
 * API DO ENCAIXE — a memória, os recordes e o PDF
 * ===========================================================================
 *
 * Três conversas com `servidor/encaixe-memoria.js` e `servidor/encaixe-pdf.js`:
 *
 *   MEMÓRIA    o que a busca aprendeu sobre trabalho PARECIDO — quais receitas
 *              deram certo, para a próxima busca começar mais esperta;
 *   GUARDADO   o melhor encaixe já conseguido para um trabalho IDÊNTICO, para
 *              não pagar de novo por um resultado que já existe;
 *   PDF        as artes na resolução de impressão e o desenho da página.
 *
 * ---------------------------------------------------------------------------
 * A REGRA QUE MANDA AQUI: FALHA DE REDE NUNCA DERRUBA O ENCAIXE
 * ---------------------------------------------------------------------------
 *
 * A memória MELHORA o resultado; ela não pode impedi-lo. Servidor reiniciando,
 * ocupado ou fora do ar significa apenas que a tela começa do zero e tenta
 * salvar na próxima vez — e por isso tudo aqui devolve `null` em vez de
 * estourar, e tem prazo (2,5 s) em vez de esperar para sempre.
 *
 * A exceção é o PDF: ali a pessoa PEDIU um arquivo, e não receber é uma
 * resposta que ela precisa ver. Aquele caminho estoura de propósito.
 */

/** Uma posição do encaixe, do jeito que ela vai para o banco. */
export interface PosicaoGuardada {
  indice: number;
  copia: number;
  x: number;
  y: number;
  rot: number;
  comMascara: boolean;
  bancada: number;
}

/**
 * O prazo das conversas com a memória.
 *
 * Curto de propósito: quem está esperando é a pessoa que apertou Optmizar, e
 * um servidor lento não pode virar uma tela parada.
 */
const PRAZO_MS = 2500;

async function pedir<T>(caminho: string, opcoes?: RequestInit): Promise<T | null> {
  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), PRAZO_MS);
  try {
    const resposta = await fetch(caminho, { ...opcoes, signal: controlador.signal });
    return resposta.ok ? ((await resposta.json()) as T) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const enviar = <T,>(caminho: string, dados: unknown) =>
  pedir<T>(caminho, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  });

/** Onde está o PDF que o servidor monta (ver `encaixeApi.pdf`). */
export interface AndamentoDoPdf {
  fase: "montando" | "conferindo" | "gravando";
  /** Peças já colocadas no PDF, de `total`. */
  feitas?: number;
  /** O motor ainda está abrindo as artes: `feitas` conta artes, e não peças. */
  preparando?: boolean;
  /** Quanto da ripagem já foi, de 0 a 1. */
  parte?: number;
  total?: number;
  /** Bytes do arquivo já gravados, de `totalBytes`. */
  bytes?: number;
  totalBytes?: number;
}

/** Pares pedido/tinta, de 0 a 1. */
export type CurvaDoRip = [number, number][];

/** Onde vai o branco ou o verniz. */
export interface CoberturaDoRip {
  mode: "solid" | "density" | "objects";
  level: number;
  /** Recuo da borda da arte, em mm; negativo avança. */
  choke: number;
}

/** Os ajustes de tinta do motor (`Ajustes`, em `motor-rip/src/main.rs`). */
export interface AjustesDoRip {
  intent: string;
  /** Soma máxima de C, M, Y e K, de 0 a 4. */
  totalLimit: number;
  /** C, M, Y e K, de 0 a 1. */
  limits: [number, number, number, number];
  white: CoberturaDoRip;
  varnish: CoberturaDoRip;
  mirror: boolean;
  /** C, M, Y, K, branco e verniz; a vazia segue a da máquina. */
  curves: CurvaDoRip[];
}

/** O que o motor sabe fazer neste computador (`/api/encaixe/motor`). */
export interface CatalogoDoMotor {
  modos: { id: string; nome: string; extensao: string; branco: boolean; verniz: boolean; larguraMm: number; fabrica: AjustesDoRip }[];
  /** `curvas`: as da máquina, por modo, só nos perfis com calibração medida. */
  perfis: { caminho: string; nome: string; arquivo: string; grupo: string; curvas: Record<string, CurvaDoRip[]> }[];
  /** A pasta de saída do RIP. */
  pasta: string;
}

/** O fim de uma ripagem. */
export interface Ripado {
  arquivo: string;
  avisos: string[];
}

/** Um pedido que, sem resposta boa, estoura com o recado do servidor. */
async function exigir<T>(caminho: string, opcoes?: RequestInit): Promise<T> {
  const resposta = await fetch(caminho, opcoes);
  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(corpo.error || "Feche e abra o Optmize.");
  return corpo as T;
}
const comJson = (corpo: object): RequestInit =>
  ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

export const encaixeApi = {
  motor: () => exigir<CatalogoDoMotor>("/api/encaixe/motor"),

  guardarPerfil: async (arquivo: File) =>
    (await exigir<{ caminho: string }>(`/api/encaixe/perfil?nome=${encodeURIComponent(arquivo.name)}`,
      { method: "POST", body: arquivo })).caminho,

  guardarPastaDeSaida: async (pasta: string) =>
    (await exigir<{ pasta: string }>("/api/encaixe/pasta-de-saida", comJson({ pasta }))).pasta,

  /** Mostra a pasta de saída no Windows. */
  abrirRipados: (arquivo?: string) => exigir("/api/encaixe/ripados", comJson({ arquivo })),

  /**
   * Ripa com as artes já enviadas. O arquivo passa de 1 GB por metro, então o
   * motor o grava direto na pasta dos ripados e aqui só se pergunta como vai.
   * `aoComecar` recebe o jeito de cancelar.
   */
  async rip(corpo: object, aoAndar: (a: AndamentoDoPdf) => void, aoComecar: (cancelar: () => void) => void): Promise<Ripado> {
    const pedido = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    await exigir("/api/encaixe/rip", comJson({ ...corpo, pedido }));
    aoComecar(() => { void exigir("/api/encaixe/rip-cancelar", comJson({ pedido })).catch(() => {}); });
    let perdidas = 0;
    for (;;) {
      await new Promise((r) => setTimeout(r, 300));
      let estado: Omit<AndamentoDoPdf, "fase"> & { fase?: string; arquivo?: string; avisos?: string[]; error?: string; cancelado?: boolean };
      try {
        estado = await exigir(`/api/encaixe/pdf-andamento?pedido=${pedido}`);
        // Sem notícia do pedido: o servidor reiniciou e a ripagem se foi com ele.
        perdidas = estado.fase ? 0 : perdidas + 1;
      } catch {
        estado = {};
        perdidas++;
      }
      if (perdidas > 20) throw new Error("O programa parou de responder no meio da ripagem.");
      if (estado.fase === "pronto") return { arquivo: estado.arquivo || "", avisos: estado.avisos || [] };
      if (estado.fase === "erro") throw Object.assign(new Error(estado.error || "A ripagem não terminou."), { cancelado: !!estado.cancelado });
      if (estado.fase) aoAndar(estado as AndamentoDoPdf);
    }
  },

  /** O que a busca aprendeu sobre trabalho parecido com este. */
  memoria: (assinatura: string) =>
    pedir<{ receitas?: unknown[] } | null>(`/api/encaixe/memoria?assinatura=${encodeURIComponent(assinatura)}`),

  /** Anota como foi este encaixe, para o próximo começar mais esperto. */
  anotarNaMemoria: (dados: unknown) => enviar<{ anotado?: boolean }>("/api/encaixe/memoria", dados),

  /** Quanto tempo procurar, pelos trabalhos parecidos já feitos nesta máquina. */
  tempoRecomendado: (pecas: number, formatos: number, largura: number) =>
    pedir<{ segundos: number; exemplos: number; faltam: number } | null>(
      `/api/encaixe/tempo-recomendado?pecas=${pecas}&formatos=${formatos}&largura=${largura}`),

  /** O melhor encaixe já conseguido para este trabalho exato. */
  async guardado(chave: string) {
    const r = await pedir<{ guardado: unknown }>(`/api/encaixe/guardado?chave=${encodeURIComponent(chave)}`);
    return r ? r.guardado : null;
  },

  guardar: (dados: unknown) => enviar("/api/encaixe/guardado", dados),

  /**
   * Cada arte sobe sozinha, em binário.
   *
   * Mandá-las dentro do JSON em base64 engordava tudo em um terço e derrubava
   * o servidor com arte de verdade.
   */
  /**
   * Manda uma arte, de pé e sem giro nenhum: o giro de cada peça vai na
   * posição, e o servidor o aplica na página. Devolve `false` quando o
   * servidor não consegue abrir o arquivo — aí quem chama manda a arte
   * desenhada no lugar.
   */
  /** As chaves das artes que o servidor ainda guarda desta sessão. */
  async artesDaSessao(sessao: string): Promise<Set<string>> {
    try {
      const resposta = await fetch(`/api/encaixe/artes-da-sessao?sessao=${encodeURIComponent(sessao)}`);
      if (!resposta.ok) return new Set();
      const { chaves } = await resposta.json();
      return new Set(Array.isArray(chaves) ? chaves : []);
    } catch {
      return new Set();
    }
  },

  async mandarArte(
    sessao: string,
    chave: string,
    arte: Blob,
    /** Os bytes desta arte que já subiram, a cada pedaço. */
    aoEnviar?: (enviados: number) => void,
  ): Promise<boolean> {
    const endereco = `/api/encaixe/arte?sessao=${encodeURIComponent(sessao)}`
      + `&chave=${encodeURIComponent(chave)}`;
    /*
     * XHR, e não `fetch`: o `fetch` não conta o envio, e é por esta conta que
     * o modal do Exportar mostra quantos MB das artes já subiram.
     */
    const { status, texto } = await new Promise<{ status: number; texto: string }>((pronto, falhou) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", endereco);
      xhr.upload.onprogress = (e) => aoEnviar?.(e.loaded);
      xhr.onload = () => pronto({ status: xhr.status, texto: xhr.responseText });
      xhr.onerror = () => falhou(new Error("uma das artes não pôde ser enviada: o arquivo mudou no disco ou o programa parou de responder. Coloque a arte de novo na lista."));
      xhr.send(arte);
    });
    if (status < 200 || status >= 300) {
      let motivo = "";
      try { const r = JSON.parse(texto); motivo = r.error || r.message || ""; } catch { /* sem recado */ }
      throw new Error(motivo || `o servidor não aceitou uma das artes (erro ${status}).`);
    }
    aoEnviar?.(arte.size);
    let resposta: { legivel?: boolean } = {};
    try { resposta = JSON.parse(texto); } catch { /* sem corpo: vale como legível */ }
    return resposta.legivel !== false;
  },

  /**
   * Monta o PDF com as artes já enviadas nesta sessão e devolve o CANO dele.
   *
   * O corpo vem como fluxo, e não como `Blob`, porque quem grava é o arquivo
   * que a pessoa escolheu antes de exportar (ver `escolherOndeSalvar`, na
   * tela): o PDF escorre do servidor direto para o disco, sem passar inteiro
   * pela memória do navegador. Um encaixe de 11 metros não é pequeno.
   *
   * Com `salvarEm` (o programa instalado) quem grava é o servidor, e volta `null`.
   */
  async pdf(corpo: { salvarEm?: string } & object, aoAndar?: (andamento: AndamentoDoPdf) => void): Promise<ReadableStream<Uint8Array> | null> {
    /*
     * O ANDAMENTO DA MONTAGEM: enquanto o servidor monta, a resposta não
     * chega, então a tela pergunta por ele (`/pdf-andamento`) pelo id deste
     * pedido. Para de perguntar assim que o arquivo começa a vir.
     */
    const pedido = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    let esperando = true;
    const perguntar = async () => {
      while (esperando) {
        try {
          const estado = await (await fetch(`/api/encaixe/pdf-andamento?pedido=${pedido}`)).json();
          if (esperando && estado && estado.fase) aoAndar?.(estado);
        } catch { /* uma pergunta perdida não para o PDF */ }
        await new Promise((r) => setTimeout(r, 300));
      }
    };
    if (aoAndar) void perguntar();

    let resposta: Response;
    try {
      resposta = await fetch("/api/encaixe/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...corpo, pedido }),
      });
    } finally {
      esperando = false;
    }
    if (!resposta.ok) {
      const erro = await resposta.json().catch(() => ({}));
      throw new Error(erro.error || "O servidor não conseguiu gerar o PDF.");
    }
    if (corpo.salvarEm) return null;
    if (!resposta.body) throw new Error("O servidor não mandou o PDF.");
    if (!aoAndar) return resposta.body;

    /*
     * A GRAVAÇÃO: o arquivo escorre para o disco, e cada pedaço que passa é
     * contado contra o tamanho que o servidor declarou. É o número exato do
     * que já está gravado.
     */
    const totalBytes = Number(resposta.headers.get("content-length")) || 0;
    let bytes = 0;
    aoAndar({ fase: "gravando", bytes, totalBytes });
    return resposta.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(pedaco, saida) {
        bytes += pedaco.byteLength;
        aoAndar({ fase: "gravando", bytes, totalBytes });
        saida.enqueue(pedaco);
      },
    }));
  },
};

/**
 * Um número curto e estável a partir de um texto (FNV-1a).
 *
 * Serve para a chave do trabalho caber num campo de banco sem carregar a lista
 * inteira de peças. Não é criptografia e não precisa ser: o pior caso de uma
 * colisão é a tela oferecer um encaixe guardado que não serve, e a conferência
 * de índices em `usarEncaixeGuardado` recusa.
 */
export function embaralharTexto(texto: string): string {
  let n = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    n ^= texto.charCodeAt(i);
    n = Math.imul(n, 0x01000193) >>> 0;
  }
  return n.toString(36);
}

/** Uma peça, do pouco que a chave do trabalho precisa saber sobre ela. */
interface PecaNaChave {
  nome: string;
  largura: number;
  altura: number;
  qtd: number;
  giro: string;
  contorno: string;
  pxW: number;
  pxH: number;
  grupo?: string | null;
  /** O giro dado à peça antes do encaixe (0, 90, 180, 270). */
  rotacaoBase?: number;
  /** "margem" quando a conferência pela arte mandou a peça levar uma margem a mais no contorno. */
  reforco?: string;
}

/**
 * Tudo o que distingue uma peça de outra, num texto só.
 *
 * É a unidade da chave do trabalho E a impressão digital que o encaixe
 * guardado leva para o banco. As duas TÊM que sair daqui: a chave ignora a
 * ordem das peças (ela ordena a lista), e o encaixe guardado é todo por
 * índice de linha da tabela. Se as duas coisas divergirem, a chave diz "é o
 * mesmo trabalho" enquanto os índices apontam para peças trocadas — ver
 * `traduzirIndicesDoGuardado`.
 *
 * O grupo entra: ele muda a fila de entrada e, com ela, o encaixe. Sem isso,
 * agrupar peças e refazer a procura traria de volta o risco salvo de ANTES do
 * grupo, e a tela mostraria um encaixe que ignora o agrupamento como se fosse
 * a resposta a ele.
 */
function impressaoDaPeca(p: PecaNaChave): string {
  // O contorno que VALE, e não o escolhido: com o `reforco` a peça ganha uma
  // margem em volta do contorno (ver `margemDaPeca`, em motores/pecaNaGrade.js).
  // Com o escolhido aqui, o encaixe refeito pela conferência pela arte tinha a mesma
  // chave do guardado — e a tela trocava sozinha para ele, remontando posições
  // feitas para uma máscara com outra: pares de peças uma em cima da outra.
  const contorno = p.reforco === "margem" ? `${p.contorno}+margem` : p.contorno;
  const campos = [p.nome, p.largura, p.altura, p.qtd, p.giro, contorno, p.pxW, p.pxH, p.grupo || ""];
  // O giro dado antes do encaixe muda a peça: girada 180°, ela tem a mesma
  // medida e outra silhueta no rolo. Só entra quando existe, para a peça sem
  // giro continuar com a mesma impressão de antes.
  if (p.rotacaoBase) campos.push(`g${p.rotacaoBase}`);
  return campos.join("~");
}

/** As peças do jeito que o encaixe guardado precisa delas: uma impressão por linha, NA ORDEM. */
export function pecasParaGuardar(pecas: PecaNaChave[]): string[] {
  return pecas.map(impressaoDaPeca);
}

/**
 * De qual linha de HOJE saiu cada linha de ONTEM.
 *
 * A chave do trabalho ordena as peças antes de resumir, então ela é a mesma
 * para qualquer ordem da tabela. Os índices gravados no encaixe guardado, não:
 * eles são a linha da tabela, e só. Tirar uma peça e pôr de volta (ela volta
 * para o fim da lista) bastava para a chave continuar batendo e cada posição
 * passar a apontar para a peça errada — a tela remontava o encaixe com as
 * peças trocadas de tamanho, uma por cima da outra.
 *
 * Então aqui a ordem de ontem é casada com a de hoje, peça por peça. Se for só
 * uma troca de ordem, o encaixe volta inteiro e certo. Se não casar — peça
 * diferente, ou lista gravada antes de isto existir, quando só o nome e a
 * quantidade iam para o banco — devolve `null`, e quem chamou não oferece um
 * encaixe que não sabe remontar.
 */
export function traduzirIndicesDoGuardado(
  impressoesDeOntem: unknown, pecasDeHoje: PecaNaChave[],
): number[] | null {
  if (!Array.isArray(impressoesDeOntem) || impressoesDeOntem.length !== pecasDeHoje.length) return null;
  if (!impressoesDeOntem.every((i) => typeof i === "string")) return null;

  // Peças de impressão igual são intercambiáveis por definição: a chave do
  // trabalho também não sabe distingui-las. Vão por ordem de chegada.
  const livres = new Map<string, number[]>();
  pecasDeHoje.forEach((peca, i) => {
    const impressao = impressaoDaPeca(peca);
    const fila = livres.get(impressao);
    if (fila) fila.push(i); else livres.set(impressao, [i]);
  });

  const paraHoje: number[] = [];
  for (const impressao of impressoesDeOntem as string[]) {
    const fila = livres.get(impressao);
    if (!fila || fila.length === 0) return null;
    paraHoje.push(fila.shift() as number);
  }
  return paraHoje;
}

/** Um resultado parcial não pode voltar do histórico como trabalho completo. */
export function posicoesGuardadasValidas(
  posicoes: unknown, pecas: { qtd: number }[], paraHoje: number[],
): boolean {
  if (!Array.isArray(posicoes) || posicoes.length !== pecas.reduce((s, p) => s + p.qtd, 0)) return false;
  const vistas = new Set<string>();
  for (const p of posicoes) {
    if (!p || !Number.isInteger(p.indice) || !Number.isInteger(p.copia)) return false;
    const indice = paraHoje[p.indice];
    const peca = indice === undefined ? undefined : pecas[indice];
    if (!peca || p.copia < 1 || p.copia > peca.qtd) return false;
    // A borda transparente da arte pode ficar fora do tecido, com origem negativa.
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)
      || ![0, 90, 180, 270].includes(p.rot)) return false;
    const chave = `${indice}/${p.copia}`;
    if (vistas.has(chave)) return false;
    vistas.add(chave);
  }
  return true;
}

/**
 * A identidade de um trabalho: as mesmas peças, no mesmo tecido, com a mesma
 * folga e a mesma bancada.
 */
export function chaveDoTrabalho(
  pecas: PecaNaChave[], larguraTecido: number, espaco: number, comprimentoBancada: number,
): string {
  const lista = pecas.map(impressaoDaPeca).sort().join("|");
  // O "b" antes do comprimento não é enfeite: sem ele, uma chave nova de
  // bancada 1 cm cairia em cima da chave velha de margem 1 cm, e o trabalho
  // abriria com um encaixe guardado que não respeita bancada nenhuma.
  // O "f2/" é a regra da folga: desde ela a folga nunca fica abaixo da pedida
  // e não vai para a borda do tecido (ver "A BORDA DO TECIDO NÃO LEVA FOLGA",
  // em motores/encaixeMotor.js). Um encaixe guardado antes dela pode ter folga
  // curta, e não pode voltar como "o melhor já conseguido".
  // O "f3/" é a folga medida entre QUADRADOS de célula, com a arte lida por
  // sub-amostra (ver "A FOLGA É ENTRE QUADRADOS", em motores/encaixeMascara.js):
  // antes dela, 4 mm pedidos davam 1,87 mm num degrau. Um guardado "f2" voltaria
  // com as máscaras de hoje, e a trava o acusaria de peça em cima de peça.
  // O "f4/" é a sombra suave na silhueta (ver `ALFA_PECA`, em
  // motores/encaixeMascara.js): as máscaras engordaram, e um guardado "f3"
  // voltaria com peças sobrepostas pela régua nova.
  return `f5/${larguraTecido}/${espaco}/b${comprimentoBancada}/${embaralharTexto(lista)}`;
}

/** O encaixe do jeito que ele vai para o banco: só o essencial de cada peça. */
export function posicoesParaGuardar(resultado: {
  posicoes: { item: { indice: number; copia?: number }; x: number; y: number; rot?: number; girado?: boolean; mascara?: unknown; bancada?: number }[];
}): PosicaoGuardada[] {
  return resultado.posicoes.map((p) => ({
    indice: p.item.indice,
    copia: p.item.copia == null ? 1 : p.item.copia,
    x: Math.round(p.x * 1000) / 1000,
    y: Math.round(p.y * 1000) / 1000,
    rot: p.rot == null ? (p.girado ? 90 : 0) : p.rot,
    comMascara: !!p.mascara,
    // A bancada vai junto: um encaixe guardado sem ela voltaria como um rolo
    // inteiriço, e o PDF sairia numa página só depois de a busca ter respeitado
    // a bancada. A chave do trabalho já inclui o comprimento (`chaveDoTrabalho`),
    // então um guardado só volta para o mesmo comprimento de bancada.
    bancada: p.bancada || 0,
  }));
}
