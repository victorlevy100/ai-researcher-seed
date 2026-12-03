import { describe, expect, it } from 'vitest';
import type { DocumentoRecuperado } from '../db/retrieve-similar.js';
import { gradePrompt } from '../prompts/grade.js';
import { makeGradeNode } from './grade.js';

const documento: DocumentoRecuperado = {
  origem: 'corpus',
  ticker: 'PETR4',
  companyName: 'Petrobras',
  setor: 'Petróleo',
  period: '2T25',
  periodEnd: '2025-06-30',
  sourceUrl: 'https://dados.cvm.gov.br/exemplo',
  fetchedAt: new Date('2025-08-01T00:00:00Z'),
  paragraph: 'No 2T25 a Petrobras teve lucro líquido de R$ 26,7 bilhões.',
  similaridade: 0.9,
};

// LLM fake: devolve o que mandarmos e guarda o prompt recebido.
function fakeLlm(resposta: unknown) {
  const prompts: string[] = [];
  return {
    prompts,
    invoke: async (prompt: string) => {
      prompts.push(prompt);
      return resposta;
    },
  };
}

describe('nó grade', () => {
  it('devolve sufficient true e conta uma iteração', async () => {
    const llm = fakeLlm({ sufficient: true, missingAspects: [] });

    const resultado = await makeGradeNode(llm)({
      question: 'Qual o lucro da Petrobras no 2T25?',
      documents: [documento],
    });

    expect(resultado).toEqual({ sufficient: true, missingAspects: [], iterations: 1 });
  });

  it('repassa o que falta quando o contexto é insuficiente', async () => {
    const llm = fakeLlm({ sufficient: false, missingAspects: ['motivo da queda do lucro'] });

    const resultado = await makeGradeNode(llm)({
      question: 'Por que o lucro caiu?',
      documents: [documento],
    });

    expect(resultado.sufficient).toBe(false);
    expect(resultado.missingAspects).toEqual(['motivo da queda do lucro']);
  });

  it('envia ao LLM o prompt com a pergunta e os documentos', async () => {
    const llm = fakeLlm({ sufficient: true, missingAspects: [] });

    await makeGradeNode(llm)({
      question: 'Qual o lucro da Petrobras no 2T25?',
      documents: [documento],
    });

    expect(llm.prompts[0]).toBe(
      gradePrompt({ question: 'Qual o lucro da Petrobras no 2T25?', documents: [documento] }),
    );
  });

  it('rejeita saída do LLM fora do schema', async () => {
    const llm = fakeLlm({ sufficient: 'sim' });

    await expect(makeGradeNode(llm)({ question: 'pergunta', documents: [] })).rejects.toThrow();
  });
});

describe('gradePrompt', () => {
  it('inclui a pergunta e o parágrafo de cada documento', () => {
    const prompt = gradePrompt({ question: 'Qual o lucro?', documents: [documento] });

    expect(prompt).toContain('Qual o lucro?');
    expect(prompt).toContain('PETR4');
    expect(prompt).toContain(documento.paragraph);
  });

  it('manda classificar perguntas qualitativas como insuficientes', () => {
    const prompt = gradePrompt({ question: 'x', documents: [] });

    for (const tema of [
      'motivo',
      'notícias',
      'fatos relevantes',
      'guidance',
      'previsão de preço',
    ]) {
      expect(prompt).toContain(tema);
    }
    expect(prompt).toContain('SEMPRE insuficientes');
  });

  it('avisa quando nenhum documento foi recuperado', () => {
    expect(gradePrompt({ question: 'x', documents: [] })).toContain(
      'nenhum documento foi recuperado',
    );
  });
});
