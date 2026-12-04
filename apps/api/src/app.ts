import Fastify from 'fastify';
import type { GetGraph } from '@hero/agent/real-graph';
import { mcpHttpPlugin } from '@hero/mcp-server';
import healthRoute from './routes/health.js';
import chatRoute from './routes/chat.js';
import metricsRoute, { type MetricsRegistry } from './routes/metrics.js';
import { errorHandler } from './error-handler.js';
import { checkDatabase as defaultCheckDatabase } from './db.js';

export interface BuildOptions {
  checkDatabase?: () => Promise<boolean>;
  // Cada rota recebe o seu `getGraph`; sem ele, a rota não é registrada. Em produção o `index.ts`
  // passa a mesma função (`getRealGraph`, memoizada) às duas, para /api/chat e /api/mcp usarem a mesma
  // instância do grafo (um Postgres, um Vertex AI, um circuit breaker).
  getChatGraph?: GetGraph;
  getMcpGraph?: GetGraph;
  // Registry de métricas servido em GET /api/metrics; sem ele, a rota não é registrada.
  metricsRegistry?: MetricsRegistry;
}

export function build({
  checkDatabase = defaultCheckDatabase,
  getChatGraph,
  getMcpGraph,
  metricsRegistry,
}: BuildOptions = {}) {
  const app = Fastify({ logger: true });

  // Único tratador de erro da API; as rotas registradas abaixo herdam este.
  app.setErrorHandler(errorHandler);

  app.register(
    async (api) => {
      api.register(healthRoute, { checkDatabase });
      if (getChatGraph) api.register(chatRoute, { getGraph: getChatGraph });
      // Gateway MCP por Streamable HTTP: vira POST /api/mcp, atrás do mesmo proxy do /api/chat.
      if (getMcpGraph) api.register(mcpHttpPlugin, { getGraph: getMcpGraph });
      if (metricsRegistry) api.register(metricsRoute, { registry: metricsRegistry });
    },
    { prefix: '/api' },
  );

  return app;
}
