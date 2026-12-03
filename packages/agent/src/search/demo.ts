import { htmlParaUrl, resultadosParaQuery } from './fixtures-demo.js';
import type { SearchProvider } from './search-provider.js';

// Implementações de demonstração. Cumprem os mesmos contratos das reais (SearchProvider e
// `(url) => Promise<string>`), sem rede. Quem decide usá-las é `search/index.ts`.
export function makeDemoSearchProvider(): SearchProvider {
  return {
    search: async (query) => resultadosParaQuery(query),
  };
}

export async function baixarHtmlDemo(url: string): Promise<string> {
  return htmlParaUrl(url);
}
