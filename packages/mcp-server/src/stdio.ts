import { getRealGraph } from '@hero/agent/real-graph';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { criarServidor } from './server.js';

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
