import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeGoogleCustomSearchProvider } from './google-custom-search.js';

function stubFetch(corpo: unknown, init: { status?: number } = {}) {
  const fetchFake = vi.fn(async () => Response.json(corpo, { status: init.status ?? 200 }));
  vi.stubGlobal('fetch', fetchFake);
  return fetchFake;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('makeGoogleCustomSearchProvider', () => {
  it('faz GET com key, cx e q como query params', async () => {
    const fetchFake = stubFetch({ items: [] });

    await makeGoogleCustomSearchProvider('chave-de-teste', 'cx-de-teste').search(
      'lucro & receita da Vale',
    );

    expect(fetchFake).toHaveBeenCalledTimes(1);
    const [endereco] = fetchFake.mock.calls[0] as unknown as [string];
    const url = new URL(endereco);
    expect(`${url.origin}${url.pathname}`).toBe('https://www.googleapis.com/customsearch/v1');
    expect(url.searchParams.get('key')).toBe('chave-de-teste');
    expect(url.searchParams.get('cx')).toBe('cx-de-teste');
    expect(url.searchParams.get('q')).toBe('lucro & receita da Vale');
  });

  it('passa um AbortSignal de timeout no fetch', async () => {
    const fetchFake = stubFetch({ items: [] });

    await makeGoogleCustomSearchProvider('k', 'cx').search('q');

    const [, init] = fetchFake.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('mapeia items[] para SearchResult[]', async () => {
    stubFetch({
      items: [
        {
          title: 'Vale divulga resultado',
          snippet: 'Receita de R$ 40 bi.',
          link: 'https://exemplo.com/a',
          displayLink: 'exemplo.com',
        },
        { title: 'Outra notícia', snippet: 'Texto.', link: 'https://exemplo.com/b' },
      ],
    });

    const resultados = await makeGoogleCustomSearchProvider('k', 'cx').search('q');

    expect(resultados).toEqual([
      {
        title: 'Vale divulga resultado',
        snippet: 'Receita de R$ 40 bi.',
        url: 'https://exemplo.com/a',
      },
      { title: 'Outra notícia', snippet: 'Texto.', url: 'https://exemplo.com/b' },
    ]);
  });

  it('devolve lista vazia quando o Google omite items', async () => {
    stubFetch({ searchInformation: { totalResults: '0' } });

    expect(await makeGoogleCustomSearchProvider('k', 'cx').search('q')).toEqual([]);
  });

  it('lança erro com o status quando a API responde com falha', async () => {
    stubFetch({ error: { message: 'quota' } }, { status: 429 });

    await expect(makeGoogleCustomSearchProvider('k', 'cx').search('q')).rejects.toThrow(
      'Google Custom Search respondeu 429',
    );
  });
});
