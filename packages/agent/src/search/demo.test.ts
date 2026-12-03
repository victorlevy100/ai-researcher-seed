import { describe, expect, it } from 'vitest';
import { baixarHtmlDemo, makeDemoSearchProvider } from './demo.js';
import { FIXTURES_DEMO, PAGINAS_DEMO, RESULTADOS_GENERICOS_DEMO } from './fixtures-demo.js';
import { criarBaixarHtml, criarSearchProvider } from './index.js';
import { extrairTexto } from './pagina-web.js';

const provider = makeDemoSearchProvider();

// Perguntas reais do grupo B do evals/dataset.json.
const PERGUNTAS_GRUPO_B = [
  { pergunta: 'Por que a receita da Vale caiu do 4T25 para o 1T26?', empresa: 'Vale' },
  {
    pergunta: 'Qual é o guidance de produção de minério de ferro da Vale para o próximo ano?',
    empresa: 'Vale',
  },
  { pergunta: 'Houve algum fato relevante recente envolvendo a Petrobras?', empresa: 'Petrobras' },
  { pergunta: 'O que motivou o prejuízo da Klabin no 1T26?', empresa: 'Klabin' },
];

describe('SearchProvider de demonstração', () => {
  it.each(PERGUNTAS_GRUPO_B)(
    'casa "$pergunta" com a fixture de $empresa',
    async ({ pergunta, empresa }) => {
      const resultados = await provider.search(pergunta);
      const esperados = FIXTURES_DEMO.find((f) => f.empresa === empresa)!.resultados;
      expect(resultados).toEqual(esperados);
      expect(resultados.length).toBeGreaterThan(0);
    },
  );

  it('casa pelo ticker, sem diferenciar maiúsculas nem acentos', async () => {
    const petrobras = FIXTURES_DEMO.find((f) => f.empresa === 'Petrobras')!.resultados;
    expect(await provider.search('dividendos PETR4 2026')).toEqual(petrobras);
    expect(await provider.search('PETROBRÁS hoje')).toEqual(petrobras);
  });

  it('o nó webSearch monta a query como "pergunta + aspecto": o casamento continua funcionando', async () => {
    const vale = FIXTURES_DEMO.find((f) => f.empresa === 'Vale')!.resultados;
    expect(await provider.search('Qual a receita da Vale? motivo da queda')).toEqual(vale);
  });

  it('pergunta sem fixture cai na genérica e nunca lança', async () => {
    for (const query of ['Quais são os planos de expansão do Assaí?', '', '   ']) {
      expect(await provider.search(query)).toEqual(RESULTADOS_GENERICOS_DEMO);
    }
  });
});

describe('baixarHtmlDemo', () => {
  it('toda URL devolvida pelas fixtures tem página cadastrada com texto extraível', async () => {
    const urls = [...FIXTURES_DEMO, { resultados: RESULTADOS_GENERICOS_DEMO }].flatMap((f) =>
      f.resultados.map((r) => r.url),
    );
    for (const url of urls) {
      expect(PAGINAS_DEMO[url], url).toBeDefined();
      expect(extrairTexto(await baixarHtmlDemo(url)).length).toBeGreaterThan(100);
    }
  });

  it('URL desconhecida devolve a página genérica, sem lançar', async () => {
    expect(await baixarHtmlDemo('https://qualquer.coisa/x')).toBe(
      PAGINAS_DEMO['https://demo.invalid/generico/sem-fixture'],
    );
  });

  it('todas as fixtures usam domínio .invalid (nunca resolvem na internet)', () => {
    for (const url of Object.keys(PAGINAS_DEMO)) {
      expect(new URL(url).hostname.endsWith('.invalid')).toBe(true);
    }
  });
});

describe('DEMO=true', () => {
  it('criarSearchProvider devolve o de demonstração, sem exigir chave nenhuma', async () => {
    const resultados = await criarSearchProvider({ DEMO: 'true' }).search('Klabin');
    expect(resultados[0]!.url).toContain('demo.invalid/klabin');
  });

  it('criarBaixarHtml devolve o de demonstração', async () => {
    const html = await criarBaixarHtml({ DEMO: 'true' })(
      'https://demo.invalid/klabin/prejuizo-trimestre',
    );
    expect(html).toContain('Klabin');
  });

  it('só "true" liga o modo: sem DEMO (ou DEMO=false) o provedor real continua exigindo a chave', () => {
    expect(() => criarSearchProvider({})).toThrow('SERPER_API_KEY não definida');
    expect(() => criarSearchProvider({ DEMO: 'false' })).toThrow('SERPER_API_KEY não definida');
  });

  it('sem DEMO, criarBaixarHtml não devolve a função de demonstração', () => {
    expect(criarBaixarHtml({})).not.toBe(baixarHtmlDemo);
    expect(criarBaixarHtml({ DEMO: 'false' })).not.toBe(baixarHtmlDemo);
  });
});
