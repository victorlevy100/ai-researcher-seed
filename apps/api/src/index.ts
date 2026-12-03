import { getRealGraph } from '@hero/agent/real-graph';
import { build } from './app.js';

// `getRealGraph` memoiza o grafo por processo, e o `build` entrega esta mesma função ao /api/chat
// e ao /api/mcp: os dois compartilham a mesma instância (um SearchProvider, um circuit breaker).
const app = build({ getGraph: getRealGraph });

app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
