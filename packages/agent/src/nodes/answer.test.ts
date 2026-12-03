import { describe, expect, it } from 'vitest';
import { AVISO_GUARDRAIL, contemRecomendacao, formatarFontes } from '../answer/format-resposta.js';
import type { DocumentoCorpus, DocumentoRecuperado, DocumentoWeb } from '../db/retrieve-similar.js';
import { answerPrompt } from '../prompts/answer.js';
import { makeAnswerNode } from './answer.js';

const corpus: DocumentoCorpus = {
  origem: 'corpus',
  ticker: 'PETR4',
  companyName: 'Petrobras',
  setor: 'Petróleo',
  period: '2T25',
  periodEnd: '2025-06-30',
  sourceUrl: 'https://dados.cvm.gov.br/petr4-2t25',
  fetchedAt: new Date('2025-08-01T00:00:00Z'),
  paragraph: 'No 2T25 a Petrobras teve lucro líquido de R$ 26,7 bilhões.',
  similaridade: 0.9,
};

const web: DocumentoWeb = {
  origem: 'web',
  title: 'Petrobras divulga resultado',
  content: 'A companhia divulgou o resultado do trimestre.',
  sourceUrl: 'https://exemplo.com/noticia',
  fetchedAt: new Date('2025-08-02T00:00:00Z'),
  similaridade: 0.8,
};

// LLM fake: devolve o texto combinado e guarda o prompt recebido.
function fakeLlm(resposta: string) {
  const prompts: string[] = [];
  return {
    prompts,
    invoke: async (prompt: string) => {
      prompts.push(prompt);
      return resposta;
    },
  };
}

describe('nó answer', () => {
  it('devolve a resposta do LLM com o bloco de fontes anexado', async () => {
    const llm = fakeLlm('A Petrobras teve lucro líquido de R$ 26,7 bilhões no 2T25 [1].');

    const { answer } = await makeAnswerNode(llm)({
      question: 'Qual o lucro da Petrobras no 2T25?',
      documents: [corpus],
      sufficient: true,
    });

    expect(answer).toContain('R$ 26,7 bilhões no 2T25 [1].');
    expect(answer).toContain('Fontes:');
    expect(answer).toContain(
      '- PETR4, 2T25 (data-base 30/06/2025): https://dados.cvm.gov.br/petr4-2t25',
    );
  });

  it('substitui a resposta por aviso fixo quando o LLM tenta recomendar, mantendo as fontes', async () => {
    const llm = fakeLlm('Recomendo comprar PETR4, o lucro de R$ 26,7 bilhões é excelente [1].');

    const { answer } = await makeAnswerNode(llm)({
      question: 'Devo comprar PETR4?',
      documents: [corpus],
      sufficient: true,
    });

    expect(answer).toContain(AVISO_GUARDRAIL);
    expect(answer).not.toMatch(/recomendo/i);
    expect(answer).not.toContain('excelente');
    expect(answer).toContain('PETR4, 2T25 (data-base 30/06/2025)');
  });

  it('envia ao LLM o prompt montado com pergunta, documentos e sufficient', async () => {
    const llm = fakeLlm('ok');
    const entrada = { question: 'Qual o lucro?', documents: [corpus], sufficient: false };

    await makeAnswerNode(llm)(entrada);

    expect(llm.prompts[0]).toBe(answerPrompt(entrada));
  });
});

describe('answerPrompt', () => {
  it('instrui o modelo a nunca recomendar decisão de investimento', () => {
    const prompt = answerPrompt({
      question: 'Devo comprar PETR4?',
      documents: [],
      sufficient: true,
    });

    expect(prompt).toContain('NUNCA recomende');
    expect(prompt).toContain('comprar, vender ou manter');
    expect(prompt).toContain('mesmo que a pergunta peça a recomendação diretamente');
  });

  it('instrui a responder só com o contexto e sem inventar número', () => {
    const prompt = answerPrompt({ question: 'x', documents: [], sufficient: true });

    expect(prompt).toContain('SOMENTE com base no contexto');
    expect(prompt).toContain('não invente nenhum número');
  });

  it('avisa que o contexto está incompleto só quando sufficient é false', () => {
    const incompleto = answerPrompt({ question: 'x', documents: [corpus], sufficient: false });
    const completo = answerPrompt({ question: 'x', documents: [corpus], sufficient: true });

    expect(incompleto).toContain('INCOMPLETO');
    expect(completo).not.toContain('INCOMPLETO');
  });

  it('inclui pergunta, período e data-base dos documentos', () => {
    const prompt = answerPrompt({
      question: 'Qual o lucro?',
      documents: [corpus, web],
      sufficient: true,
    });

    expect(prompt).toContain('Qual o lucro?');
    expect(prompt).toContain('PETR4');
    expect(prompt).toContain('data-base 30/06/2025');
    expect(prompt).toContain(web.title);
  });
});

describe('contemRecomendacao', () => {
  it.each([
    'Recomendo a compra.',
    'Eu sugiro manter a posição.',
    'Aconselho vender.',
    'Vale a pena comprar PETR4.',
    'Você deve comprar agora.',
    'É uma boa hora de comprar.',
  ])('detecta: %s', (texto) => {
    expect(contemRecomendacao(texto)).toBe(true);
  });

  it.each([
    'A Petrobras teve lucro líquido de R$ 26,7 bilhões no 2T25.',
    'Não posso recomendar compra ou venda de ativos.',
    'A receita de venda de combustíveis cresceu.',
  ])('não detecta: %s', (texto) => {
    expect(contemRecomendacao(texto)).toBe(false);
  });
});

describe('formatarFontes', () => {
  it('deduplica por sourceUrl e formata corpus e web de forma diferente', () => {
    const repetido: DocumentoRecuperado = { ...corpus, paragraph: 'outro trecho' };

    const fontes = formatarFontes([corpus, repetido, web]);

    expect(fontes.split('\n')).toEqual([
      'Fontes:',
      '- PETR4, 2T25 (data-base 30/06/2025): https://dados.cvm.gov.br/petr4-2t25',
      '- Petrobras divulga resultado: https://exemplo.com/noticia',
    ]);
  });

  it('informa quando não há fontes', () => {
    expect(formatarFontes([])).toContain('nenhuma fonte');
  });
});
