import { describe, expect, it } from 'vitest';
import { DIMENSOES_EMBEDDING } from '../db/schema.js';
import { criarEmbeddings } from '../embeddings.js';
import { buildGraph } from '../graph.js';
import { makeAnswerNode } from '../nodes/answer.js';
import { criarSearchProvider, criarBaixarHtml } from '../search/index.js';
import { DOCUMENTO_VALE_3T25 } from './documento-vale-3t25.js';
import {
  RESPOSTA_DEMO,
  criarAnswerLlmDemo,
  criarBuscarDemo,
  criarGradeLlmDemo,
} from './grafo-demo.js';
import { modoDemo } from './modo-demo.js';

describe('modoDemo', () => {
  it('só o texto "true" liga o modo', () => {
    expect(modoDemo({ DEMO: 'true' })).toBe(true);
    expect(modoDemo({ DEMO: 'false' })).toBe(false);
    expect(modoDemo({ DEMO: '1' })).toBe(false);
    expect(modoDemo({})).toBe(false);
  });
});

describe('criarEmbeddings em modo DEMO', () => {
  const embeddings = criarEmbeddings({ DEMO: 'true' });

  it('devolve um vetor de zeros, com a dimensão da coluna, para a pergunta', async () => {
    const vetor = await embeddings.embedQuery('qualquer coisa');
    expect(vetor).toHaveLength(DIMENSOES_EMBEDDING);
    expect(vetor.every((n) => n === 0)).toBe(true);
  });

  it('devolve um vetor de zeros por texto, na mesma quantidade', async () => {
    const vetores = await embeddings.embedDocuments(['a', 'b', 'c']);
    expect(vetores).toHaveLength(3);
    expect(vetores.every((v) => v.length === DIMENSOES_EMBEDDING && v.every((n) => n === 0))).toBe(
      true,
    );
  });

  it('não exige MODEL_EMBEDDING; sem DEMO exige', () => {
    expect(() => criarEmbeddings({ DEMO: 'true' })).not.toThrow();
    expect(() => criarEmbeddings({})).toThrow('MODEL_EMBEDDING não definida');
  });
});

describe('criarBuscarDemo', () => {
  it('sempre devolve o mesmo documento real da Vale 3T25', async () => {
    const buscar = criarBuscarDemo();
    const a = await buscar([1, 2, 3], 5);
    const b = await buscar([9, 9, 9], 1);
    expect(a).toEqual([DOCUMENTO_VALE_3T25]);
    expect(b).toEqual(a);
    expect(a[0]).toMatchObject({ ticker: 'VALE', period: '3T25', periodEnd: '2025-09-30' });
  });
});

describe('criarGradeLlmDemo', () => {
  it('sempre considera o contexto suficiente', async () => {
    const resultado = await criarGradeLlmDemo().invoke('qualquer prompt');
    expect(resultado).toEqual({ sufficient: true, missingAspects: [] });
  });
});

describe('criarAnswerLlmDemo', () => {
  it('devolve sempre a mesma resposta fixa', async () => {
    const llm = criarAnswerLlmDemo();
    expect(await llm.invoke('uma pergunta')).toBe(RESPOSTA_DEMO);
    expect(await llm.invoke('outra pergunta')).toBe(RESPOSTA_DEMO);
  });
});

describe('grafo inteiro em modo DEMO', () => {
  it('responde pela Vale 3T25 em uma passada, sem webSearch, com citação e data-base', async () => {
    const env = { DEMO: 'true' };
    const embeddings = criarEmbeddings(env);
    let gravacoes = 0;

    const grafo = buildGraph({
      embeddings,
      buscar: criarBuscarDemo(),
      classificador: criarGradeLlmDemo(),
      webSearch: {
        searchProvider: criarSearchProvider(env),
        embeddings,
        gravar: async () => {
          gravacoes += 1;
        },
        baixarHtml: criarBaixarHtml(env),
      },
    });

    const estado = await grafo.invoke({ question: 'Como foi a receita da Vale?' });
    expect(estado.sufficient).toBe(true);
    expect(estado.iterations).toBe(1);
    expect(estado.webChunks).toBe(0);
    expect(gravacoes).toBe(0);

    const { answer } = await makeAnswerNode(criarAnswerLlmDemo())(estado);
    expect(answer).toContain('R$ 56,7 bilhões');
    expect(answer).toContain('VALE, 3T25 (data-base 30/09/2025)');
  });
});
