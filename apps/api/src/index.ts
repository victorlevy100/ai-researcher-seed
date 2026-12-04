import { getRealGraph } from '@hero/agent/real-graph';
import { orcamentoDeTokens } from '@hero/agent/budget';
import { metricsRegistry } from '@hero/agent/metrics';
import { iniciarTracing } from '@hero/agent/tracing';
import { build } from './app.js';

// Registra o tracing do Langfuse uma vez neste processo. Sem LANGFUSE_PUBLIC_KEY/LANGFUSE_SECRET_KEY
// não faz nada, e nunca impede o processo de subir.
iniciarTracing();

// `getRealGraph` memoiza o grafo por processo. Passar a MESMA função às duas rotas faz /api/chat e
// /api/mcp compartilharem uma instância só (um Postgres, um Vertex AI, um circuit breaker).
const app = build({
  getChatGraph: getRealGraph,
  getMcpGraph: getRealGraph,
  metricsRegistry,
  orcamento: orcamentoDeTokens,
});

app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
