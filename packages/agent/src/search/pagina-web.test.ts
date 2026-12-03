import { describe, expect, it } from 'vitest';
import { baixarPagina, dividirEmChunks, extrairTexto, type FetchDePagina } from './pagina-web.js';

describe('extrairTexto', () => {
  it('remove tags, script, style e comentários', () => {
    const html = `<html><head><title>x</title><style>p{}</style></head>
      <body><!-- nota --><script>alert(1)</script><h1>Título</h1><p>Lucro &amp; receita&nbsp;subiram.</p></body></html>`;

    expect(extrairTexto(html)).toBe('Título Lucro & receita subiram.');
  });
});

describe('dividirEmChunks', () => {
  it('devolve um único chunk quando o texto cabe', () => {
    expect(dividirEmChunks('texto curto')).toEqual(['texto curto']);
  });

  it('devolve lista vazia para texto vazio', () => {
    expect(dividirEmChunks('')).toEqual([]);
  });

  it('divide com sobreposição: cada chunk repete o fim do anterior', () => {
    const texto = 'abcdefghijklmnopqrstuvwxyz'; // 26 caracteres

    const chunks = dividirEmChunks(texto, 10, 3);

    expect(chunks).toEqual(['abcdefghij', 'hijklmnopq', 'opqrstuvwx', 'vwxyz']);
  });

  it('não gera chunk extra quando o último termina exatamente no fim do texto', () => {
    expect(dividirEmChunks('abcdefghij', 10, 3)).toEqual(['abcdefghij']);
  });

  it('usa 1000 caracteres com sobreposição de 100 por padrão', () => {
    const chunks = dividirEmChunks('a'.repeat(2000));

    expect(chunks.map((c) => c.length)).toEqual([1000, 1000, 200]);
  });
});

describe('baixarPagina', () => {
  it('devolve o HTML da resposta', async () => {
    const fake: FetchDePagina = async () => ({
      ok: true,
      status: 200,
      text: async () => '<p>oi</p>',
    });

    expect(await baixarPagina('https://exemplo.com', fake)).toBe('<p>oi</p>');
  });

  it('lança erro para status de erro', async () => {
    const fake: FetchDePagina = async () => ({ ok: false, status: 503, text: async () => '' });

    await expect(baixarPagina('https://exemplo.com', fake)).rejects.toThrow('503');
  });

  it('passa um sinal que aborta no timeout', async () => {
    const fake: FetchDePagina = (_url, { signal }) =>
      new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason)),
      );

    await expect(baixarPagina('https://exemplo.com', fake, 20)).rejects.toThrow();
  });
});
