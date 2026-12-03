import { describe, expect, it } from 'vitest';
import { combinarPorSimilaridade, type DocumentoRecuperado } from './retrieve-similar.js';

const corpus = (similaridade: number): DocumentoRecuperado => ({
  origem: 'corpus',
  ticker: 'PETR4',
  companyName: 'Petrobras',
  setor: 'Petróleo',
  period: '2T25',
  periodEnd: '2025-06-30',
  sourceUrl: 'https://dados.cvm.gov.br/exemplo',
  fetchedAt: new Date('2025-08-01T00:00:00Z'),
  paragraph: 'Parágrafo.',
  similaridade,
});

const web = (similaridade: number): DocumentoRecuperado => ({
  origem: 'web',
  title: 'Notícia',
  content: 'Texto.',
  sourceUrl: 'https://site.com',
  fetchedAt: new Date('2026-01-01T00:00:00Z'),
  similaridade,
});

describe('combinarPorSimilaridade', () => {
  it('mistura corpus e web ordenando só pela similaridade', () => {
    const resultado = combinarPorSimilaridade(
      [
        [corpus(0.7), corpus(0.5)],
        [web(0.9), web(0.6)],
      ],
      10,
    );

    expect(resultado.map((d) => [d.origem, d.similaridade])).toEqual([
      ['web', 0.9],
      ['corpus', 0.7],
      ['web', 0.6],
      ['corpus', 0.5],
    ]);
  });

  it('corta no top-k', () => {
    const resultado = combinarPorSimilaridade([[corpus(0.7)], [web(0.9), web(0.8)]], 2);

    expect(resultado.map((d) => d.similaridade)).toEqual([0.9, 0.8]);
  });
});
