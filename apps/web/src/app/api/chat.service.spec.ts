import { TestBed } from '@angular/core/testing';
import type { GraphEvent } from '@hero/contracts';
import { ChatService } from './chat.service';

// Monta uma resposta SSE cujo corpo chega nos pedaços indicados, como numa rede real.
function respostaSse(pedacos: string[], init: ResponseInit = { status: 200 }): Response {
  const encoder = new TextEncoder();
  const corpo = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const pedaco of pedacos) controller.enqueue(encoder.encode(pedaco));
      controller.close();
    },
  });
  return new Response(corpo, init);
}

function frame(evento: object): string {
  const { type } = evento as { type: string };
  return `event: ${type}\ndata: ${JSON.stringify(evento)}\n\n`;
}

async function coletar(geracao: AsyncGenerator<GraphEvent>): Promise<GraphEvent[]> {
  const eventos: GraphEvent[] = [];
  for await (const evento of geracao) eventos.push(evento);
  return eventos;
}

describe('ChatService', () => {
  let service: ChatService;
  let fetchFake: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchFake = vi.fn();
    vi.stubGlobal('fetch', fetchFake);
    service = TestBed.inject(ChatService);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('faz POST em /api/chat e devolve os eventos na ordem', async () => {
    fetchFake.mockResolvedValue(
      respostaSse([
        frame({ type: 'retrieve', documents: [] }),
        frame({ type: 'grade', sufficient: true, missingAspects: [], iterations: 1 }),
        frame({ type: 'answer', answer: 'Lucro de R$ 1 bi [1].' }),
      ]),
    );

    const eventos = await coletar(service.ask('Qual o lucro?'));

    expect(eventos.map((e) => e.type)).toEqual(['retrieve', 'grade', 'answer']);
    expect(fetchFake).toHaveBeenCalledWith(
      '/api/chat',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ question: 'Qual o lucro?' }),
      }),
    );
  });

  it('remonta um frame partido entre dois pedaços do stream', async () => {
    const completo = frame({ type: 'answer', answer: 'ok' });
    fetchFake.mockResolvedValue(respostaSse([completo.slice(0, 20), completo.slice(20)]));

    const eventos = await coletar(service.ask('x'));

    expect(eventos).toEqual([{ type: 'answer', answer: 'ok' }]);
  });

  it('lança a mensagem do evento error, depois de entregar os eventos anteriores', async () => {
    fetchFake.mockResolvedValue(
      respostaSse([
        frame({ type: 'webSearch' }),
        frame({ type: 'error', message: 'Não foi possível concluir a resposta.' }),
      ]),
    );
    const recebidos: GraphEvent[] = [];

    const consumir = async () => {
      for await (const evento of service.ask('x')) recebidos.push(evento);
    };

    await expect(consumir()).rejects.toThrow('Não foi possível concluir a resposta.');
    expect(recebidos).toEqual([{ type: 'webSearch' }]);
  });

  it('lança quando a API responde com status de erro', async () => {
    fetchFake.mockResolvedValue(new Response('{}', { status: 400 }));

    await expect(coletar(service.ask(''))).rejects.toThrow('HTTP 400');
  });
});
