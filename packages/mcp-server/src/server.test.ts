import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GetGraph } from '@hero/agent/real-graph';
import { criarServidor, MENSAGEM_DE_FALHA } from './server.js';

// Liga um cliente MCP de verdade ao servidor, na mesma memória: sem processo filho, sem rede.
async function conectar(getGraph: GetGraph) {
  const servidor = criarServidor(getGraph);
  const cliente = new Client({ name: 'teste', version: '0.0.0' });
  const [transporteCliente, transporteServidor] = InMemoryTransport.createLinkedPair();
  await Promise.all([servidor.connect(transporteServidor), cliente.connect(transporteCliente)]);
  return cliente;
}

describe('servidor MCP', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('expõe uma única tool, perguntar, com descrição de domínio e guardrail', async () => {
    const cliente = await conectar(async () => ({
      invoke: async () => ({ answer: '' }),
      stream: async function* () {},
    }));

    const { tools } = await cliente.listTools();

    expect(tools.map((tool) => tool.name)).toEqual(['perguntar']);
    expect(tools[0]!.description).toContain('20 empresas da B3');
    expect(tools[0]!.description).toContain('CVM');
    expect(tools[0]!.description).toContain('nunca recomenda');
  });

  it('roda o grafo com a pergunta e devolve a resposta final', async () => {
    const invoke = vi.fn(async () => ({ answer: 'Receita de R$ 26,7 bilhões no 2T25 [1].' }));
    const cliente = await conectar(async () => ({ invoke, stream: async function* () {} }));

    const resultado = await cliente.callTool({
      name: 'perguntar',
      arguments: { pergunta: 'Qual a receita da PETR4?' },
    });

    expect(invoke).toHaveBeenCalledWith({ question: 'Qual a receita da PETR4?' });
    expect(resultado.isError).toBeFalsy();
    expect(resultado.content).toEqual([
      { type: 'text', text: 'Receita de R$ 26,7 bilhões no 2T25 [1].' },
    ]);
  });

  it('não obtém o grafo ao criar o servidor, só na primeira pergunta', async () => {
    const getGraph = vi.fn<GetGraph>(async () => ({
      invoke: async () => ({ answer: 'ok' }),
      stream: async function* () {},
    }));
    const cliente = await conectar(getGraph);

    await cliente.listTools();
    expect(getGraph).not.toHaveBeenCalled();

    await cliente.callTool({
      name: 'perguntar',
      arguments: { pergunta: 'Qual o lucro da VALE3?' },
    });
    expect(getGraph).toHaveBeenCalledTimes(1);
  });

  it('quando o grafo falha, devolve isError com mensagem genérica, sem vazar a exceção', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const cliente = await conectar(async () => ({
      invoke: async () => {
        throw new Error('connection refused postgres://usuario:senha@10.0.0.5:5432/db');
      },
      stream: async function* () {},
    }));

    const resultado = await cliente.callTool({
      name: 'perguntar',
      arguments: { pergunta: 'Qual o lucro da VALE3?' },
    });

    expect(resultado.isError).toBe(true);
    expect(resultado.content).toEqual([{ type: 'text', text: MENSAGEM_DE_FALHA }]);
  });

  it('quando construir o grafo falha, também devolve isError genérico', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const cliente = await conectar(async () => {
      throw new Error('DATABASE_URL não definida');
    });

    const resultado = await cliente.callTool({
      name: 'perguntar',
      arguments: { pergunta: 'Qual o lucro da VALE3?' },
    });

    expect(resultado.isError).toBe(true);
    expect(JSON.stringify(resultado.content)).not.toContain('DATABASE_URL');
  });
});
