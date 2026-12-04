import { TestBed } from '@angular/core/testing';
import type { GraphEvent } from '@hero/contracts';
import { ChatService } from '../api/chat.service';
import { ChatStore, INTERVALO_PALAVRA_MS, MENSAGEM_ERRO } from './chat-store';
import { GraphStore } from './graph-store';

async function* eventos(lista: GraphEvent[], erroDepois?: Error): AsyncGenerator<GraphEvent> {
  for (const evento of lista) yield evento;
  if (erroDepois) throw erroDepois;
}

describe('ChatStore', () => {
  let ask: ReturnType<typeof vi.fn>;

  function criarStore(): ChatStore {
    TestBed.configureTestingModule({ providers: [{ provide: ChatService, useValue: { ask } }] });
    return TestBed.inject(ChatStore);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    ask = vi.fn();
  });

  afterEach(() => vi.useRealTimers());

  it('adiciona a mensagem do usuário e um placeholder do assistente', async () => {
    ask.mockReturnValue(eventos([{ type: 'webSearch' }]));
    const store = criarStore();

    await store.send('Qual o lucro?');

    expect(store.messages().map((m) => [m.role, m.text])).toEqual([
      ['user', 'Qual o lucro?'],
      ['assistant', MENSAGEM_ERRO], // sem `answer`, o placeholder vira erro
    ]);
  });

  it('revela a resposta uma palavra a cada 70ms', async () => {
    ask.mockReturnValue(eventos([{ type: 'answer', answer: 'Lucro de R$ 1 bi' }]));
    const store = criarStore();

    await store.send('Qual o lucro?');
    const assistente = () => store.messages()[1]!;

    expect(assistente()).toMatchObject({ text: '', status: 'streaming' });

    vi.advanceTimersByTime(INTERVALO_PALAVRA_MS);
    expect(assistente().text).toBe('Lucro ');

    vi.advanceTimersByTime(INTERVALO_PALAVRA_MS * 2);
    expect(assistente().text).toBe('Lucro de R$ ');
    expect(assistente().status).toBe('streaming');

    vi.advanceTimersByTime(INTERVALO_PALAVRA_MS * 2);
    expect(assistente()).toMatchObject({ text: 'Lucro de R$ 1 bi', status: 'done' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('mostra a mensagem de erro fixa, sem streaming, quando a chamada falha', async () => {
    ask.mockReturnValue(eventos([], new Error('Vertex fora do ar')));
    const store = criarStore();

    await store.send('x');

    expect(store.messages()[1]).toMatchObject({ text: MENSAGEM_ERRO, status: 'error' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('alimenta o GraphStore: reinicia a cada pergunta e aplica cada evento do stream', async () => {
    ask.mockReturnValue(
      eventos([
        { type: 'retrieve', documents: [] },
        { type: 'grade', sufficient: true, missingAspects: [], iterations: 1 },
        { type: 'answer', answer: 'ok' },
      ]),
    );
    const store = criarStore();
    const graph = TestBed.inject(GraphStore);

    await store.send('x');

    expect(graph.steps().map((etapa) => `${etapa.name}:${etapa.status}`)).toEqual([
      'retrieve:done',
      'grade:done',
      'answer:done',
    ]);
  });

  it('limpa o timer pendente ao destruir o store', async () => {
    ask.mockReturnValue(eventos([{ type: 'answer', answer: 'uma resposta longa o bastante' }]));
    const store = criarStore();
    await store.send('x');
    expect(vi.getTimerCount()).toBe(1);

    TestBed.resetTestingModule();

    expect(vi.getTimerCount()).toBe(0);
    expect(store.messages()[1]!.status).toBe('streaming');
  });
});
