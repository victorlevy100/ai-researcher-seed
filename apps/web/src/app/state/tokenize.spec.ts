import { tokenize } from './tokenize';

describe('tokenize', () => {
  it('separa por palavra, mantendo o espaço que vem depois', () => {
    expect(tokenize('Lucro de R$ 1 bi')).toEqual(['Lucro ', 'de ', 'R$ ', '1 ', 'bi']);
  });

  it('reconstrói o texto original, inclusive com quebras de linha', () => {
    const texto = 'Primeira linha.\n\nSegunda  linha [1].';
    expect(tokenize(texto).join('')).toBe(texto);
  });

  it('devolve lista vazia para texto vazio', () => {
    expect(tokenize('')).toEqual([]);
  });
});
