import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import type { GetGraph } from '@hero/agent/real-graph';
import { mcpHttpPlugin } from '@hero/mcp-server';
import healthRoute from './routes/health.js';
import chatRoute from './routes/chat.js';
import metricsRoute, { type MetricsRegistry } from './routes/metrics.js';
import { errorHandler } from './error-handler.js';
import { checkDatabase as defaultCheckDatabase } from './db.js';
import type { OrcamentoDeTokens } from './orcamento.js';
import { opcoesDeRateLimit } from './rate-limit.js';
import { lerTrustProxy } from './trust-proxy.js';

export interface BuildOptions {
  checkDatabase?: () => Promise<boolean>;
  // Cada rota recebe o seu `getGraph`; sem ele, a rota não é registrada. Em produção o `index.ts`
  // passa a mesma função (`getRealGraph`, memoizada) às duas, para /api/chat e /api/mcp usarem a mesma
  // instância do grafo (um Postgres, um Vertex AI, um circuit breaker).
  getChatGraph?: GetGraph;
  getMcpGraph?: GetGraph;
  // Registry de métricas servido em GET /api/metrics; sem ele, a rota não é registrada.
  metricsRegistry?: MetricsRegistry;
  // Orçamento diário de tokens consultado por /api/chat; sem ele, a rota não limita tokens.
  orcamento?: OrcamentoDeTokens;
}

export function build({
  checkDatabase = defaultCheckDatabase,
  getChatGraph,
  getMcpGraph,
  metricsRegistry,
  orcamento,
}: BuildOptions = {}) {
  // `trustProxy` faz `request.ip` ser o IP do usuário (e não o do proxy do Google): é a chave do rate limit.
  const app = Fastify({ logger: true, trustProxy: lerTrustProxy() });

  // Único tratador de erro da API; as rotas registradas abaixo herdam este.
  app.setErrorHandler(errorHandler);

  // Rate limit global, registrado antes das rotas para valer em todas. As opções são calculadas agora,
  // a cada build(), a partir da env (ver rate-limit.ts).
  app.register(rateLimit, opcoesDeRateLimit());

  app.register(
    async (api) => {
      api.register(healthRoute, { checkDatabase });
      if (getChatGraph) api.register(chatRoute, { getGraph: getChatGraph, orcamento });
      // Gateway MCP por Streamable HTTP: vira POST /api/mcp, atrás do mesmo proxy do /api/chat.
      if (getMcpGraph) api.register(mcpHttpPlugin, { getGraph: getMcpGraph });
      if (metricsRegistry) api.register(metricsRoute, { registry: metricsRegistry });
    },
    { prefix: '/api' },
  );

  return app;
}
