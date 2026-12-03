import { describe, expect, it, vi } from 'vitest';
import { CircuitoAbertoError, comResiliencia } from './resiliencia.js';
import type { SearchProvider, SearchResult } from './search-provider.js';

const RESULTADO: SearchResult[] = [{ title: 't', snippet: 's', url: 'https://exemplo.com' }];

// Provedor que falha `falhas` vezes e depois responde. `Infinity` = nunca se recupera.
function provedorQueFalha(falhas: number) {
  let chamadas = 0;
  const search = vi.fn(async () => {
    chamadas++;
    if (chamadas <= falhas) throw new Error(`falha ${chamadas}`);
    return RESULTADO;
  });
  const provider: SearchProvider = { search };
  return { provider, search };
}

// Relógio e espera falsos: nada espera de verdade; o teste avança o tempo na mão.
function relogioFalso() {
  let agora = 1_000;
  const esperas: number[] = [];
  return {
    esperas,
    agora: () => agora,
    avancar: (ms: number) => {
      agora += ms;
    },
    esperar: async (ms: number) => {
      esperas.push(ms);
      agora += ms;
    },
  };
}

describe('comResiliencia — retry', () => {
  it('devolve o resultado sem esperar quando a primeira tentativa funciona', async () => {
    const relogio = relogioFalso();
    const { provider, search } = provedorQueFalha(0);

    const resultado = await comResiliencia(provider, relogio).search('q');

    expect(resultado).toEqual(RESULTADO);
    expect(search).toHaveBeenCalledTimes(1);
    expect(relogio.esperas).toEqual([]);
  });

  it('tenta de novo com backoff exponencial até dar certo', async () => {
    const relogio = relogioFalso();
    const { provider, search } = provedorQueFalha(2);

    const resultado = await comResiliencia(provider, { ...relogio, esperaBaseMs: 500 }).search('q');

    expect(resultado).toEqual(RESULTADO);
    expect(search).toHaveBeenCalledTimes(3);
    expect(relogio.esperas).toEqual([500, 1000]);
  });

  it('propaga o último erro quando esgota as tentativas', async () => {
    const relogio = relogioFalso();
    const { provider, search } = provedorQueFalha(Infinity);

    await expect(
      comResiliencia(provider, { ...relogio, tentativas: 3 }).search('q'),
    ).rejects.toThrow('falha 3');

    expect(search).toHaveBeenCalledTimes(3);
    expect(relogio.esperas).toEqual([500, 1000]); // sem espera depois da última tentativa
  });
});

describe('comResiliencia — circuit breaker', () => {
  const opcoes = { tentativas: 1, falhasParaAbrir: 2, resfriamentoMs: 30_000 };

  it('abre após falhas seguidas e passa a falhar sem chamar o provedor', async () => {
    const relogio = relogioFalso();
    const { provider, search } = provedorQueFalha(Infinity);
    const resiliente = comResiliencia(provider, { ...opcoes, ...relogio });

    await expect(resiliente.search('q')).rejects.toThrow('falha 1');
    await expect(resiliente.search('q')).rejects.toThrow('falha 2'); // 2ª falha abre o circuito
    await expect(resiliente.search('q')).rejects.toBeInstanceOf(CircuitoAbertoError);

    expect(search).toHaveBeenCalledTimes(2);
  });

  it('informa quanto falta para o resfriamento acabar', async () => {
    const relogio = relogioFalso();
    const { provider } = provedorQueFalha(Infinity);
    const resiliente = comResiliencia(provider, { ...opcoes, ...relogio });
    await resiliente.search('q').catch(() => undefined);
    await resiliente.search('q').catch(() => undefined);

    relogio.avancar(10_000);

    await expect(resiliente.search('q')).rejects.toMatchObject({ segundosParaTentarDeNovo: 20 });
  });

  it('um sucesso no meio zera a contagem de falhas seguidas', async () => {
    const relogio = relogioFalso();
    const respostas: Array<'falha' | 'ok'> = ['falha', 'ok', 'falha'];
    const search = vi.fn(async () => {
      if (respostas.shift() === 'falha') throw new Error('falha');
      return RESULTADO;
    });
    const resiliente = comResiliencia({ search }, { ...opcoes, ...relogio });

    await resiliente.search('q').catch(() => undefined);
    await resiliente.search('q');
    await resiliente.search('q').catch(() => undefined);

    // 2 falhas, mas não seguidas: o circuito continua fechado e a chamada chega ao provedor.
    search.mockResolvedValueOnce(RESULTADO);
    expect(await resiliente.search('q')).toEqual(RESULTADO);
  });

  it('depois do resfriamento deixa uma chamada passar e fecha se ela der certo', async () => {
    const relogio = relogioFalso();
    const { provider, search } = provedorQueFalha(2); // falha 2x, depois se recupera
    const resiliente = comResiliencia(provider, { ...opcoes, ...relogio });
    await resiliente.search('q').catch(() => undefined);
    await resiliente.search('q').catch(() => undefined);

    relogio.avancar(30_000);

    expect(await resiliente.search('q')).toEqual(RESULTADO);
    expect(await resiliente.search('q')).toEqual(RESULTADO); // circuito fechado de novo
    expect(search).toHaveBeenCalledTimes(4);
  });

  it('reabre e reinicia o resfriamento se a chamada de teste falhar', async () => {
    const relogio = relogioFalso();
    const { provider, search } = provedorQueFalha(Infinity);
    const resiliente = comResiliencia(provider, { ...opcoes, ...relogio });
    await resiliente.search('q').catch(() => undefined);
    await resiliente.search('q').catch(() => undefined);

    relogio.avancar(30_000);
    await expect(resiliente.search('q')).rejects.toThrow('falha 3'); // a chamada de teste

    await expect(resiliente.search('q')).rejects.toBeInstanceOf(CircuitoAbertoError);
    expect(search).toHaveBeenCalledTimes(3);
  });

  it('no estado meio-aberto faz uma tentativa só, sem retry', async () => {
    const relogio = relogioFalso();
    const { provider, search } = provedorQueFalha(Infinity);
    const resiliente = comResiliencia(provider, {
      tentativas: 3,
      falhasParaAbrir: 1,
      resfriamentoMs: 30_000,
      ...relogio,
    });
    await resiliente.search('q').catch(() => undefined); // 3 tentativas, abre o circuito
    relogio.avancar(30_000);
    search.mockClear();

    await resiliente.search('q').catch(() => undefined);

    expect(search).toHaveBeenCalledTimes(1);
  });
});
