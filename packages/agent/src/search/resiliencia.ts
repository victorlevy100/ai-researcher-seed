import type { SearchProvider } from './search-provider.js';

// Lançado quando o circuito está aberto: a chamada falha na hora, sem tocar no provedor.
export class CircuitoAbertoError extends Error {
  constructor(public readonly segundosParaTentarDeNovo: number) {
    super(
      `Circuito aberto: o provedor de busca falhou várias vezes seguidas. ` +
        `Nova tentativa em ${segundosParaTentarDeNovo}s.`,
    );
    this.name = 'CircuitoAbertoError';
  }
}

export type OpcoesResiliencia = {
  /** Total de tentativas por busca, contando a primeira. */
  tentativas?: number;
  /** Espera antes da 2ª tentativa; dobra a cada tentativa seguinte (500, 1000, 2000...). */
  esperaBaseMs?: number;
  /** Quantas buscas seguidas precisam falhar (já esgotados os retries) para abrir o circuito. */
  falhasParaAbrir?: number;
  /** Quanto tempo o circuito fica aberto antes de deixar uma chamada de teste passar. */
  resfriamentoMs?: number;
  /** Espera de verdade em produção; nos testes, um fake que só registra o tempo pedido. */
  esperar?: (ms: number) => Promise<void>;
  /** Relógio em milissegundos; nos testes, um relógio que o teste avança na mão. */
  agora?: () => number;
};

const esperarDeVerdade = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Envolve qualquer SearchProvider com retry + backoff exponencial e um circuit breaker.
//
// O circuito tem três estados, guardados em duas variáveis:
//   fechado     falhasSeguidas < falhasParaAbrir   → chamadas passam normalmente (com retry)
//   aberto      falhasSeguidas >= falhasParaAbrir  → falha na hora, até passar o resfriamento
//   meio-aberto aberto, mas o resfriamento passou  → UMA tentativa, sem retry:
//                                                    deu certo, fecha; falhou, reabre e reinicia o resfriamento
export function comResiliencia(
  provider: SearchProvider,
  opcoes: OpcoesResiliencia = {},
): SearchProvider {
  const {
    tentativas = 3,
    esperaBaseMs = 500,
    falhasParaAbrir = 3,
    resfriamentoMs = 30_000,
    esperar = esperarDeVerdade,
    agora = Date.now,
  } = opcoes;

  let falhasSeguidas = 0;
  let abertoDesde = 0;

  return {
    search: async (query) => {
      const aberto = falhasSeguidas >= falhasParaAbrir;

      if (aberto) {
        const restanteMs = abertoDesde + resfriamentoMs - agora();
        if (restanteMs > 0) throw new CircuitoAbertoError(Math.ceil(restanteMs / 1000));
      }

      // Meio-aberto: uma tentativa só. Se o provedor continua fora, não faz sentido esperar backoff.
      const maximo = aberto ? 1 : tentativas;

      for (let tentativa = 1; ; tentativa++) {
        try {
          const resultados = await provider.search(query);
          falhasSeguidas = 0;
          return resultados;
        } catch (erro) {
          if (tentativa >= maximo) {
            falhasSeguidas++;
            if (falhasSeguidas >= falhasParaAbrir) abertoDesde = agora();
            throw erro;
          }
          await esperar(esperaBaseMs * 2 ** (tentativa - 1));
        }
      }
    },
  };
}
