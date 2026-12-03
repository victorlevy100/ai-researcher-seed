import { asc, cosineDistance, gt, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { documentos, documentosWeb } from './schema.js';

export const TOP_K_PADRAO = 5;

// O que o grafo precisa de um documento recuperado. O vetor fica de fora de propósito:
// são 768 números que nenhum nó usa depois da busca.
export type DocumentoCorpus = {
  origem: 'corpus';
  ticker: string;
  companyName: string;
  setor: string;
  period: string;
  periodEnd: string;
  sourceUrl: string;
  fetchedAt: Date;
  paragraph: string;
  // 1 = vetores idênticos, 0 = ortogonais. É 1 - distância de cosseno.
  similaridade: number;
};

// Um chunk de página web gravado pelo nó `webSearch` (tabela documentos_web).
export type DocumentoWeb = {
  origem: 'web';
  title: string;
  content: string;
  sourceUrl: string;
  fetchedAt: Date;
  similaridade: number;
};

// `origem` diferencia os dois no código que consome (prompts, resposta com citação).
export type DocumentoRecuperado = DocumentoCorpus | DocumentoWeb;

// Assinatura que o nó `retrieve` espera receber. Quem monta o grafo fecha o `db` aqui:
//   const buscar: BuscarSimilares = (embedding, topK) => retrieveSimilar(db, embedding, topK);
export type BuscarSimilares = (embedding: number[], topK: number) => Promise<DocumentoRecuperado[]>;

// Junta listas já recuperadas e fica com as `topK` mais próximas. Ordenar por similaridade
// decrescente é o mesmo que ordenar pela distância crescente (similaridade = 1 - distância).
export function combinarPorSimilaridade(
  listas: DocumentoRecuperado[][],
  topK: number,
): DocumentoRecuperado[] {
  return listas
    .flat()
    .sort((a, b) => b.similaridade - a.similaridade)
    .slice(0, topK);
}

// Devolve os `topK` documentos mais próximos do vetor da pergunta, entre o corpus CVM
// e os chunks web ainda válidos, ordenados só pela distância.
export async function retrieveSimilar(
  db: NodePgDatabase,
  embedding: number[],
  topK: number = TOP_K_PADRAO,
): Promise<DocumentoRecuperado[]> {
  // Cada tabela devolve seus `topK` melhores; o top-K global está sempre dentro dessa união.
  const [doCorpus, daWeb] = await Promise.all([
    buscarNoCorpus(db, embedding, topK),
    buscarNaWeb(db, embedding, topK),
  ]);
  return combinarPorSimilaridade([doCorpus, daWeb], topK);
}

async function buscarNoCorpus(
  db: NodePgDatabase,
  embedding: number[],
  topK: number,
): Promise<DocumentoCorpus[]> {
  // cosineDistance gera `embedding <=> '[...]'`. O índice HNSW com vector_cosine_ops
  // (ver schema.ts) só é usado se o ORDER BY usar exatamente esse operador.
  const distancia = cosineDistance(documentos.embedding, embedding);

  const linhas = await db
    .select({
      ticker: documentos.ticker,
      companyName: documentos.companyName,
      setor: documentos.setor,
      period: documentos.period,
      periodEnd: documentos.periodEnd,
      sourceUrl: documentos.sourceUrl,
      fetchedAt: documentos.fetchedAt,
      paragraph: documentos.paragraph,
      similaridade: sql<number>`1 - (${distancia})`,
    })
    .from(documentos)
    .orderBy(asc(distancia))
    .limit(topK);

  return linhas.map((linha) => ({ origem: 'corpus', ...linha }));
}

async function buscarNaWeb(
  db: NodePgDatabase,
  embedding: number[],
  topK: number,
): Promise<DocumentoWeb[]> {
  const distancia = cosineDistance(documentosWeb.embedding, embedding);

  const linhas = await db
    .select({
      title: documentosWeb.title,
      content: documentosWeb.content,
      sourceUrl: documentosWeb.sourceUrl,
      fetchedAt: documentosWeb.fetchedAt,
      similaridade: sql<number>`1 - (${distancia})`,
    })
    .from(documentosWeb)
    // Expirados ficam na tabela (nada os apaga ainda), mas nunca voltam na busca.
    .where(gt(documentosWeb.expiresAt, sql`now()`))
    .orderBy(asc(distancia))
    .limit(topK);

  return linhas.map((linha) => ({ origem: 'web', ...linha }));
}
