import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeSerperProvider } from './serper.js';

// fetch fake: devolve o JSON combinado e guarda a chamada para o teste conferir.
function stubFetch(corpo: unknown, init: { status?: number } = {}) {
  const fetchFake = vi.fn(async () => Response.json(corpo, { status: init.status ?? 200 }));
  vi.stubGlobal('fetch', fetchFake);
  return fetchFake;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('makeSerperProvider', () => {
  it('faz POST com a chave no header e a query no corpo', async () => {
    const fetchFake = stubFetch({ organic: [] });

    await makeSerperProvider('chave-de-teste').search('lucro da Petrobras');

    expect(fetchFake).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFake.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://google.serper.dev/search');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-API-KEY']).toBe('chave-de-teste');
    expect(JSON.parse(init.body as string)).toEqual({ q: 'lucro da Petrobras' });
  });

  it('passa um AbortSignal de timeout no fetch', async () => {
    const fetchFake = stubFetch({ organic: [] });

    await makeSerperProvider('k').search('q');

    const [, init] = fetchFake.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('mapeia organic[] para SearchResult[]', async () => {
    stubFetch({
      organic: [
        {
          title: 'Petrobras divulga resultado',
          snippet: 'Lucro de R$ 26 bi.',
          link: 'https://exemplo.com/a',
          position: 1,
        },
        { title: 'Outra notícia', snippet: 'Texto.', link: 'https://exemplo.com/b', position: 2 },
      ],
    });

    const resultados = await makeSerperProvider('k').search('q');

    expect(resultados).toEqual([
      {
        title: 'Petrobras divulga resultado',
        snippet: 'Lucro de R$ 26 bi.',
        url: 'https://exemplo.com/a',
      },
      { title: 'Outra notícia', snippet: 'Texto.', url: 'https://exemplo.com/b' },
    ]);
  });

  it('devolve lista vazia quando não há organic', async () => {
    stubFetch({});

    expect(await makeSerperProvider('k').search('q')).toEqual([]);
  });

  it('usa snippet vazio quando o resultado não traz snippet', async () => {
    stubFetch({ organic: [{ title: 'Sem snippet', link: 'https://exemplo.com' }] });

    const [resultado] = await makeSerperProvider('k').search('q');

    expect(resultado?.snippet).toBe('');
  });

  it('lança erro com o status quando a API responde com falha', async () => {
    stubFetch({ message: 'Unauthorized' }, { status: 401 });

    await expect(makeSerperProvider('k').search('q')).rejects.toThrow('Serper respondeu 401');
  });
});
