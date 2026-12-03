import type { DocumentoRecuperado } from '../db/retrieve-similar.js';
import { formatarData } from '../prompts/answer.js';

export const AVISO_GUARDRAIL =
  'Não posso fazer recomendações de investimento. Posso apenas informar os dados disponíveis nas fontes abaixo; a decisão é sua.';

// Linguagem recomendatória: verbo em primeira pessoa (singular ou plural) e construções
// que sugerem uma ação sobre o ativo. É propositalmente conservador: "não recomendo"
// também cai aqui, e nesse caso o aviso fixo diz a mesma coisa. Falso positivo é barato;
// falso negativo é o risco regulatório.
const PADROES_RECOMENDATORIOS: RegExp[] = [
  /\b(recomendo|recomendamos|sugiro|sugerimos|aconselho|aconselhamos)\b/i,
  /\bvale a pena (comprar|vender|manter|investir)\b/i,
  // `\b` não funciona antes de "é" (acento não conta como caractere de palavra em JS).
  /(?:^|\s)(é|e) (uma )?(boa )?(hora|momento|oportunidade) (de|para) (comprar|vender|investir)\b/i,
  /\b(você|voce) (deve|deveria|precisa) (comprar|vender|manter)\b/i,
];

export function contemRecomendacao(texto: string): boolean {
  return PADROES_RECOMENDATORIOS.some((padrao) => padrao.test(texto));
}

// Um item por documento, sem repetir sourceUrl (dois trimestres podem vir da mesma página).
export function formatarFontes(documents: DocumentoRecuperado[]): string {
  const vistos = new Set<string>();
  const itens: string[] = [];

  for (const d of documents) {
    if (vistos.has(d.sourceUrl)) continue;
    vistos.add(d.sourceUrl);

    itens.push(
      d.origem === 'corpus'
        ? `- ${d.ticker}, ${d.period} (data-base ${formatarData(d.periodEnd)}): ${d.sourceUrl}`
        : `- ${d.title}: ${d.sourceUrl}`,
    );
  }

  if (itens.length === 0) return 'Fontes: nenhuma fonte foi recuperada.';
  return `Fontes:\n${itens.join('\n')}`;
}

// Passo final do nó `answer`: filtra o texto do LLM e anexa as fontes.
// Se o texto recomenda, ele é descartado por inteiro (remendar frase a frase deixaria
// passar recomendação reescrita), mas as fontes continuam, para o usuário ver os dados.
export function formatarResposta(textoLlm: string, documents: DocumentoRecuperado[]): string {
  const corpo = contemRecomendacao(textoLlm) ? AVISO_GUARDRAIL : textoLlm.trim();
  return `${corpo}\n\n${formatarFontes(documents)}`;
}
