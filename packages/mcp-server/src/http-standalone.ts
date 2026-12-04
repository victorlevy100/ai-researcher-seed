import { getRealGraph } from '@hero/agent/real-graph';
import { iniciarTracing } from '@hero/agent/tracing';
import Fastify from 'fastify';
import { mcpHttpPlugin } from './http-plugin.js';

// Registra o tracing do Langfuse uma vez neste processo. Sem LANGFUSE_PUBLIC_KEY/LANGFUSE_SECRET_KEY
// não faz nada, e nunca impede o processo de subir.
iniciarTracing();

// Servidor MCP HTTP standalone: o mesmo plugin que o apps/api registra em /api/mcp,
// aqui em /mcp e com porta própria. Serve clientes MCP remotos que não passam pelo Angular.
//
//   pnpm --filter @hero/mcp-server run start:http
//
// Passa `getRealGraph` sem chamá-lo: o Postgres e a Vertex AI só são tocados na primeira pergunta.
const app = Fastify({ logger: true });
app.register(mcpHttpPlugin, { getGraph: getRealGraph });

app
  .listen({ port: Number(process.env.MCP_HTTP_PORT ?? 3100), host: '0.0.0.0' })
  .catch((erro: unknown) => {
    app.log.error(erro);
    process.exit(1);
  });
