import type { GravarDocumentosWeb, NovoDocumentoWeb } from '../db/gravar-documentos-web.js';
import { baixarPagina, dividirEmChunks, extrairTexto } from '../search/pagina-web.js';
import type { SearchProvider, SearchResult } from '../search/search-provider.js';

export const RESULTADOS_POR_QUERY = 3;
export const TTL_DIAS_PADRAO = 7;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

// O que o nó precisa de um cliente de embeddings para documentos (VertexAIEmbeddings já tem).
export type EmbeddingsDeDocumentos = {
  embedDocuments: (textos: string[]) => Promise<number[][]>;
};

// Baixa uma URL e devolve o HTML. Por padrão é `baixarPagina` (fetch nativo, timeout de 10s).
export type BaixarHtml = (url: string) => Promise<string>;

// O que o nó lê do estado e o que devolve. Subconjunto do futuro ResearchState.
// `webChunks` é quantos chunks foram gravados; o nó não devolve o texto, porque o
// caminho de volta é gravar em documentos_web e deixar o `retrieve` encontrar na próxima volta.
export type WebSearchEntrada = { question: string; missingAspects: string[] };
export type WebSearchSaida = { webChunks: number };

export type WebSearchDependencias = {
  searchProvider: SearchProvider;
  embeddings: EmbeddingsDeDocumentos;
  gravar: GravarDocumentosWeb;
  baixarHtml?: BaixarHtml;
  ttlDias?: number;
  agora?: () => Date; // injetável para o teste controlar fetchedAt e expiresAt
};

// Uma query por aspecto faltante; sem aspectos, a própria pergunta.
export function montarQueries(question: string, missingAspects: string[]): string[] {
  if (missingAspects.length === 0) return [question];
  return missingAspects.map((aspecto) => `${question} ${aspecto}`);
}

// Nó `webSearch`: queries → resultados → páginas → chunks → embeddings → documentos_web.
export function makeWebSearchNode({
  searchProvider,
  embeddings,
  gravar,
  baixarHtml = (url) => baixarPagina(url),
  ttlDias = TTL_DIAS_PADRAO,
  agora = () => new Date(),
}: WebSearchDependencias) {
  // Uma página → seus chunks já com embedding. Qualquer falha (fora do ar, timeout,
  // sem texto) vira lista vazia: perder uma página não pode derrubar o nó.
  async function processarResultado(
    query: string,
    resultado: SearchResult,
  ): Promise<NovoDocumentoWeb[]> {
    try {
      const texto = extrairTexto(await baixarHtml(resultado.url));
      const chunks = dividirEmChunks(texto);
      if (chunks.length === 0) return [];

      const vetores = await embeddings.embedDocuments(chunks);
      const fetchedAt = agora();
      const expiresAt = new Date(fetchedAt.getTime() + ttlDias * MS_POR_DIA);

      return chunks.map((content, i) => ({
        query,
        title: resultado.title,
        content,
        sourceUrl: resultado.url,
        fetchedAt,
        expiresAt,
        embedding: vetores[i]!,
      }));
    } catch {
      return [];
    }
  }

  return async (state: WebSearchEntrada): Promise<WebSearchSaida> => {
    const linhas: NovoDocumentoWeb[] = [];

    for (const query of montarQueries(state.question, state.missingAspects)) {
      // Busca fora do ar ou circuito aberto: esta query rende zero resultados e o nó segue.
      // Quem decide o que fazer sem contexto novo é o grafo (guard de iteração + `answer`).
      let resultados: SearchResult[];
      try {
        resultados = (await searchProvider.search(query)).slice(0, RESULTADOS_POR_QUERY);
      } catch {
        continue;
      }

      for (const resultado of resultados) {
        linhas.push(...(await processarResultado(query, resultado)));
      }
    }

    await gravar(linhas);
    return { webChunks: linhas.length };
  };
}
