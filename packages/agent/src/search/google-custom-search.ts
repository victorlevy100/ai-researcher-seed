import { z } from 'zod';
import { TIMEOUT_BUSCA_MS, type SearchProvider } from './search-provider.js';

const GOOGLE_CUSTOM_SEARCH_URL = 'https://www.googleapis.com/customsearch/v1';

// Só os campos que usamos. Sem resultados, o Google omite `items`.
const respostaGoogle = z.object({
  items: z
    .array(
      z.object({
        title: z.string(),
        snippet: z.string().default(''),
        link: z.string(),
      }),
    )
    .default([]),
});

export function makeGoogleCustomSearchProvider(apiKey: string, cx: string): SearchProvider {
  return {
    search: async (query) => {
      // URLSearchParams cuida do encoding da query (espaços, acentos, &).
      const params = new URLSearchParams({ key: apiKey, cx, q: query });
      const resposta = await fetch(`${GOOGLE_CUSTOM_SEARCH_URL}?${params.toString()}`, {
        signal: AbortSignal.timeout(TIMEOUT_BUSCA_MS),
      });

      if (!resposta.ok) {
        throw new Error(
          `Google Custom Search respondeu ${resposta.status} ${resposta.statusText}.`,
        );
      }

      const { items } = respostaGoogle.parse(await resposta.json());
      return items.map((item) => ({ title: item.title, snippet: item.snippet, url: item.link }));
    },
  };
}
