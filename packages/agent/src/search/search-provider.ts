// Um resultado de busca web, no formato que o grafo consome.
// Cada provedor tem seu JSON; o mapeamento para este formato acontece dentro dele.
export type SearchResult = {
  title: string;
  snippet: string;
  url: string;
};

// Quanto esperar uma resposta da API de busca antes de desistir. Vale para todos os provedores.
export const TIMEOUT_BUSCA_MS = 10_000;

// O nó `webSearch` só conhece esta interface. Trocar de provedor é trocar a
// função que a implementa, sem mexer no nó.
export type SearchProvider = {
  search: (query: string) => Promise<SearchResult[]>;
};
