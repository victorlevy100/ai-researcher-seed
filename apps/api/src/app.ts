import Fastify from 'fastify';
import healthRoute from './routes/health.js';
import { errorHandler } from './error-handler.js';
import { checkDatabase as defaultCheckDatabase } from './db.js';

export interface BuildOptions {
  checkDatabase?: () => Promise<boolean>;
}

export function build({ checkDatabase = defaultCheckDatabase }: BuildOptions = {}) {
  const app = Fastify({ logger: true });

  // Único tratador de erro da API; as rotas registradas abaixo herdam este.
  app.setErrorHandler(errorHandler);

  app.register(
    async (api) => {
      api.register(healthRoute, { checkDatabase });
    },
    { prefix: '/api' },
  );

  return app;
}
