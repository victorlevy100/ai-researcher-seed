import { AIMessage } from '@langchain/core/messages';
import type { LLMResult } from '@langchain/core/outputs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MetricsCallback } from './metrics-callback.js';
import { llmCostUsdTotal, llmTokensTotal, metricsRegistry } from './registry.js';

const TABELA = { 'modelo-teste': { input: 2, output: 10 } };

function resultado(uso?: { input: number; output: number; total: number }): LLMResult {
  const message = new AIMessage({
    content: 'ok',
    ...(uso && {
      usage_metadata: {
        input_tokens: uso.input,
        output_tokens: uso.output,
        total_tokens: uso.total,
      },
    }),
  });
  return { generations: [[{ text: 'ok', message }]] };
}

function iniciar(cb: MetricsCallback, runId: string, metadata: Record<string, unknown>) {
  cb.handleChatModelStart({} as never, [], runId, undefined, undefined, undefined, metadata);
}

async function valor(nome: string, labels: Record<string, string>): Promise<number | undefined> {
  const metrica = await metricsRegistry.getSingleMetric(nome)?.get();
  return metrica?.values.find((v) =>
    Object.entries(labels).every(([k, val]) => v.labels[k] === val),
  )?.value;
}

describe('MetricsCallback', () => {
  beforeEach(() => {
    llmTokensTotal.reset();
    llmCostUsdTotal.reset();
  });
  afterEach(() => vi.restoreAllMocks());

  it('conta tokens do usage_metadata e calcula o custo pela tabela', async () => {
    const cb = new MetricsCallback(TABELA);
    iniciar(cb, 'r1', { langgraph_node: 'grade', ls_model_name: 'modelo-teste' });
    cb.handleLLMEnd(resultado({ input: 1000, output: 200, total: 1200 }), 'r1');

    const base = { node: 'grade', model: 'modelo-teste' };
    expect(await valor('llm_tokens_total', { ...base, kind: 'input' })).toBe(1000);
    expect(await valor('llm_tokens_total', { ...base, kind: 'output' })).toBe(200);
    // (1000 * 2 + 200 * 10) / 1e6
    expect(await valor('llm_cost_usd_total', base)).toBeCloseTo(0.004, 10);
  });

  it('conta como raciocínio (e cobra como saída) o que está em total mas não em input/output', async () => {
    const cb = new MetricsCallback(TABELA);
    iniciar(cb, 'r1', { langgraph_node: 'answer', ls_model_name: 'modelo-teste' });
    cb.handleLLMEnd(resultado({ input: 100, output: 50, total: 400 }), 'r1');

    const base = { node: 'answer', model: 'modelo-teste' };
    expect(await valor('llm_tokens_total', { ...base, kind: 'reasoning' })).toBe(250);
    // (100 * 2 + (50 + 250) * 10) / 1e6
    expect(await valor('llm_cost_usd_total', base)).toBeCloseTo(0.0032, 10);
  });

  it('alimenta o orçamento diário com os mesmos tokens contados nas métricas', async () => {
    const registrados: number[] = [];
    const cb = new MetricsCallback(TABELA, { registrar: (n) => registrados.push(n) });
    iniciar(cb, 'r1', { langgraph_node: 'answer', ls_model_name: 'modelo-teste' });
    cb.handleLLMEnd(resultado({ input: 100, output: 50, total: 400 }), 'r1');

    // input 100 + output 50 + reasoning 250 = o total do provedor
    expect(registrados).toEqual([400]);
  });

  it('correlaciona por runId: chamadas intercaladas não se misturam', async () => {
    const cb = new MetricsCallback(TABELA);
    iniciar(cb, 'a', { langgraph_node: 'grade', ls_model_name: 'modelo-teste' });
    iniciar(cb, 'b', { langgraph_node: 'answer', ls_model_name: 'modelo-teste' });
    cb.handleLLMEnd(resultado({ input: 7, output: 1, total: 8 }), 'b');
    cb.handleLLMEnd(resultado({ input: 3, output: 1, total: 4 }), 'a');

    expect(await valor('llm_tokens_total', { node: 'answer', kind: 'input' })).toBe(7);
    expect(await valor('llm_tokens_total', { node: 'grade', kind: 'input' })).toBe(3);
  });

  it('modelo fora da tabela: avisa, conta custo zero e não lança', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cb = new MetricsCallback(TABELA);
    iniciar(cb, 'r1', { langgraph_node: 'grade', ls_model_name: 'modelo-novo' });

    expect(() =>
      cb.handleLLMEnd(resultado({ input: 10, output: 5, total: 15 }), 'r1'),
    ).not.toThrow();
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('modelo-novo'));
    expect(await valor('llm_cost_usd_total', { model: 'modelo-novo' })).toBe(0);
    expect(await valor('llm_tokens_total', { model: 'modelo-novo', kind: 'input' })).toBe(10);
  });

  it('sem usage_metadata não estima nada', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cb = new MetricsCallback(TABELA);
    iniciar(cb, 'r1', { langgraph_node: 'grade', ls_model_name: 'modelo-teste' });
    cb.handleLLMEnd(resultado(), 'r1');

    expect(await valor('llm_tokens_total', { node: 'grade' })).toBeUndefined();
  });

  it('sem metadata usa "desconhecido" e fim sem início é ignorado', async () => {
    const cb = new MetricsCallback(TABELA);
    iniciar(cb, 'r1', {});
    cb.handleLLMEnd(resultado({ input: 1, output: 1, total: 2 }), 'r1');
    cb.handleLLMEnd(resultado({ input: 9, output: 9, total: 18 }), 'sem-inicio');

    expect(await valor('llm_tokens_total', { node: 'desconhecido', kind: 'input' })).toBe(1);
  });
});
