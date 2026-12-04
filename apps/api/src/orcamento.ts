// O que a rota /chat precisa do orçamento diário de tokens: saber se acabou e quando volta.
// Interface mínima, como a do registry de métricas: a rota não conhece a classe concreta do @hero/agent.
export interface OrcamentoDeTokens {
  excedido(): boolean;
  segundosAteReinicio(): number;
}

// O orçamento diário de tokens acabou. O error handler responde 429 com Retry-After.
export class OrcamentoDiarioEsgotadoError extends Error {
  constructor(readonly segundosParaReiniciar: number) {
    super('orçamento diário de tokens esgotado');
    this.name = 'OrcamentoDiarioEsgotadoError';
  }
}
