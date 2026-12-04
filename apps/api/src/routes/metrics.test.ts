import { describe, expect, it } from 'vitest';
import { build } from '../app.js';
import type { MetricsRegistry } from './metrics.js';

// Registry falso: só as duas propriedades da interface, sem prom-client.
function registryFalso(texto: string): MetricsRegistry {
  return {
    contentType: 'text/plain; version=0.0.4; charset=utf-8',
    metrics: async () => texto,
  };
}

describe('GET /api/metrics', () => {
  it('devolve o texto do registry com o Content-Type do formato Prometheus', async () => {
    const texto = 'llm_tokens_total{node="grade",model="m",kind="input"} 42\n';
    const app = build({ metricsRegistry: registryFalso(texto) });

    const response = await app.inject({ method: 'GET', url: '/api/metrics' });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('text/plain; version=0.0.4; charset=utf-8');
    expect(response.body).toBe(texto);
  });

  it('sem registry a rota não existe', async () => {
    const response = await build().inject({ method: 'GET', url: '/api/metrics' });

    expect(response.statusCode).toBe(404);
  });

  it('falha ao ler o registry vira erro 500 em problem+json', async () => {
    const quebrado: MetricsRegistry = {
      contentType: 'text/plain',
      metrics: async () => {
        throw new Error('boom');
      },
    };

    const response = await build({ metricsRegistry: quebrado }).inject({
      method: 'GET',
      url: '/api/metrics',
    });

    expect(response.statusCode).toBe(500);
    expect(response.headers['content-type']).toContain('application/problem+json');
  });
});
