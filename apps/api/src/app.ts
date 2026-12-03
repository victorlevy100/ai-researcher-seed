import Fastify from 'fastify';
import type { GetGraph } from '@hero/agent/real-graph';
import { mcpHttpPlugin } from '@hero/mcp-server';
import healthRoute from './routes/health.js';
import chatRoute from './routes/chat.js';
import { errorHandler } from './error-handler.js';
import { checkDatabase as defaultCheckDatabase } from './db.js';

export interface BuildOptions {
  checkDatabase?: () => Promise<boolean>;
  // Um único `getGraph` alimenta /api/chat e /api/mcp. Com a mesma função, os dois usam a mesma
  // instância do grafo (um SearchProvider, um circuit breaker). Sem ele, nenhuma das duas rotas é registrada.
  getGraph?: GetGraph;
}

export function build({ checkDatabase = defaultCheckDatabase, getGraph }: BuildOptions = {}) {
  const app = Fastify({ logger: true });

  // Único tratador de erro da API; as rotas registradas abaixo herdam este.
  app.setErrorHandler(errorHandler);

  app.register(
    async (api) => {
      api.register(healthRoute, { checkDatabase });
      if (getGraph) {
        api.register(chatRoute, { getGraph });
        // Gateway MCP por Streamable HTTP: vira POST /api/mcp, atrás do mesmo proxy do /api/chat.
        api.register(mcpHttpPlugin, { getGraph });
      }
    },
    { prefix: '/api' },
  );

  return app;
}
