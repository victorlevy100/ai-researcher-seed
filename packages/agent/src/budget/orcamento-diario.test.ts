import { describe, expect, it } from 'vitest';
import { limiteDiarioDeTokens, OrcamentoDiarioDeTokens } from './orcamento-diario.js';

// Relógio controlável: o teste decide que dia (UTC) é.
function relogio(inicio: string) {
  let agora = new Date(inicio);
  return { agora: () => agora, ir: (iso: string) => (agora = new Date(iso)) };
}

describe('OrcamentoDiarioDeTokens', () => {
  it('só é excedido ao atingir o limite', () => {
    const orcamento = new OrcamentoDiarioDeTokens(() => 100);

    orcamento.registrar(60);
    expect(orcamento.excedido()).toBe(false);
    orcamento.registrar(40);
    expect(orcamento.excedido()).toBe(true);
  });

  it('sem limite nunca é excedido', () => {
    const orcamento = new OrcamentoDiarioDeTokens(() => undefined);

    orcamento.registrar(1_000_000);

    expect(orcamento.excedido()).toBe(false);
  });

  it('zera na virada do dia UTC, não antes', () => {
    const tempo = relogio('2026-12-04T23:59:59Z');
    const orcamento = new OrcamentoDiarioDeTokens(() => 100, tempo.agora);
    orcamento.registrar(100);
    expect(orcamento.excedido()).toBe(true);

    tempo.ir('2026-12-05T00:00:00Z');

    expect(orcamento.excedido()).toBe(false);
    expect(orcamento.tokensUsados()).toBe(0);
  });

  it('informa os segundos até a próxima meia-noite UTC', () => {
    const tempo = relogio('2026-12-04T23:00:00Z');

    expect(new OrcamentoDiarioDeTokens(() => 1, tempo.agora).segundosAteReinicio()).toBe(3600);
  });

  it('lê o limite da env a cada consulta, não no import', () => {
    const env: NodeJS.ProcessEnv = {};
    const orcamento = new OrcamentoDiarioDeTokens(() => limiteDiarioDeTokens(env));
    orcamento.registrar(50);
    expect(orcamento.excedido()).toBe(false);

    env.DAILY_TOKEN_BUDGET = '50';

    expect(orcamento.excedido()).toBe(true);
  });
});

describe('limiteDiarioDeTokens', () => {
  it.each([[undefined], [''], ['0'], ['-5'], ['abc'], ['1.5']])(
    '%s significa sem limite',
    (valor) => {
      expect(limiteDiarioDeTokens({ DAILY_TOKEN_BUDGET: valor })).toBeUndefined();
    },
  );

  it('aceita inteiro positivo', () => {
    expect(limiteDiarioDeTokens({ DAILY_TOKEN_BUDGET: '2000000' })).toBe(2_000_000);
  });
});
