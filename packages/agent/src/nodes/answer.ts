import type { DocumentoRecuperado } from '../db/retrieve-similar.js';
import { formatarResposta } from '../answer/format-resposta.js';
import { answerPrompt } from '../prompts/answer.js';

// O que o nó precisa do LLM: receber um prompt e devolver o texto da resposta.
// Quem monta o grafo entrega o modelo já configurado (MODEL_ANSWER), convertido em texto:
//   llm.pipe(new StringOutputParser())
// Nos testes, basta um objeto com `invoke`.
export type GeradorDeTexto = {
  invoke: (prompt: string) => Promise<string>;
};

// O que o nó lê do estado e o que devolve. Subconjunto do futuro ResearchState.
export type AnswerEntrada = {
  question: string;
  documents: DocumentoRecuperado[];
  sufficient: boolean;
};
export type AnswerSaida = { answer: string };

// Nó `answer`: gera a resposta, passa pelo filtro de recomendação e anexa as fontes.
export function makeAnswerNode(llm: GeradorDeTexto) {
  return async (state: AnswerEntrada): Promise<AnswerSaida> => {
    const textoLlm = await llm.invoke(
      answerPrompt({
        question: state.question,
        documents: state.documents,
        sufficient: state.sufficient,
      }),
    );

    return { answer: formatarResposta(textoLlm, state.documents) };
  };
}
