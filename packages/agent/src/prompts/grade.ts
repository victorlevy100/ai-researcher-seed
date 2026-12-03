import type { DocumentoRecuperado } from '../db/retrieve-similar.js';

type GradePromptEntrada = {
  question: string;
  documents: DocumentoRecuperado[];
};

// Prompt do nó `grade`. O corpus só tem números, então a regra das perguntas
// qualitativas é o centro do prompt: sem ela, o modelo tende a aceitar um documento
// da empresa certa como "suficiente" mesmo quando a pergunta pede um porquê.
export function gradePrompt({ question, documents }: GradePromptEntrada): string {
  const contexto =
    documents.length === 0
      ? '(nenhum documento foi recuperado)'
      : documents
          .map((d, i) =>
            d.origem === 'corpus'
              ? `[${i + 1}] ${d.companyName} (${d.ticker}), ${d.period}: ${d.paragraph}`
              : `[${i + 1}] Web, ${d.title} (${d.sourceUrl}): ${d.content}`,
          )
          .join('\n');

  return `Você avalia se o contexto recuperado é suficiente para responder a pergunta de um usuário.

O contexto contém SOMENTE indicadores financeiros numéricos (receita líquida, lucro bruto, lucro líquido, ativo total, patrimônio líquido e caixa operacional) por empresa e trimestre. Não contém notícias, comentários da gestão, fatos relevantes nem projeções.

Regras:
1. Responda "sufficient: true" apenas se os números do contexto respondem a pergunta diretamente: a empresa certa, o indicador pedido e o período pedido.
2. Responda "sufficient: false" se faltar empresa, indicador ou período.
3. Perguntas qualitativas são SEMPRE insuficientes, mesmo que o documento seja da empresa certa. São qualitativas as perguntas sobre: o motivo ou a causa por trás de um número, notícias, fatos relevantes, guidance, expectativas, previsão de preço ou de resultado, e opiniões sobre a empresa.
4. Em "missingAspects", liste de forma curta o que falta para responder (por exemplo: "motivo da queda do lucro", "notícias recentes", "dados de 2T25"). Se for suficiente, devolva uma lista vazia.

Pergunta:
${question}

Contexto:
${contexto}`;
}
