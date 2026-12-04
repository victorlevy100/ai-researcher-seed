import { Counter, Registry } from 'prom-client';

// Registry PRÓPRIO, não o global do prom-client: só entra aqui o que declaramos neste arquivo.
// Quem expuser o endpoint /metrics lê `metricsRegistry.metrics()`.
export const metricsRegistry = new Registry();

// Tokens consumidos, como o provedor os reportou (usage_metadata), nunca estimados.
//   node: nó do grafo que fez a chamada (retrieve, grade, answer…)
//   model: nome do modelo (MODEL_GRADE, MODEL_ANSWER…)
//   kind: `input`, `output` ou `reasoning` (tokens de raciocínio; o Gemini os cobra como saída)
export const llmTokensTotal = new Counter({
  name: 'llm_tokens_total',
  help: 'Tokens consumidos em chamadas ao LLM, segundo o usage_metadata devolvido pelo provedor.',
  labelNames: ['node', 'model', 'kind'] as const,
  registers: [metricsRegistry],
});

// Custo em dólares, calculado dos tokens reais pela tabela de `precos.ts`.
export const llmCostUsdTotal = new Counter({
  name: 'llm_cost_usd_total',
  help: 'Custo acumulado em USD das chamadas ao LLM (tokens reais x tabela de preço).',
  labelNames: ['node', 'model'] as const,
  registers: [metricsRegistry],
});
