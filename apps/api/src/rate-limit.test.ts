import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GetGraph } from '@hero/agent/real-graph';
import { build } from './app.js';
import { opcoesDeRateLimit } from './rate-limit.js';

// Grafo que não emite nada: o teste só quer uma rota real para o rate limit contar.
const grafoVazio: GetGraph = async () => ({
  invoke: async () => ({ answer: '' }),
  async *stream() {},
});
const pergunta = { method: 'POST', url: '/api/chat', payload: { question: 'oi' } } as const;

const metricsRegistry = { contentType: 'text/plain', metrics: async () => '# vazio\n' };

describe('opcoesDeRateLimit', () => {
  afterEach(() => vi.restoreAllMocks());

  it('usa os valores padrão sem env', () => {
    expect(opcoesDeRateLimit({})).toMatchObject({ max: 60, timeWindow: '1 minute' });
  });

  it('lê RATE_LIMIT_MAX e RATE_LIMIT_WINDOW (dígitos viram milissegundos)', () => {
    expect(opcoesDeRateLimit({ RATE_LIMIT_MAX: '5', RATE_LIMIT_WINDOW: '30000' })).toMatchObject({
      max: 5,
      timeWindow: 30000,
    });
    expect(opcoesDeRateLimit({ RATE_LIMIT_WINDOW: '30s' })).toMatchObject({ timeWindow: '30s' });
  });

  it('valor inválido avisa e cai no padrão, sem lançar', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(opcoesDeRateLimit({ RATE_LIMIT_MAX: 'muitos' })).toMatchObject({ max: 60 });
  });
});

describe('rate limit na API', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('lê a env no build(): o teste ajusta o valor em runtime', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', '2');
    const app = build({ getChatGraph: grafoVazio });

    const status = [];
    for (let i = 0; i < 3; i++) status.push((await app.inject(pergunta)).statusCode);

    expect(status).toEqual([200, 200, 429]);
  });

  it('responde 429 em problem+json com Retry-After', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', '1');
    const app = build({ getChatGraph: grafoVazio });
    await app.inject(pergunta);

    const response = await app.inject(pergunta);

    expect(response.statusCode).toBe(429);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.headers['retry-after']).toBeDefined();
  });

  it('não limita /api/health nem /api/metrics', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', '1');
    const app = build({ checkDatabase: async () => true, metricsRegistry });

    for (const url of ['/api/health', '/api/metrics']) {
      for (let i = 0; i < 4; i++) {
        expect((await app.inject({ method: 'GET', url })).statusCode).toBe(200);
      }
    }
  });
});
