import { describe, expect, it } from 'vitest';
import type { NovoDocumentoWeb } from '../db/gravar-documentos-web.js';
import type { SearchResult } from '../search/search-provider.js';
import { makeWebSearchNode, montarQueries } from './web-search.js';

const AGORA = new Date('2026-01-10T12:00:00Z');

function resultado(n: number): SearchResult {
  return { title: `Título ${n}`, snippet: '', url: `https://site${n}.com/pagina` };
}

// Fakes: sem rede e sem banco. Guardam o que receberam para o teste conferir.
function montarFakes(
  opcoes: { resultadosPorQuery?: SearchResult[]; paginasComFalha?: string[] } = {},
) {
  const queries: string[] = [];
  const gravados: NovoDocumentoWeb[][] = [];
  const baixadas: string[] = [];
  const resultados = opcoes.resultadosPorQuery ?? [resultado(1)];

  const searchProvider = {
    search: async (query: string) => {
      queries.push(query);
      return resultados;
    },
  };
  const embeddings = {
    embedDocuments: async (textos: string[]) => textos.map(() => [0.1, 0.2]),
  };
  const baixarHtml = async (url: string) => {
    baixadas.push(url);
    if (opcoes.paginasComFalha?.includes(url)) throw new Error('fora do ar');
    return `<p>Conteúdo de ${url}</p>`;
  };
  const gravar = async (linhas: NovoDocumentoWeb[]) => {
    gravados.push(linhas);
  };

  return { queries, gravados, baixadas, searchProvider, embeddings, baixarHtml, gravar };
}

describe('montarQueries', () => {
  it('monta uma query por aspecto faltante', () => {
    expect(montarQueries('Por que o lucro caiu?', ['motivo da queda', 'notícias'])).toEqual([
      'Por que o lucro caiu? motivo da queda',
      'Por que o lucro caiu? notícias',
    ]);
  });

  it('usa só a pergunta quando não há aspectos', () => {
    expect(montarQueries('Por que o lucro caiu?', [])).toEqual(['Por que o lucro caiu?']);
  });
});

describe('nó webSearch', () => {
  it('grava um documento por chunk com query, título, url, datas e embedding', async () => {
    const fakes = montarFakes();
    const no = makeWebSearchNode({ ...fakes, agora: () => AGORA });

    const saida = await no({ question: 'pergunta', missingAspects: ['aspecto'] });

    expect(saida).toEqual({ webChunks: 1 });
    expect(fakes.gravados).toHaveLength(1);
    expect(fakes.gravados[0]![0]).toEqual({
      query: 'pergunta aspecto',
      title: 'Título 1',
      content: 'Conteúdo de https://site1.com/pagina',
      sourceUrl: 'https://site1.com/pagina',
      fetchedAt: AGORA,
      expiresAt: new Date('2026-01-17T12:00:00Z'), // TTL padrão: 7 dias
      embedding: [0.1, 0.2],
    });
  });

  it('segue para a próxima query quando a busca de uma falha', async () => {
    const fakes = montarFakes();
    const queriesTentadas: string[] = [];
    const searchProvider = {
      search: async (query: string) => {
        queriesTentadas.push(query);
        if (query.endsWith('primeiro')) throw new Error('Serper fora do ar');
        return fakes.searchProvider.search(query);
      },
    };
    const no = makeWebSearchNode({ ...fakes, searchProvider, agora: () => AGORA });

    const saida = await no({ question: 'pergunta', missingAspects: ['primeiro', 'segundo'] });

    expect(queriesTentadas).toEqual(['pergunta primeiro', 'pergunta segundo']);
    expect(saida).toEqual({ webChunks: 1 });
    expect(fakes.gravados[0]![0]!.query).toBe('pergunta segundo');
  });

  it('não propaga o erro quando todas as buscas falham: grava nada e devolve zero chunks', async () => {
    const fakes = montarFakes();
    const searchProvider = {
      search: async () => {
        throw new Error('circuito aberto');
      },
    };
    const no = makeWebSearchNode({ ...fakes, searchProvider });

    const saida = await no({ question: 'pergunta', missingAspects: ['a', 'b'] });

    expect(saida).toEqual({ webChunks: 0 });
    expect(fakes.gravados).toEqual([[]]);
  });

  it('respeita o TTL informado', async () => {
    const fakes = montarFakes();
    const no = makeWebSearchNode({ ...fakes, agora: () => AGORA, ttlDias: 1 });

    await no({ question: 'pergunta', missingAspects: [] });

    expect(fakes.gravados[0]![0]!.expiresAt).toEqual(new Date('2026-01-11T12:00:00Z'));
  });

  it('faz uma busca por aspecto, ou uma só com a pergunta se a lista for vazia', async () => {
    const comAspectos = montarFakes();
    await makeWebSearchNode(comAspectos)({ question: 'q', missingAspects: ['a', 'b'] });
    expect(comAspectos.queries).toEqual(['q a', 'q b']);

    const semAspectos = montarFakes();
    await makeWebSearchNode(semAspectos)({ question: 'q', missingAspects: [] });
    expect(semAspectos.queries).toEqual(['q']);
  });

  it('usa só os 3 primeiros resultados de cada query', async () => {
    const fakes = montarFakes({ resultadosPorQuery: [1, 2, 3, 4, 5].map(resultado) });

    await makeWebSearchNode(fakes)({ question: 'q', missingAspects: [] });

    expect(fakes.baixadas).toEqual([
      'https://site1.com/pagina',
      'https://site2.com/pagina',
      'https://site3.com/pagina',
    ]);
  });

  it('ignora a página que falhou e segue com as outras', async () => {
    const fakes = montarFakes({
      resultadosPorQuery: [1, 2, 3].map(resultado),
      paginasComFalha: ['https://site2.com/pagina'],
    });

    const saida = await makeWebSearchNode(fakes)({ question: 'q', missingAspects: [] });

    expect(saida).toEqual({ webChunks: 2 });
    expect(fakes.gravados[0]!.map((l) => l.sourceUrl)).toEqual([
      'https://site1.com/pagina',
      'https://site3.com/pagina',
    ]);
  });

  it('gera vários chunks para uma página longa', async () => {
    const fakes = montarFakes();
    fakes.baixarHtml = async () => `<p>${'a'.repeat(2500)}</p>`;

    const saida = await makeWebSearchNode(fakes)({ question: 'q', missingAspects: [] });

    expect(saida.webChunks).toBe(3); // passo de 900: 0-1000, 900-1900, 1800-2500
  });
});
