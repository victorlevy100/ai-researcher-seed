import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GetGraph } from '@hero/agent/real-graph';
import { build } from './app.js';
import { lerTrustProxy } from './trust-proxy.js';

describe('lerTrustProxy', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    [undefined, 2],
    ['', 2],
    ['1', 1],
    ['3', 3],
    ['0', false],
    ['false', false],
    ['true', true],
  ])('TRUST_PROXY=%s vira %s', (valor, esperado) => {
    expect(lerTrustProxy({ TRUST_PROXY: valor })).toBe(esperado);
  });

  it('valor inválido avisa e cai no padrão', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(lerTrustProxy({ TRUST_PROXY: 'muitos' })).toBe(2);
  });
});

describe('rate limit por IP do usuário', () => {
  afterEach(() => vi.unstubAllEnvs());

  const grafoVazio: GetGraph = async () => ({
    invoke: async () => ({ answer: '' }),
    async *stream() {},
  });
  // O proxy do Google anexa o IP que ele viu; o socket é o do próprio proxy (10.0.0.1).
  const pedidoDe = (ip: string) =>
    ({
      method: 'POST',
      url: '/api/chat',
      remoteAddress: '10.0.0.1',
      headers: { 'x-forwarded-for': ip },
      payload: { question: 'oi' },
    }) as const;

  it('com 1 salto confiável, usuários diferentes têm baldes diferentes', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', '1');
    vi.stubEnv('TRUST_PROXY', '1');
    const app = build({ getChatGraph: grafoVazio });

    expect((await app.inject(pedidoDe('203.0.113.1'))).statusCode).toBe(200);
    expect((await app.inject(pedidoDe('203.0.113.1'))).statusCode).toBe(429);
    expect((await app.inject(pedidoDe('203.0.113.2'))).statusCode).toBe(200);
  });

  it('sem trust proxy, o X-Forwarded-For é ignorado e todos caem no IP do socket', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', '1');
    vi.stubEnv('TRUST_PROXY', 'false');
    const app = build({ getChatGraph: grafoVazio });

    expect((await app.inject(pedidoDe('203.0.113.1'))).statusCode).toBe(200);
    expect((await app.inject(pedidoDe('203.0.113.2'))).statusCode).toBe(429);
  });

  it('entrada forjada pelo cliente à esquerda do salto confiável não escapa do limite', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', '1');
    vi.stubEnv('TRUST_PROXY', '1');
    const app = build({ getChatGraph: grafoVazio });

    // O cliente real é 203.0.113.1; ele forja a primeira entrada, mas o proxy confiável anexa o IP verdadeiro.
    expect((await app.inject(pedidoDe('1.1.1.1, 203.0.113.1'))).statusCode).toBe(200);
    expect((await app.inject(pedidoDe('9.9.9.9, 203.0.113.1'))).statusCode).toBe(429);
  });
});
