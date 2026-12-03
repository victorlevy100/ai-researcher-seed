import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { GetGraph } from '@hero/agent/real-graph';
import { criarServidor } from './server.js';

export interface McpHttpPluginOptions {
  // Quem registra o plugin entrega o `getGraph`. O mesmo `getGraph` registrado em dois lugares
  // (ou usado também pelo /chat) é o que garante uma única instância do grafo por processo.
  getGraph: GetGraph;
}

// Erro de JSON-RPC no formato que o protocolo MCP espera, mesmo quando o problema é de HTTP.
function erroJsonRpc(code: number, message: string) {
  return { jsonrpc: '2.0', error: { code, message }, id: null };
}

// Plugin Fastify que expõe a tool `perguntar` por Streamable HTTP em `POST /mcp`.
//
// Modo stateless: cada requisição ganha seu próprio servidor MCP e seu próprio transporte,
// descartados no fim. Nada fica em memória entre chamadas, então qualquer instância do
// Cloud Run atende qualquer requisição. O custo é que o servidor não pode iniciar mensagens
// por conta própria, e é por isso que GET (stream de servidor) e DELETE (encerrar sessão)
// não fazem sentido aqui e respondem 405.
//
// O prefixo fica por conta de quem registra: no apps/api vira /api/mcp, no standalone /mcp.
export const mcpHttpPlugin: FastifyPluginAsync<McpHttpPluginOptions> = async (
  app,
  { getGraph },
) => {
  app.post('/mcp', async (request, reply) => {
    const servidor = criarServidor(getGraph);
    // `sessionIdGenerator: undefined` é o que desliga as sessões. `enableJsonResponse` devolve
    // um JSON simples em vez de abrir um stream SSE: a tool responde uma vez, e uma resposta
    // simples passa por proxy e Cloud Run sem bufferização.
    const transporte = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    // Daqui em diante o transporte escreve direto no socket; `hijack` diz ao Fastify para não responder.
    reply.hijack();
    reply.raw.on('close', () => {
      void transporte.close();
      void servidor.close();
    });

    try {
      await servidor.connect(transporte);
      await transporte.handleRequest(request.raw, reply.raw, request.body);
    } catch (erro) {
      request.log.error({ err: erro }, 'falha ao atender requisição MCP');
      if (!reply.raw.headersSent) {
        reply.raw.writeHead(500, { 'Content-Type': 'application/json' });
        reply.raw.end(JSON.stringify(erroJsonRpc(-32603, 'Erro interno do servidor.')));
      }
    }
  });

  // Sem sessão não há stream de servidor (GET) nem sessão a encerrar (DELETE).
  const naoPermitido = async (_request: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(405)
      .header('Allow', 'POST')
      .send(
        erroJsonRpc(
          -32000,
          'Método não permitido: este servidor MCP é stateless e só aceita POST.',
        ),
      );
  app.get('/mcp', naoPermitido);
  app.delete('/mcp', naoPermitido);
};
