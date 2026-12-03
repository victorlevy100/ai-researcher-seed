import { describe, expect, it } from 'vitest';
import type { BuscarSimilares, DocumentoRecuperado } from '../db/retrieve-similar.js';
import { makeRetrieveNode } from './retrieve.js';

const documentoFake: DocumentoRecuperado = {
  origem: 'corpus',
  ticker: 'PETR4',
  companyName: 'Petrobras',
  setor: 'Petróleo',
  period: '2T25',
  periodEnd: '2025-06-30',
  sourceUrl: 'https://dados.cvm.gov.br/exemplo',
  fetchedAt: new Date('2025-08-01T00:00:00Z'),
  paragraph: 'Parágrafo de teste.',
  similaridade: 0.9,
};

// Fakes: sem rede e sem banco. Guardam o que receberam para o teste conferir.
function montarFakes() {
  const chamadas = { textos: [] as string[], buscas: [] as { vetor: number[]; topK: number }[] };
  const embeddings = {
    embedQuery: async (texto: string) => {
      chamadas.textos.push(texto);
      return [0.1, 0.2, 0.3];
    },
  };
  const buscar: BuscarSimilares = async (vetor, topK) => {
    chamadas.buscas.push({ vetor, topK });
    return [documentoFake];
  };
  return { chamadas, embeddings, buscar };
}

describe('nó retrieve', () => {
  it('gera o embedding da pergunta e devolve os documentos encontrados', async () => {
    const { chamadas, embeddings, buscar } = montarFakes();

    const resultado = await makeRetrieveNode(
      embeddings,
      buscar,
    )({ question: 'Qual o lucro da Petrobras?' });

    expect(chamadas.textos).toEqual(['Qual o lucro da Petrobras?']);
    expect(chamadas.buscas[0]?.vetor).toEqual([0.1, 0.2, 0.3]);
    expect(resultado).toEqual({ documents: [documentoFake] });
  });

  it('usa top-k 5 por padrão', async () => {
    const { chamadas, embeddings, buscar } = montarFakes();

    await makeRetrieveNode(embeddings, buscar)({ question: 'pergunta' });

    expect(chamadas.buscas[0]?.topK).toBe(5);
  });

  it('aceita outro top-k', async () => {
    const { chamadas, embeddings, buscar } = montarFakes();

    await makeRetrieveNode(embeddings, buscar, 3)({ question: 'pergunta' });

    expect(chamadas.buscas[0]?.topK).toBe(3);
  });
});
