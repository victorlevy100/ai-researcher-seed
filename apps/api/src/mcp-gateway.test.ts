import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GetGraph } from '@hero/agent/real-graph';
import { build } from './app.js';

// Servidor de verdade em porta efêmera de loopback: o plugin MCP escreve direto no socket,
// então `app.inject` não o exercita direito. Nada sai da máquina.
let app: ReturnType<typeof build> | undefined;

async function subir(opcoes: Parameters<typeof build>[0]) {
  app = build({ checkDatabase: async () => true, ...opcoes });
  return app.listen({ port: 0, host: '127.0.0.1' });
}

const cabecalhos = {
  'Content-Type': 'application/json',
  Accept: 'application/json, text/event-stream',
};

function chamarPerguntar(base: string, pergunta: string) {
  return fetch(`${base}/api/mcp`, {
    method: 'POST',
    headers: cabecalhos,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'perguntar', arguments: { pergunta } },
    }),
  });
}

describe('gateway MCP em /api/mcp', () => {
  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('responde a tool perguntar usando o getGraph recebido', async () => {
    const getGraph = vi.fn<GetGraph>(async () => ({
      invoke: async () => ({ answer: 'Receita de R$ 48,7 bilhões [1].' }),
      stream: async function* () {},
    }));
    const base = await subir({ getMcpGraph: getGraph });

    const resposta = await chamarPerguntar(base, 'Qual a receita da VALE?');
    const corpo = (await resposta.json()) as { result: { content: unknown } };

    expect(resposta.status).toBe(200);
    expect(corpo.result.content).toEqual([
      { type: 'text', text: 'Receita de R$ 48,7 bilhões [1].' },
    ]);
    expect(getGraph).toHaveBeenCalledTimes(1);
  });

  it('/api/chat e /api/mcp compartilham a mesma instância do grafo', async () => {
    // Reproduz a memoização do getRealGraph: a fábrica só roda na primeira chamada.
    const construcoes = vi.fn(() => ({
      invoke: async () => ({ answer: 'resposta do mcp' }),
      stream: async function* () {
        yield { answer: { answer: 'resposta do chat' } };
      },
    }));
    let grafo: ReturnType<typeof construcoes> | undefined;
    const getGraph: GetGraph = async () => (grafo ??= construcoes());
    const base = await subir({ getChatGraph: getGraph, getMcpGraph: getGraph });

    await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Qual a receita da VALE?' }),
    }).then((resposta) => resposta.text());
    await chamarPerguntar(base, 'Qual a receita da VALE?').then((resposta) => resposta.json());

    expect(construcoes).toHaveBeenCalledTimes(1);
  });

  it('GET em /api/mcp responde 405', async () => {
    const base = await subir({
      getMcpGraph: async () => ({
        invoke: async () => ({ answer: '' }),
        stream: async function* () {},
      }),
    });

    const resposta = await fetch(`${base}/api/mcp`);

    expect(resposta.status).toBe(405);
  });

  it('não registra /api/mcp quando não há getMcpGraph', async () => {
    const base = await subir({});

    const resposta = await chamarPerguntar(base, 'Qual a receita da VALE?');

    expect(resposta.status).toBe(404);
  });

  it('convive com /api/health no mesmo app', async () => {
    const base = await subir({
      getMcpGraph: async () => ({
        invoke: async () => ({ answer: '' }),
        stream: async function* () {},
      }),
    });

    const resposta = await fetch(`${base}/api/health`);

    expect(resposta.status).toBe(200);
  });
});
