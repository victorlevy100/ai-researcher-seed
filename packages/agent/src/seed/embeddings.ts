import { VertexAIEmbeddings } from '@langchain/google-vertexai';
import { DIMENSOES_EMBEDDING } from '../db/schema.js';

// Recebe textos, devolve um vetor por texto, na mesma ordem.
// É a única coisa que o seed sabe sobre embeddings.
export type GeradorDeEmbeddings = (textos: string[]) => Promise<number[][]>;

// Cliente real em lote (`embedDocuments`): Vertex AI, autenticado por Application Default
// Credentials (`gcloud auth application-default login` local; a service account no Cloud Run).
// Só o seed usa esta função, e por isso ela NÃO tem versão demo: o seed grava no banco, e
// vetores falsos corromperiam o índice. Quem cuida do modo DEMO no grafo é `criarEmbeddings`.
export function criarEmbeddingsReal(): GeradorDeEmbeddings {
  const model = process.env.MODEL_EMBEDDING;
  if (!model) {
    throw new Error('MODEL_EMBEDDING não definida. Copie .env.example para .env.');
  }

  const embeddings = new VertexAIEmbeddings({
    model,
    dimensions: DIMENSOES_EMBEDDING,
    location: process.env.GOOGLE_CLOUD_LOCATION ?? 'us-central1',
    // Sem projectId, a biblioteca usa o projeto das credenciais padrão (ADC).
    ...(process.env.GOOGLE_CLOUD_PROJECT_ID && {
      authOptions: { projectId: process.env.GOOGLE_CLOUD_PROJECT_ID },
    }),
  });

  return (textos) => embeddings.embedDocuments(textos);
}

// Quebra uma lista em lotes de tamanho fixo. O último pode ser menor.
export function dividirEmLotes<T>(itens: T[], tamanhoDoLote: number): T[][] {
  const lotes: T[][] = [];
  for (let inicio = 0; inicio < itens.length; inicio += tamanhoDoLote) {
    lotes.push(itens.slice(inicio, inicio + tamanhoDoLote));
  }
  return lotes;
}

// Falha cedo se o modelo devolveu algo diferente do esperado — melhor aqui,
// com mensagem clara, do que num erro genérico do Postgres no insert.
export function conferirEmbeddings(textos: string[], vetores: number[][]): void {
  if (vetores.length !== textos.length) {
    throw new Error(`Pedi ${textos.length} embeddings e recebi ${vetores.length}.`);
  }
  for (const vetor of vetores) {
    if (vetor.length !== DIMENSOES_EMBEDDING) {
      throw new Error(
        `Embedding com ${vetor.length} dimensões; a coluna espera ${DIMENSOES_EMBEDDING}.`,
      );
    }
  }
}
