import type { SearchResult } from './search-provider.js';

// Fixtures da demonstração do fallback de busca web (DEMO=true): respostas prontas para
// as perguntas do grupo B do evals/dataset.json, para a gravação não depender do Serper.
//
// Todo o conteúdo é FICTÍCIO e vive em domínio `.invalid` (reservado pela RFC 2606, nunca
// resolve na internet). Não há número nem notícia real aqui de propósito: o texto só descreve
// o tipo de informação que a busca real traria, e o aviso no topo de cada página deixa isso
// explícito, para ninguém confundir a demonstração com fonte.
//
// A mesma regra de casamento vale para qualquer pergunta: se a query contiver (sem
// diferenciar maiúsculas nem acentos) um dos `termos`, a fixture é usada.

export type FixtureDemo = {
  empresa: string;
  // Ticker e nome da empresa, em minúsculas e sem acento (ver `normalizar`).
  termos: string[];
  resultados: SearchResult[];
};

const AVISO = 'Conteúdo fictício de demonstração, não é uma fonte real.';

// HTML por URL. Fica no mesmo arquivo dos resultados para os dois lados nunca divergirem.
export const PAGINAS_DEMO: Record<string, string> = {
  'https://demo.invalid/vale/receita-queda': `<html><head><title>Vale</title></head><body>
    <p>${AVISO}</p>
    <h1>Vale: o que explica a variação da receita entre trimestres</h1>
    <p>Segundo a cobertura de demonstração, a variação trimestral da receita da Vale costuma ser explicada por três fatores: o preço de referência do minério de ferro, o volume embarcado e o câmbio. Quando o preço de referência recua e os embarques ficam estáveis, a receita líquida cai mesmo sem queda de produção.</p>
    <p>A empresa também aponta, em seus comentários de desempenho, o efeito de paradas programadas e da composição de vendas entre produtos de maior e menor teor.</p>
  </body></html>`,
  'https://demo.invalid/vale/guidance-minerio': `<html><head><title>Vale</title></head><body>
    <p>${AVISO}</p>
    <h1>Vale: guidance de produção de minério de ferro</h1>
    <p>O guidance de produção de minério de ferro é divulgado pela Vale em seus relatórios de produção e em apresentações a investidores, como uma faixa de milhões de toneladas para o ano seguinte. Nesta página de demonstração não há números: o guidance vigente deve ser consultado na divulgação oficial da empresa.</p>
  </body></html>`,
  'https://demo.invalid/petrobras/fatos-relevantes': `<html><head><title>Petrobras</title></head><body>
    <p>${AVISO}</p>
    <h1>Petrobras: fatos relevantes e comunicados ao mercado</h1>
    <p>Fatos relevantes da Petrobras são publicados pela companhia no site de relações com investidores e na CVM. Costumam tratar de mudanças na política de dividendos, decisões de investimento, alterações na diretoria e operações de venda ou compra de ativos.</p>
    <p>Esta página de demonstração não relata nenhum fato específico. Para saber o que foi comunicado recentemente, consulte a lista oficial de comunicados.</p>
  </body></html>`,
  'https://demo.invalid/klabin/prejuizo-trimestre': `<html><head><title>Klabin</title></head><body>
    <p>${AVISO}</p>
    <h1>Klabin: o que costuma explicar um resultado líquido negativo</h1>
    <p>No setor de papel e celulose, um prejuízo trimestral costuma vir de variação cambial sobre a dívida em dólar, de paradas para manutenção de fábricas e de maiores despesas financeiras. Nesta página de demonstração não há valores, só a descrição dessas causas típicas.</p>
    <p>A explicação oficial para um trimestre específico está no release de resultados da companhia.</p>
  </body></html>`,
  'https://demo.invalid/generico/sem-fixture': `<html><head><title>Demonstração</title></head><body>
    <p>${AVISO}</p>
    <h1>Resultado genérico da busca web de demonstração</h1>
    <p>A busca web de demonstração não tem uma fixture cadastrada para esta pergunta. Em produção, o provedor de busca traria artigos e comunicados sobre o assunto, e esta resposta seria baseada neles.</p>
  </body></html>`,
};

export const FIXTURES_DEMO: FixtureDemo[] = [
  {
    empresa: 'Vale',
    termos: ['vale', 'vale3'],
    resultados: [
      {
        title: 'Vale: o que explica a variação da receita entre trimestres (demonstração)',
        snippet: 'Preço do minério de ferro, volume embarcado e câmbio explicam a receita.',
        url: 'https://demo.invalid/vale/receita-queda',
      },
      {
        title: 'Vale: guidance de produção de minério de ferro (demonstração)',
        snippet: 'O guidance é divulgado como faixa anual nos relatórios de produção.',
        url: 'https://demo.invalid/vale/guidance-minerio',
      },
    ],
  },
  {
    empresa: 'Petrobras',
    termos: ['petrobras', 'petr3', 'petr4'],
    resultados: [
      {
        title: 'Petrobras: fatos relevantes e comunicados ao mercado (demonstração)',
        snippet: 'Fatos relevantes são publicados no site de RI e na CVM.',
        url: 'https://demo.invalid/petrobras/fatos-relevantes',
      },
    ],
  },
  {
    empresa: 'Klabin',
    termos: ['klabin', 'klbn3', 'klbn4', 'klbn11'],
    resultados: [
      {
        title: 'Klabin: o que costuma explicar um resultado líquido negativo (demonstração)',
        snippet: 'Câmbio sobre a dívida, paradas de fábrica e despesas financeiras.',
        url: 'https://demo.invalid/klabin/prejuizo-trimestre',
      },
    ],
  },
];

// Usada quando nenhuma fixture casa. Nunca lança erro: a demonstração não pode quebrar ao vivo.
export const RESULTADOS_GENERICOS_DEMO: SearchResult[] = [
  {
    title: 'Resultado genérico da busca web de demonstração',
    snippet: 'Não há fixture cadastrada para esta pergunta.',
    url: 'https://demo.invalid/generico/sem-fixture',
  },
];

// Minúsculas e sem acento, para "Petrobrás", "PETROBRAS" e "petrobras" casarem igual.
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function resultadosParaQuery(query: string): SearchResult[] {
  const consulta = normalizar(query);
  const fixture = FIXTURES_DEMO.find(({ termos }) =>
    termos.some((termo) => consulta.includes(termo)),
  );
  return fixture ? fixture.resultados : RESULTADOS_GENERICOS_DEMO;
}

// URL sem página cadastrada devolve a página genérica, em vez de erro.
export function htmlParaUrl(url: string): string {
  return PAGINAS_DEMO[url] ?? PAGINAS_DEMO['https://demo.invalid/generico/sem-fixture']!;
}
