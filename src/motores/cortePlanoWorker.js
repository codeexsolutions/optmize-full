/** O plano de enfesto fora da tela: numa ordem grande a busca leva segundos. */
import { planejarEnfestos } from "./cortePlano";

self.onmessage = (evento) => {
  const { pedido, areas, opcoes } = evento.data;
  try {
    self.postMessage(planejarEnfestos(pedido, areas, opcoes));
  } catch (e) {
    self.postMessage({ erro: `Não consegui planejar: ${e.message}` });
  }
};
