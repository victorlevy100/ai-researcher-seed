import { z } from 'zod';
import { TIMEOUT_BUSCA_MS, type SearchProvider } from './search-provider.js';

const SERPER_URL = 'https://google.serper.dev/search';

// Só os campos que usamos. Se o Serper não achar nada, `organic` pode nem vir.
const respostaSerper = z.object({
  organic: z
    .array(
      z.object({
        title: z.string(),
        snippet: z.string().default(''),
        link: z.string(),
      }),
    )
    .default([]),
});

export function makeSerperProvider(apiKey: string): SearchProvider {
  return {
    search: async (query) => {
      const resposta = await fetch(SERPER_URL, {
        method: 'POST',
        headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: query }),
        signal: AbortSignal.timeout(TIMEOUT_BUSCA_MS),
      });

      if (!resposta.ok) {
        throw new Error(`Serper respondeu ${resposta.status} ${resposta.statusText}.`);
      }

      const { organic } = respostaSerper.parse(await resposta.json());
      return organic.map((item) => ({ title: item.title, snippet: item.snippet, url: item.link }));
    },
  };
}
