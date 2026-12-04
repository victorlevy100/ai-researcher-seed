import { DIMENSOES_EMBEDDING } from '../db/schema.js';
import type { BuscarSimilares } from '../db/retrieve-similar.js';
import type { GeradorDeTexto } from '../nodes/answer.js';
import type { ClassificadorEstruturado } from '../nodes/grade.js';
import { DOCUMENTO_VALE_3T25 } from './documento-vale-3t25.js';

// Implementações de demonstração das dependências do grafo. Cada uma cumpre o mesmo contrato
// da real (o tipo que o nó já exporta), sem rede e sem banco. Quem decide usá-las é `real-graph.ts`.

// Vetor de zeros: o valor não importa, porque a busca abaixo ignora o vetor.
// Mesma dimensão da coluna, para o contrato com o banco continuar válido.
export function vetorDeZeros(): number[] {
  return new Array<number>(DIMENSOES_EMBEDDING).fill(0);
}

// Sempre o mesmo documento, qualquer que seja a pergunta ou o vetor. Ignora `topK`:
// há um só documento congelado, então devolver menos que o pedido é o comportamento esperado.
export function criarBuscarDemo(): BuscarSimilares {
  return async () => [DOCUMENTO_VALE_3T25];
}

// Sempre considera o contexto suficiente: o grafo termina em `grade` e nunca cai no webSearch.
export function criarGradeLlmDemo(): ClassificadorEstruturado {
  return {
    invoke: async () => ({ sufficient: true, missingAspects: [] }),
  };
}

// Resposta fixa, escrita só com o que o documento congelado sustenta. Não recomenda nada, então
// passa pelo filtro de `formatarResposta`, que anexa as fontes como em qualquer outra resposta.
export const RESPOSTA_DEMO =
  'No 3T25 (data-base 30/09/2025), a Vale S.A. reportou receita líquida de R$ 56,7 bilhões [1]. ' +
  'O lucro líquido foi de R$ 14,7 bilhões, com margem líquida de 25,9% [1], e o caixa gerado nas ' +
  'operações somou R$ 13,7 bilhões [1].';

export function criarAnswerLlmDemo(): GeradorDeTexto {
  return {
    invoke: async () => RESPOSTA_DEMO,
  };
}
