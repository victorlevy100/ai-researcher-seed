import {
  TOP_K_PADRAO,
  type BuscarSimilares,
  type DocumentoRecuperado,
} from '../db/retrieve-similar.js';

// O que o nó precisa de um cliente de embeddings: transformar a pergunta em vetor.
// VertexAIEmbeddings já tem este método; nos testes basta um objeto com ele.
export type EmbeddingsDePergunta = {
  embedQuery: (texto: string) => Promise<number[]>;
};

// O que o nó lê do estado e o que devolve para ele. O estado completo do grafo
// (ResearchState) ainda não existe; quando existir, este tipo é um subconjunto dele.
export type RetrieveEntrada = { question: string };
export type RetrieveSaida = { documents: DocumentoRecuperado[] };

// Nó `retrieve`: pergunta → embedding → documentos mais próximos no Postgres.
// Recebe as dependências por parâmetro, sem importar nenhum cliente global.
export function makeRetrieveNode(
  embeddings: EmbeddingsDePergunta,
  buscarSimilares: BuscarSimilares,
  topK: number = TOP_K_PADRAO,
) {
  return async (state: RetrieveEntrada): Promise<RetrieveSaida> => {
    const vetor = await embeddings.embedQuery(state.question);
    const documents = await buscarSimilares(vetor, topK);
    return { documents };
  };
}
