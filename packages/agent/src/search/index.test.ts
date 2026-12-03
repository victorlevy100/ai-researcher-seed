import { afterEach, describe, expect, it, vi } from 'vitest';
import { criarSearchProvider } from './index.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

// Descobre qual provedor a fábrica montou olhando para a primeira URL chamada.
async function urlChamadaPor(env: NodeJS.ProcessEnv): Promise<string> {
  const fetchFake = vi.fn(async () => Response.json({}));
  vi.stubGlobal('fetch', fetchFake);

  await criarSearchProvider(env).search('q');

  return (fetchFake.mock.calls[0] as unknown as [string])[0];
}

describe('criarSearchProvider', () => {
  it('usa o Serper por padrão, sem SEARCH_PROVIDER', async () => {
    expect(await urlChamadaPor({ SERPER_API_KEY: 'k' })).toContain('google.serper.dev');
  });

  it('usa o Serper quando SEARCH_PROVIDER=serper', async () => {
    expect(await urlChamadaPor({ SEARCH_PROVIDER: 'serper', SERPER_API_KEY: 'k' })).toContain(
      'google.serper.dev',
    );
  });

  it('usa o Google Custom Search quando SEARCH_PROVIDER=google', async () => {
    const url = await urlChamadaPor({
      SEARCH_PROVIDER: 'google',
      GOOGLE_SEARCH_API_KEY: 'k',
      GOOGLE_SEARCH_CX: 'cx',
    });

    expect(url).toContain('googleapis.com/customsearch/v1');
  });

  it('envolve o Serper com retry: uma falha passageira não derruba a busca', async () => {
    vi.useFakeTimers();
    try {
      const fetchFake = vi
        .fn()
        .mockResolvedValueOnce(Response.json({}, { status: 503 }))
        .mockResolvedValue(Response.json({ organic: [] }));
      vi.stubGlobal('fetch', fetchFake);

      const busca = criarSearchProvider({ SERPER_API_KEY: 'k' }).search('q');
      await vi.advanceTimersByTimeAsync(500); // o backoff da 1ª falha

      expect(await busca).toEqual([]);
      expect(fetchFake).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('o modo DEMO responde pela fixture, sem rede', async () => {
    const fetchFake = vi.fn();
    vi.stubGlobal('fetch', fetchFake);

    await criarSearchProvider({ DEMO: 'true' }).search('q');

    expect(fetchFake).not.toHaveBeenCalled();
  });

  it('falha dizendo que falta SERPER_API_KEY', () => {
    expect(() => criarSearchProvider({})).toThrow('SERPER_API_KEY não definida');
  });

  it('falha dizendo qual variável do Google falta', () => {
    expect(() =>
      criarSearchProvider({ SEARCH_PROVIDER: 'google', GOOGLE_SEARCH_CX: 'cx' }),
    ).toThrow('GOOGLE_SEARCH_API_KEY não definida');
    expect(() =>
      criarSearchProvider({ SEARCH_PROVIDER: 'google', GOOGLE_SEARCH_API_KEY: 'k' }),
    ).toThrow('GOOGLE_SEARCH_CX não definida');
  });

  it('falha com provedor desconhecido, citando o nome recebido', () => {
    expect(() => criarSearchProvider({ SEARCH_PROVIDER: 'bing' })).toThrow('"bing" desconhecido');
  });
});
