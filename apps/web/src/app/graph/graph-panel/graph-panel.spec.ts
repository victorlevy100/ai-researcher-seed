import { TestBed } from '@angular/core/testing';
import type { GraphEvent } from '@hero/contracts';
import { GraphStore } from '../../state/graph-store';
import { formatarDuracao, GraphPanel } from './graph-panel';

const retrieve: GraphEvent = { type: 'retrieve', documents: [] };
const insuficiente: GraphEvent = {
  type: 'grade',
  sufficient: false,
  missingAspects: ['motivo'],
  iterations: 1,
};

describe('GraphPanel', () => {
  let store: GraphStore;
  let el: HTMLElement;

  function render(): void {
    const fixture = TestBed.createComponent(GraphPanel);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  }

  function detectar(): void {
    TestBed.tick();
  }

  beforeEach(() => {
    store = TestBed.inject(GraphStore);
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  it('sem etapas, orienta a fazer uma pergunta', () => {
    render();

    expect(el.querySelectorAll('.step')).toHaveLength(0);
    expect(el.textContent).toContain('Faça uma pergunta');
  });

  it('mostra a etapa em execução com número, badge e descrição, e sem duração', () => {
    store.start();
    render();

    const etapa = el.querySelector('.step.running')!;
    expect(etapa.querySelector('.dot')?.textContent?.trim()).toBe('1');
    expect(etapa.querySelector('.step__name')?.textContent).toBe('Retrieve');
    expect(etapa.querySelector('.badge')?.textContent).toBe('executando');
    expect(etapa.querySelector('.step__meta')?.textContent).toContain('Buscando no pgvector');
    expect(etapa.querySelector('.step__duration')).toBeNull();
  });

  it('etapa concluída ganha check e a duração formatada', () => {
    store.start();
    vi.advanceTimersByTime(1234);
    store.apply(retrieve);
    render();

    const [concluida, emExecucao] = Array.from(el.querySelectorAll('.step'));
    expect(concluida?.classList).toContain('done');
    expect(concluida?.querySelector('.dot')?.textContent?.trim()).toBe('✓');
    expect(concluida?.querySelector('.step__duration')?.textContent).toBe('1,2 s');
    expect(emExecucao?.classList).toContain('running');
  });

  it('só mostra o banner de contexto insuficiente quando há webSearch', () => {
    store.start();
    store.apply(retrieve);
    render();
    expect(el.querySelector('.banner')).toBeNull();

    store.apply(insuficiente);
    detectar();

    expect(el.querySelector('.banner')?.textContent).toContain('Contexto local insuficiente');
  });
});

describe('formatarDuracao', () => {
  it.each([
    [0, '0 ms'],
    [850, '850 ms'],
    [1000, '1,0 s'],
    [1234, '1,2 s'],
    [12500, '12,5 s'],
  ])('%i ms → %s', (ms, esperado) => {
    expect(formatarDuracao(ms)).toBe(esperado);
  });
});
