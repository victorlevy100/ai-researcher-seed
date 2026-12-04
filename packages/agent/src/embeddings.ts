import { VertexAIEmbeddings } from '@langchain/google-vertexai';
import { modoDemo } from './demo/modo-demo.js';
import { vetorDeZeros } from './demo/grafo-demo.js';
import { DIMENSOES_EMBEDDING } from './db/schema.js';
import type { EmbeddingsDePergunta } from './nodes/retrieve.js';
import type { EmbeddingsDeDocumentos } from './nodes/web-search.js';

// O que o grafo usa de embeddings: um vetor para a pergunta (`retrieve`) e vetores para os
// chunks de página (`webSearch`). O seed NÃO usa este tipo: ele tem o seu, em lote, em seed/embeddings.ts.
export type EmbeddingsDoGrafo = EmbeddingsDePergunta & EmbeddingsDeDocumentos;

// Em modo DEMO devolve zeros: o valor não importa, porque a busca por similaridade também é fixture.
// Fora dele, o cliente real da Vertex AI, autenticado por Application Default Credentials.
export function criarEmbeddings(env: NodeJS.ProcessEnv = process.env): EmbeddingsDoGrafo {
  if (modoDemo(env)) {
    return {
      embedQuery: async () => vetorDeZeros(),
      embedDocuments: async (textos) => textos.map(() => vetorDeZeros()),
    };
  }

  const model = env.MODEL_EMBEDDING;
  if (!model) throw new Error('MODEL_EMBEDDING não definida. Copie .env.example para .env.');

  return new VertexAIEmbeddings({
    model,
    dimensions: DIMENSOES_EMBEDDING,
    location: env.GOOGLE_CLOUD_LOCATION ?? 'us-central1',
    // Sem projectId, a biblioteca usa o projeto das credenciais padrão (ADC).
    ...(env.GOOGLE_CLOUD_PROJECT_ID && {
      authOptions: { projectId: env.GOOGLE_CLOUD_PROJECT_ID },
    }),
  });
}
