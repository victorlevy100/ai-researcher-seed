import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GetGraph } from '@hero/agent/real-graph';
import { mcpHttpPlugin } from './http-plugin.js';
import { MENSAGEM_DE_FALHA } from './server.js';

// Sobe o plugin num Fastify de verdade, em porta efêmera de loopback (127.0.0.1): nada sai da
// máquina. O cliente é o SDK oficial, então o teste fala o protocolo Streamable HTTP de verdade.
let app: FastifyInstance | undefined;

async function subir(getGraph: GetGraph, prefix = '') {
  app = Fastify();
  app.register(mcpHttpPlugin, { getGraph, prefix });
  const endereco = await app.listen({ port: 0, host: '127.0.0.1' });
  return `${endereco}${prefix}/mcp`;
}

async function conectar(url: string) {
  const cliente = new Client({ name: 'teste', version: '0.0.0' });
  await cliente.connect(new StreamableHTTPClientTransport(new URL(url)));
  return cliente;
}

const grafoFake: GetGraph = async () => ({
  invoke: async () => ({ answer: 'Receita de R$ 48,7 bilhões no 1T26 [1].' }),
  stream: async function* () {},
});

describe('mcpHttpPlugin', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await app?.close();
    app = undefined;
  });

  it('expõe a tool perguntar e devolve a resposta do grafo', async () => {
    const cliente = await conectar(await subir(grafoFake));

    const { tools } = await cliente.listTools();
    const resultado = await cliente.callTool({
      name: 'perguntar',
      arguments: { pergunta: 'Qual a receita da VALE?' },
    });

    expect(tools.map((tool) => tool.name)).toEqual(['perguntar']);
    expect(resultado.content).toEqual([
      { type: 'text', text: 'Receita de R$ 48,7 bilhões no 1T26 [1].' },
    ]);
  });

  it('funciona sob um prefixo, como no apps/api (/api/mcp)', async () => {
    const cliente = await conectar(await subir(grafoFake, '/api'));

    const { tools } = await cliente.listTools();

    expect(tools).toHaveLength(1);
  });

  it('é stateless: não devolve id de sessão e atende clientes independentes', async () => {
    const url = await subir(grafoFake);

    const resposta = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get('mcp-session-id')).toBeNull();

    // Dois clientes em sequência, cada um com seu próprio handshake: nada ficou guardado entre eles.
    const primeiro = await conectar(url);
    const segundo = await conectar(url);
    expect((await primeiro.listTools()).tools).toHaveLength(1);
    expect((await segundo.listTools()).tools).toHaveLength(1);
  });

  it('GET e DELETE respondem 405 com Allow: POST', async () => {
    const url = await subir(grafoFake);

    for (const method of ['GET', 'DELETE']) {
      const resposta = await fetch(url, { method });
      expect(resposta.status, method).toBe(405);
      expect(resposta.headers.get('allow'), method).toBe('POST');
    }
  });

  it('reutiliza o mesmo getGraph entre requisições, sem tocá-lo antes da primeira pergunta', async () => {
    const getGraph = vi.fn<GetGraph>(grafoFake);
    const cliente = await conectar(await subir(getGraph));

    await cliente.listTools();
    expect(getGraph).not.toHaveBeenCalled();

    await cliente.callTool({ name: 'perguntar', arguments: { pergunta: 'a?' } });
    await cliente.callTool({ name: 'perguntar', arguments: { pergunta: 'b?' } });
    expect(getGraph).toHaveBeenCalledTimes(2); // uma por pergunta; a memoização é do getGraph real
  });

  it('quando o grafo falha, devolve isError genérico, sem vazar a exceção', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const cliente = await conectar(
      await subir(async () => {
        throw new Error('connection refused postgres://usuario:senha@10.0.0.5:5432/db');
      }),
    );

    const resultado = await cliente.callTool({ name: 'perguntar', arguments: { pergunta: 'a?' } });

    expect(resultado.isError).toBe(true);
    expect(resultado.content).toEqual([{ type: 'text', text: MENSAGEM_DE_FALHA }]);
  });
});

describe('superfície pública do pacote', () => {
  it('index.ts só reexporta: não importa o bootstrap do stdio nem o servidor HTTP standalone', () => {
    const fonte = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
    const imports = fonte
      .split('\n')
      .filter((linha) => /^\s*(import|export)\b.*from\b/.test(linha));

    expect(imports.length).toBeGreaterThan(0);
    expect(imports.join('\n')).not.toMatch(/stdio|standalone/);
  });
});
