import type { FastifyPluginAsync } from 'fastify';
import type { GetGraph } from '@hero/agent/real-graph';
import { chatRequestSchema } from '@hero/contracts';
import { traduzirChunk, type ChatEvent } from './chat-event.js';

// A rota recebe o `getGraph`, não o grafo: é o mesmo `getGraph` que o /api/mcp recebe, então os
// dois usam a mesma instância (um SearchProvider, um circuit breaker). Os testes entregam um
// `getGraph` que devolve um fake sem LLM nem Postgres.
export interface ChatRouteOptions {
  getGraph: GetGraph;
}

function escreverEvento(raw: NodeJS.WritableStream, evento: ChatEvent): void {
  raw.write(`event: ${evento.type}\ndata: ${JSON.stringify(evento)}\n\n`);
}

const chatRoute: FastifyPluginAsync<ChatRouteOptions> = async (app, { getGraph }) => {
  app.post('/chat', async (request, reply) => {
    // Corpo inválido lança ZodError; o error handler central responde 400 (o stream ainda não começou).
    const corpo = chatRequestSchema.parse(request.body);

    // Daqui em diante escrevemos direto no socket; `hijack` diz ao Fastify para não responder.
    reply.hijack();
    // `no-transform` impede o Cloud Run de bufferizar a resposta inteira.
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });

    let clienteDesconectou = false;
    reply.raw.on('close', () => {
      clienteDesconectou = true;
    });

    try {
      // Obter o grafo também pode falhar (variável faltando, banco fora): cai no mesmo catch.
      const grafo = await getGraph();

      for await (const chunk of grafo.stream({ question: corpo.question })) {
        if (clienteDesconectou) break;
        for (const evento of traduzirChunk(chunk)) escreverEvento(reply.raw, evento);
      }
    } catch (erro) {
      // Erro no meio do stream: o status 200 já foi enviado, então o erro vai como evento.
      request.log.error({ err: erro }, 'falha ao executar o grafo');
      if (!clienteDesconectou) {
        escreverEvento(reply.raw, {
          type: 'error',
          message: 'Não foi possível concluir a resposta.',
        });
      }
    }

    reply.raw.end();
  });
};

export default chatRoute;
