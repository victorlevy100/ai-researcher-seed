import { describe, expect, it } from 'vitest';
import { build } from '../app.js';
import { traduzirChunk, type GraphChunk } from './chat-event.js';
import type { GetGraph } from '@hero/agent/real-graph';

// Grafo fake: emite os chunks combinados e, se `falhaDepois` for dado, lança erro após eles.
// `invoke` não é usado pela rota de chat; existe só para satisfazer o tipo do grafo.
function grafoFake(chunks: GraphChunk[], falhaDepois?: Error): GetGraph {
  return async () => ({
    invoke: async () => ({ answer: '' }),
    async *stream() {
      yield* chunks;
      if (falhaDepois) throw falhaDepois;
    },
  });
}

// "event: x\ndata: {...}\n\n" -> objetos
function lerEventos(payload: string) {
  return payload
    .split('\n\n')
    .filter(Boolean)
    .map((bloco) => {
      const [linhaEvento, linhaDados] = bloco.split('\n');
      return {
        event: linhaEvento!.replace('event: ', ''),
        data: JSON.parse(linhaDados!.replace('data: ', '')),
      };
    });
}

const chunksCompletos: GraphChunk[] = [
  {
    retrieve: {
      documents: [
        {
          origem: 'corpus',
          ticker: 'PETR4',
          period: '2T25',
          sourceUrl: 'https://cvm/petr4',
          paragraph: 'longo',
          similaridade: 0.9,
        },
      ],
    },
  },
  { grade: { sufficient: false, missingAspects: ['motivo da queda'], iterations: 1 } },
  { webSearch: { webChunks: 3 } },
  { answer: { answer: 'Resposta final.' } },
];

describe('POST /api/chat', () => {
  it('transmite um evento por nó concluído, com os headers de SSE', async () => {
    const app = build({ getChatGraph: grafoFake(chunksCompletos) });

    const response = await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { question: 'Por que o lucro caiu?' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('text/event-stream');
    expect(response.headers['cache-control']).toBe('no-cache, no-transform');
    expect(response.headers['connection']).toBe('keep-alive');
    expect(lerEventos(response.payload)).toEqual([
      {
        event: 'retrieve',
        data: {
          type: 'retrieve',
          documents: [{ origem: 'corpus', titulo: 'PETR4 2T25', sourceUrl: 'https://cvm/petr4' }],
        },
      },
      {
        event: 'grade',
        data: {
          type: 'grade',
          sufficient: false,
          missingAspects: ['motivo da queda'],
          iterations: 1,
        },
      },
      { event: 'webSearch', data: { type: 'webSearch' } },
      { event: 'answer', data: { type: 'answer', answer: 'Resposta final.' } },
    ]);
  });

  it('entrega a pergunta validada ao grafo', async () => {
    const recebidas: string[] = [];
    const getGraph: GetGraph = async () => ({
      invoke: async () => ({ answer: '' }),
      async *stream(input) {
        recebidas.push(input.question);
        yield* [];
      },
    });
    const app = build({ getChatGraph: getGraph });

    await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { question: '  Qual o lucro?  ' },
    });

    expect(recebidas).toEqual(['Qual o lucro?']);
  });

  it('escreve um evento de erro e encerra a conexão quando o grafo falha no meio do stream', async () => {
    const app = build({
      getChatGraph: grafoFake([chunksCompletos[0]!], new Error('Vertex fora do ar')),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { question: 'pergunta' },
    });

    expect(response.statusCode).toBe(200);
    const eventos = lerEventos(response.payload);
    expect(eventos.map((e) => e.event)).toEqual(['retrieve', 'error']);
    // A mensagem do erro interno não vaza para o cliente.
    expect(response.payload).not.toContain('Vertex');
  });

  it('quando obter o grafo falha, escreve um evento de erro genérico', async () => {
    const getGraph: GetGraph = async () => {
      throw new Error('DATABASE_URL não definida');
    };
    const app = build({ getChatGraph: getGraph });

    const response = await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { question: 'pergunta' },
    });

    expect(lerEventos(response.payload).map((e) => e.event)).toEqual(['error']);
    expect(response.payload).not.toContain('DATABASE_URL');
  });

  it('responde 400 em problem+json quando o corpo é inválido, sem chamar o grafo', async () => {
    let chamou = false;
    const getGraph: GetGraph = async () => {
      chamou = true;
      throw new Error('não deveria ser chamado');
    };
    const app = build({ getChatGraph: getGraph });

    const response = await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { question: '' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.json()).toMatchObject({ status: 400, title: 'Requisição inválida' });
    expect(chamou).toBe(false);
  });
});

describe('traduzirChunk', () => {
  it('ignora nó desconhecido', () => {
    expect(traduzirChunk({ novoNo: { x: 1 } })).toEqual([]);
  });

  it('resume documentos web pelo título', () => {
    const [evento] = traduzirChunk({
      retrieve: {
        documents: [
          { origem: 'web', title: 'Notícia', sourceUrl: 'https://x/n', content: 'texto' },
        ],
      },
    });

    expect(evento).toEqual({
      type: 'retrieve',
      documents: [{ origem: 'web', titulo: 'Notícia', sourceUrl: 'https://x/n' }],
    });
  });

  describe('orçamento diário de tokens', () => {
    const orcamento = (excedido: boolean) => ({
      excedido: () => excedido,
      segundosAteReinicio: () => 3600,
    });

    it('esgotado: responde 429 em problem+json ANTES de abrir o SSE e sem tocar o grafo', async () => {
      let grafoFoiObtido = false;
      const getChatGraph: GetGraph = async () => {
        grafoFoiObtido = true;
        return grafoFake(chunksCompletos)();
      };
      const app = build({ getChatGraph, orcamento: orcamento(true) });

      const response = await app.inject({
        method: 'POST',
        url: '/api/chat',
        payload: { question: 'Qual o lucro da PETR4?' },
      });

      expect(response.statusCode).toBe(429);
      expect(response.headers['content-type']).toContain('application/problem+json');
      expect(response.headers['retry-after']).toBe('3600');
      expect(response.body).not.toContain('event:');
      expect(grafoFoiObtido).toBe(false);
    });

    it('com orçamento disponível, responde normalmente', async () => {
      const app = build({ getChatGraph: grafoFake(chunksCompletos), orcamento: orcamento(false) });

      const response = await app.inject({
        method: 'POST',
        url: '/api/chat',
        payload: { question: 'Qual o lucro da PETR4?' },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('text/event-stream');
    });
  });
});
