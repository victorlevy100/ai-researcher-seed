import { TestBed } from '@angular/core/testing';
import type { GraphEvent } from '@hero/contracts';
import { GraphStore, MAX_ITERATIONS, type Step } from './graph-store';

const retrieve: GraphEvent = { type: 'retrieve', documents: [] };
const webSearch: GraphEvent = { type: 'webSearch' };
const answer: GraphEvent = { type: 'answer', answer: 'ok' };
const suficiente: GraphEvent = {
  type: 'grade',
  sufficient: true,
  missingAspects: [],
  iterations: 1,
};
// `iterations: 1` em todos: é o que o nó realmente devolve (o reducer do grafo é que soma).
const insuficiente: GraphEvent = {
  type: 'grade',
  sufficient: false,
  missingAspects: ['motivo da queda'],
  iterations: 1,
};

function resumo(steps: readonly Step[]): string[] {
  return steps.map((step) => `${step.name}:${step.status}`);
}

describe('GraphStore', () => {
  let store: GraphStore;

  beforeEach(() => {
    store = TestBed.inject(GraphStore);
    store.start();
  });

  it('começa em retrieve, em execução', () => {
    expect(resumo(store.steps())).toEqual(['retrieve:running']);
  });

  it('depois de retrieve vem sempre grade', () => {
    store.apply(retrieve);

    expect(resumo(store.steps())).toEqual(['retrieve:done', 'grade:running']);
  });

  it('grade suficiente vai para answer', () => {
    store.apply(retrieve);
    store.apply(suficiente);

    expect(resumo(store.steps())).toEqual(['retrieve:done', 'grade:done', 'answer:running']);
  });

  it('grade insuficiente vai para webSearch, e depois de webSearch volta para retrieve', () => {
    store.apply(retrieve);
    store.apply(insuficiente);
    expect(store.steps().at(-1)).toMatchObject({ name: 'webSearch', status: 'running' });

    store.apply(webSearch);
    expect(resumo(store.steps())).toEqual([
      'retrieve:done',
      'grade:done',
      'webSearch:done',
      'retrieve:running',
    ]);
  });

  it('ao atingir o máximo de iterações, vai direto para answer mesmo sem contexto suficiente', () => {
    // Uma volta completa por iteração, menos a última: aí o grade já não manda para webSearch.
    for (let i = 1; i < MAX_ITERATIONS; i++) {
      store.apply(retrieve);
      store.apply(insuficiente);
      store.apply(webSearch);
    }

    store.apply(retrieve);
    store.apply(insuficiente);

    expect(store.steps().at(-1)).toMatchObject({ name: 'answer', status: 'running' });
    expect(store.steps().filter((step) => step.name === 'retrieve')).toHaveLength(MAX_ITERATIONS);
  });

  it('mantém o loop visível: a segunda passada aparece como novas etapas, sem apagar a primeira', () => {
    store.apply(retrieve);
    store.apply(insuficiente);
    store.apply(webSearch);
    store.apply(retrieve);

    expect(store.steps().map((step) => step.name)).toEqual([
      'retrieve',
      'grade',
      'webSearch',
      'retrieve',
      'grade',
    ]);
  });

  it('answer conclui a última etapa e não prevê nenhuma outra', () => {
    store.apply(retrieve);
    store.apply(suficiente);
    store.apply(answer);

    expect(resumo(store.steps())).toEqual(['retrieve:done', 'grade:done', 'answer:done']);
  });

  it('registra a duração de cada etapa quando o evento dela chega', () => {
    vi.useFakeTimers();
    try {
      store.start();
      vi.advanceTimersByTime(1200);
      store.apply(retrieve);
      vi.advanceTimersByTime(300);
      store.apply(suficiente);

      const [r, g, a] = store.steps();
      expect(r?.durationMs).toBe(1200);
      expect(g?.durationMs).toBe(300);
      expect(a?.durationMs).toBeUndefined(); // ainda rodando
    } finally {
      vi.useRealTimers();
    }
  });

  it('start() descarta as etapas e zera a contagem de iterações da pergunta anterior', () => {
    store.apply(retrieve);
    store.apply(insuficiente);
    store.apply(webSearch);
    store.apply(retrieve);
    store.apply(insuficiente);

    store.start();
    store.apply(retrieve);
    store.apply(insuficiente);

    expect(resumo(store.steps())).toEqual(['retrieve:done', 'grade:done', 'webSearch:running']);
  });
});
