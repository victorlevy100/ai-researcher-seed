import { describe, expect, it } from 'vitest';
import type { DocumentoCorpus } from './db/retrieve-similar.js';
import { buildGraph, MAX_ITERATIONS, type GraphDeps } from './graph.js';
import { makeAnswerNode } from './nodes/answer.js';

// Monta as dependências com fakes. `respostasGrade` é consumida na ordem; a última
// se repete, então [false] significa "sempre insuficiente".
function montarDeps(respostasGrade: boolean[]) {
  let chamadasGrade = 0;
  let chamadasBusca = 0;

  const deps: GraphDeps = {
    embeddings: { embedQuery: async () => [0.1, 0.2] },
    buscar: async () => {
      chamadasBusca += 1;
      return [];
    },
    classificador: {
      invoke: async () => {
        const sufficient = respostasGrade[Math.min(chamadasGrade, respostasGrade.length - 1)]!;
        chamadasGrade += 1;
        return { sufficient, missingAspects: sufficient ? [] : ['notícia recente'] };
      },
    },
    webSearch: {
      searchProvider: { search: async () => [] },
      embeddings: { embedDocuments: async () => [] },
      gravar: async () => {},
    },
  };

  return { deps, contagens: () => ({ grade: chamadasGrade, busca: chamadasBusca }) };
}

// Roda o grafo com stream() e devolve a sequência de nós visitados.
async function nosVisitados(deps: GraphDeps): Promise<string[]> {
  const app = buildGraph(deps);
  const visitados: string[] = [];
  for await (const atualizacao of await app.stream({ question: 'Qual o lucro da PETR4?' })) {
    visitados.push(...Object.keys(atualizacao));
  }
  return visitados;
}

describe('buildGraph', () => {
  it('termina direto quando o contexto é suficiente na primeira rodada', async () => {
    const { deps } = montarDeps([true]);

    expect(await nosVisitados(deps)).toEqual(['retrieve', 'grade']);
  });

  it('faz o loop completo quando é insuficiente e depois suficiente', async () => {
    const { deps } = montarDeps([false, true]);

    expect(await nosVisitados(deps)).toEqual([
      'retrieve',
      'grade',
      'webSearch',
      'retrieve',
      'grade',
    ]);
  });

  it('corta em MAX_ITERATIONS rodadas de grade mesmo que o LLM sempre diga insuficiente', async () => {
    const { deps, contagens } = montarDeps([false]);

    const visitados = await nosVisitados(deps);

    expect(MAX_ITERATIONS).toBe(2);
    expect(visitados).toEqual(['retrieve', 'grade', 'webSearch', 'retrieve', 'grade']);
    expect(visitados.filter((no) => no === 'grade')).toHaveLength(MAX_ITERATIONS);
    expect(contagens()).toEqual({ grade: MAX_ITERATIONS, busca: MAX_ITERATIONS });
  });

  // O `answer` ainda não é um nó do grafo: o teste o aplica ao estado final, na mesma ordem
  // em que a rota de chat o fará (grafo → answer).
  it('com a busca web sempre falhando, o grafo termina e o answer responde com o que o corpus deu', async () => {
    const petr4: DocumentoCorpus = {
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
    const { deps } = montarDeps([false]); // o corpus nunca basta, então o grafo tenta a web
    let tentativasDeBusca = 0;
    const depsComBuscaQuebrada: GraphDeps = {
      ...deps,
      buscar: async () => [petr4],
      webSearch: {
        ...deps.webSearch,
        searchProvider: {
          search: async () => {
            tentativasDeBusca += 1;
            throw new Error('Serper fora do ar');
          },
        },
      },
    };
    const prompts: string[] = [];
    const llm = {
      invoke: async (prompt: string) => {
        prompts.push(prompt);
        return 'A Petrobras teve lucro líquido de R$ 26,7 bilhões no 2T25 [1].';
      },
    };

    const estado = await buildGraph(depsComBuscaQuebrada).invoke({
      question: 'Qual o lucro da PETR4?',
    });
    const { answer } = await makeAnswerNode(llm)(estado);

    expect(tentativasDeBusca).toBeGreaterThan(0); // a busca foi tentada e falhou, não foi pulada
    expect(estado.iterations).toBe(MAX_ITERATIONS); // o guard de iteração cortou o loop
    expect(estado.sufficient).toBe(false);
    expect(estado.webChunks).toBe(0);
    expect(prompts[0]).toContain('INCOMPLETO'); // o answer foi avisado de que o contexto é parcial
    expect(answer).toContain('R$ 26,7 bilhões no 2T25 [1].');
    expect(answer).toContain(
      '- PETR4, 2T25 (data-base 30/06/2025): https://dados.cvm.gov.br/petr4-2t25',
    );
  });
});
