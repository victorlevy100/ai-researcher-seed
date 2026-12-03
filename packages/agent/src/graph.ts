import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type { BuscarSimilares, DocumentoRecuperado } from './db/retrieve-similar.js';
import { makeGradeNode, type ClassificadorEstruturado } from './nodes/grade.js';
import { makeRetrieveNode, type EmbeddingsDePergunta } from './nodes/retrieve.js';
import { makeWebSearchNode, type WebSearchDependencias } from './nodes/web-search.js';

// Máximo de passadas por `grade`. Estourar o limite não é erro: o grafo termina
// com o contexto que tem (resposta parcial).
export const MAX_ITERATIONS = 2;

// O estado é o contrato entre os nós. Só entra aqui o que mais de um nó usa.
export const ResearchState = Annotation.Root({
  question: Annotation<string>,
  documents: Annotation<DocumentoRecuperado[]>({
    reducer: (_anterior, novo) => novo,
    default: () => [],
  }),
  sufficient: Annotation<boolean>({
    reducer: (_anterior, novo) => novo,
    default: () => false,
  }),
  missingAspects: Annotation<string[]>({
    reducer: (_anterior, novo) => novo,
    default: () => [],
  }),
  // O nó `grade` devolve 1; o reducer soma. O contador vive no estado, não fora dele.
  iterations: Annotation<number>({
    reducer: (anterior, novo) => anterior + novo,
    default: () => 0,
  }),
  webChunks: Annotation<number>({
    reducer: (_anterior, novo) => novo,
    default: () => 0,
  }),
});

export type ResearchStateType = typeof ResearchState.State;

// Dependências por função/objeto mínimo, nunca o cliente de banco: o grafo inteiro
// roda nos testes com fakes.
export type GraphDeps = {
  embeddings: EmbeddingsDePergunta;
  buscar: BuscarSimilares;
  classificador: ClassificadorEstruturado;
  webSearch: WebSearchDependencias;
  topK?: number;
};

// A decisão de rota vive na aresta, consumindo o que `grade` já produziu.
export function rotaAposGrade(
  state: Pick<ResearchStateType, 'sufficient' | 'iterations'>,
): typeof END | 'webSearch' {
  if (state.sufficient) return END;
  if (state.iterations >= MAX_ITERATIONS) return END;
  return 'webSearch';
}

export function buildGraph(deps: GraphDeps) {
  return new StateGraph(ResearchState)
    .addNode('retrieve', makeRetrieveNode(deps.embeddings, deps.buscar, deps.topK))
    .addNode('grade', makeGradeNode(deps.classificador))
    .addNode('webSearch', makeWebSearchNode(deps.webSearch))
    .addEdge(START, 'retrieve')
    .addEdge('retrieve', 'grade')
    .addConditionalEdges('grade', rotaAposGrade, [END, 'webSearch'])
    .addEdge('webSearch', 'retrieve')
    .compile();
}
