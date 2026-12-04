import { getRealGraph } from '@hero/agent/real-graph';
import { iniciarTracing } from '@hero/agent/tracing';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { criarServidor } from './server.js';

// Registra o tracing do Langfuse uma vez neste processo. Sem LANGFUSE_PUBLIC_KEY/LANGFUSE_SECRET_KEY
// não faz nada, e nunca impede o processo de subir.
iniciarTracing();

// Transporte stdio: o cliente (Claude Code, Claude Desktop) sobe este processo e fala com ele
// pelo stdin/stdout. Por isso nada aqui pode escrever no stdout além do protocolo.
//
//   claude mcp add ai-researcher -- node packages/mcp-server/dist/stdio.js
//
// Passa `getRealGraph` sem chamá-lo: o Postgres e a Vertex AI só são tocados na primeira pergunta.
const servidor = criarServidor(getRealGraph);

servidor.connect(new StdioServerTransport()).catch((erro: unknown) => {
  console.error('falha ao iniciar o servidor MCP:', erro);
  process.exit(1);
});
