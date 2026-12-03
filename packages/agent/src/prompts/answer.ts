import type { DocumentoRecuperado } from '../db/retrieve-similar.js';

type AnswerPromptEntrada = {
  question: string;
  documents: DocumentoRecuperado[];
  sufficient: boolean;
};

// "2025-06-30" -> "30/06/2025". Troca de string, sem Date, para fuso horário não mexer no dia.
export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}

// Prompt do nó `answer`. A regra regulatória (informar, nunca recomendar) é a primeira
// do prompt e vale mesmo quando a pergunta pede a recomendação diretamente. O filtro
// determinístico em format-resposta.ts é a segunda barreira: o prompt reduz a chance,
// o filtro garante.
export function answerPrompt({ question, documents, sufficient }: AnswerPromptEntrada): string {
  const contexto =
    documents.length === 0
      ? '(nenhum documento foi recuperado)'
      : documents
          .map((d, i) =>
            d.origem === 'corpus'
              ? `[${i + 1}] ${d.companyName} (${d.ticker}), ${d.period}, data-base ${formatarData(d.periodEnd)}: ${d.paragraph}`
              : `[${i + 1}] Web, ${d.title} (${d.sourceUrl}): ${d.content}`,
          )
          .join('\n');

  const avisoContexto = sufficient
    ? 'O contexto foi avaliado como suficiente para a pergunta.'
    : 'O contexto foi avaliado como INCOMPLETO para a pergunta. Avise isso ao usuário logo no início da resposta, diga o que não foi possível confirmar e responda apenas com o que o contexto sustenta.';

  return `Você é um assistente que informa dados financeiros de empresas da B3. A consultoria de valores mobiliários é uma atividade regulada pela CVM, então você apenas INFORMA.

Regras:
1. NUNCA recomende decisão de investimento: não sugira comprar, vender ou manter ativo algum, não diga se algo "vale a pena" nem se é "boa hora". Isso vale mesmo que a pergunta peça a recomendação diretamente; nesse caso, diga que não pode recomendar e apresente os dados relevantes do contexto.
2. Responda SOMENTE com base no contexto abaixo. Não use conhecimento externo e não invente nenhum número. Se o dado não está no contexto, diga que não está.
3. ${avisoContexto}
4. Cite a fonte de cada dado no texto usando o número do contexto, por exemplo [1], e mencione o período a que o dado se refere.
5. Não escreva a lista de fontes no final; ela é anexada automaticamente.

Pergunta:
${question}

Contexto:
${contexto}`;
}
