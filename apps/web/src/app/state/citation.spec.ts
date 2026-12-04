import { ORIGEM_CORPUS, parseAnswer } from './citation';

describe('parseAnswer', () => {
  it('separa o corpo do bloco Fontes: e extrai uma citação por linha', () => {
    const texto = [
      'O lucro líquido da Petrobras foi de R$ 1 bi [1].',
      '',
      'Fontes:',
      '- PETR4, 2T25 (data-base 30/06/2025): https://dados.cvm.gov.br/petr4-2t25',
      '- Petrobras divulga resultado: https://www.exemplo.com/noticia',
    ].join('\n');

    const { body, citations } = parseAnswer(texto);

    expect(body).toBe('O lucro líquido da Petrobras foi de R$ 1 bi [1].');
    expect(citations).toEqual([
      {
        label: 'PETR4, 2T25 (data-base 30/06/2025)',
        url: 'https://dados.cvm.gov.br/petr4-2t25',
        period: '2T25 (data-base 30/06/2025)',
        origin: ORIGEM_CORPUS,
      },
      {
        label: 'Petrobras divulga resultado',
        url: 'https://www.exemplo.com/noticia',
        period: null,
        origin: 'www.exemplo.com',
      },
    ]);
  });

  it('aceita "·" como separador entre ticker e período', () => {
    const { citations } = parseAnswer(
      'Corpo.\n\nFontes:\n- VALE3 · 1T25 (data-base 31/03/2025): https://x.test/v',
    );

    expect(citations[0]).toMatchObject({
      period: '1T25 (data-base 31/03/2025)',
      origin: ORIGEM_CORPUS,
    });
  });

  it('mantém ":" dentro do título da fonte web', () => {
    const { citations } = parseAnswer(
      'Corpo.\n\nFontes:\n- Resultado: lucro sobe: https://x.test/a',
    );

    expect(citations[0]).toMatchObject({ label: 'Resultado: lucro sobe', url: 'https://x.test/a' });
  });

  it('devolve o texto inteiro como corpo quando não há bloco de fontes', () => {
    expect(parseAnswer('  Só texto.  ')).toEqual({ body: 'Só texto.', citations: [] });
  });

  it('trata "Fontes: nenhuma fonte foi recuperada." como sem citações', () => {
    expect(parseAnswer('Corpo.\n\nFontes: nenhuma fonte foi recuperada.')).toEqual({
      body: 'Corpo.',
      citations: [],
    });
  });

  it('ignora linhas do bloco que não têm rótulo e URL', () => {
    const { citations } = parseAnswer('Corpo.\n\nFontes:\n- sem url aqui\n\n- A: https://x.test/a');

    expect(citations).toHaveLength(1);
  });
});
