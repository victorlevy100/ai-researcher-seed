import { getRealGraph } from '@hero/agent/real-graph';
import { build } from './app.js';

// `getRealGraph` memoiza o grafo por processo. Passar a MESMA função às duas rotas faz /api/chat e
// /api/mcp compartilharem uma instância só (um Postgres, um Vertex AI, um circuit breaker).
const app = build({ getChatGraph: getRealGraph, getMcpGraph: getRealGraph });

app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
