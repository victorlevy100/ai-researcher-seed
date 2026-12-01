import { describe, expect, it } from 'vitest';
import { DIMENSOES_EMBEDDING } from '../db/schema.js';
import { conferirEmbeddings, dividirEmLotes } from './embeddings.js';

describe('dividirEmLotes', () => {
  it('divide 25 itens em lotes de 10, 10 e 5', () => {
    const itens = Array.from({ length: 25 }, (_, i) => i);
    expect(dividirEmLotes(itens, 10).map((lote) => lote.length)).toEqual([10, 10, 5]);
  });

  it('mantém a ordem e devolve lista vazia para entrada vazia', () => {
    expect(dividirEmLotes([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
    expect(dividirEmLotes([], 10)).toEqual([]);
  });
});

describe('conferirEmbeddings', () => {
  const vetor = new Array<number>(DIMENSOES_EMBEDDING).fill(0);

  it('aceita um vetor por texto com a dimensão da coluna', () => {
    expect(() => conferirEmbeddings(['a', 'b'], [vetor, vetor])).not.toThrow();
  });

  it('rejeita quantidade diferente de vetores', () => {
    expect(() => conferirEmbeddings(['a', 'b'], [vetor])).toThrow('recebi 1');
  });

  it('rejeita dimensão diferente da coluna (ex.: os 3072 padrão do modelo)', () => {
    expect(() => conferirEmbeddings(['a'], [new Array<number>(3072).fill(0)])).toThrow('3072');
  });
});
