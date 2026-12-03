import Fastify from 'fastify';
import type { GetGraph } from '@hero/agent/real-graph';
import healthRoute from './routes/health.js';
import chatRoute from './routes/chat.js';
import { errorHandler } from './error-handler.js';
import { checkDatabase as defaultCheckDatabase } from './db.js';

export interface BuildOptions {
  checkDatabase?: () => Promise<boolean>;
  // Sem `getGraph`, a rota /api/chat não é registrada.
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
      }
    },
    { prefix: '/api' },
  );

  return app;
}
