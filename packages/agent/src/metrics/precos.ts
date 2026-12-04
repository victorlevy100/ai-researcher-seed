// Preço em USD por MILHÃO de tokens, por nome de modelo (o mesmo valor de MODEL_GRADE / MODEL_ANSWER).
// Fonte: https://ai.google.dev/gemini-api/docs/pricing e as notas de lançamento do Gemini 3.6
// (https://ai.google.dev/gemini-api/docs/generate-content/whats-new-gemini-3.6), consultados em 2026-12-04.
// Atenção: o 3.6 Flash tem preço promocional (US$ 0,75 / 3,75) até 2026-12-31; a tabela usa o preço
// cheio, então até lá o custo calculado fica ~2x acima do cobrado. Trocou o modelo? Atualize esta tabela.
export type PrecoPorMilhao = { input: number; output: number };

export const PRECOS_USD_POR_MILHAO: Record<string, PrecoPorMilhao> = {
  'gemini-3.5-flash-lite': { input: 0.3, output: 2.5 },
  'gemini-3.6-flash': { input: 1.5, output: 7.5 },
};

// Modelo fora da tabela: devolve `undefined` e quem chama decide (avisa e conta custo zero).
export function buscarPreco(
  modelo: string,
  tabela: Record<string, PrecoPorMilhao> = PRECOS_USD_POR_MILHAO,
): PrecoPorMilhao | undefined {
  return tabela[modelo];
}

// Os tokens de raciocínio são cobrados como saída, então entram em `outputTokens`.
export function calcularCustoUsd(
  preco: PrecoPorMilhao,
  tokens: { inputTokens: number; outputTokens: number },
): number {
  return (tokens.inputTokens * preco.input + tokens.outputTokens * preco.output) / 1_000_000;
}
