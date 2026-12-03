import { z } from 'zod';
import type { DocumentoRecuperado } from '../db/retrieve-similar.js';
import { gradePrompt } from '../prompts/grade.js';

// A decisão do nó. É este schema que alimenta a aresta condicional, então a saída
// do LLM é sempre validada contra ele; nunca se decide rota por texto livre.
export const gradeResult = z.object({
  sufficient: z.boolean(),
  missingAspects: z.array(z.string()),
});

// O que o nó precisa do LLM: receber um prompt e devolver o objeto estruturado.
// Quem monta o grafo entrega o modelo já configurado (MODEL_GRADE) com a saída estruturada:
//   makeGradeNode(llm.withStructuredOutput(gradeResult))
// Nos testes, basta um objeto com `invoke`.
export type ClassificadorEstruturado = {
  invoke: (prompt: string) => Promise<unknown>;
};

// O que o nó lê do estado e o que devolve. Subconjunto do futuro ResearchState.
export type GradeEntrada = { question: string; documents: DocumentoRecuperado[] };
export type GradeSaida = z.infer<typeof gradeResult> & { iterations: number };

// Nó `grade`: classifica se os documentos recuperados bastam para a pergunta.
// Não decide a rota (isso é da aresta); só produz o dado e conta a iteração.
export function makeGradeNode(classificador: ClassificadorEstruturado) {
  return async (state: GradeEntrada): Promise<GradeSaida> => {
    const bruto = await classificador.invoke(
      gradePrompt({ question: state.question, documents: state.documents }),
    );
    const resultado = gradeResult.parse(bruto);

    return {
      sufficient: resultado.sufficient,
      missingAspects: resultado.missingAspects,
      iterations: 1,
    };
  };
}
