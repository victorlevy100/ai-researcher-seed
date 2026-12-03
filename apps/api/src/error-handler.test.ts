import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CircuitoAbertoError } from '@hero/agent/search';
import { problemDetailsSchema } from '@hero/contracts';
import { errorHandler } from './error-handler.js';

// App mínima: só o error handler e uma rota que lança o erro recebido na URL.
function appQueLanca(erro: () => Error) {
  const app = Fastify();
  app.setErrorHandler(errorHandler);
  app.get('/falha', async () => {
    throw erro();
  });
  app.post('/corpo', async (request) => z.object({ nome: z.string() }).parse(request.body));
  return app;
}

describe('errorHandler', () => {
  it('mapeia ZodError para 400 com os campos inválidos no detail', async () => {
    const app = appQueLanca(() => new Error('não usado'));

    const response = await app.inject({ method: 'POST', url: '/corpo', payload: { nome: 42 } });

    expect(response.statusCode).toBe(400);
    expect(response.headers['content-type']).toContain('application/problem+json');
    const problema = problemDetailsSchema.parse(response.json());
    expect(problema).toMatchObject({
      type: 'about:blank',
      title: 'Requisição inválida',
      status: 400,
    });
    expect(problema.detail).toContain('nome');
  });

  it('mapeia CircuitoAbertoError para 503 com Retry-After', async () => {
    const app = appQueLanca(() => new CircuitoAbertoError(30));

    const response = await app.inject({ method: 'GET', url: '/falha' });

    expect(response.statusCode).toBe(503);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.headers['retry-after']).toBe('30');
    expect(problemDetailsSchema.parse(response.json()).status).toBe(503);
  });

  it('mapeia qualquer outro erro para 500 genérico, sem vazar a mensagem nem a stack', async () => {
    const app = appQueLanca(() => new Error('senha do banco: hunter2'));

    const response = await app.inject({ method: 'GET', url: '/falha' });

    expect(response.statusCode).toBe(500);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(problemDetailsSchema.parse(response.json())).toMatchObject({
      title: 'Erro interno',
      status: 500,
    });
    expect(response.payload).not.toContain('hunter2');
    expect(response.payload).not.toContain('error-handler.test');
  });

  it('mantém 400 para erro de cliente do próprio Fastify (JSON malformado), em vez de virar 500', async () => {
    const app = appQueLanca(() => new Error('não usado'));

    const response = await app.inject({
      method: 'POST',
      url: '/corpo',
      headers: { 'content-type': 'application/json' },
      payload: '{quebrado',
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers['content-type']).toContain('application/problem+json');
  });
});
