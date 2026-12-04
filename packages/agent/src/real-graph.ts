import type { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { gravarDocumentosWeb } from './db/gravar-documentos-web.js';
import { retrieveSimilar } from './db/retrieve-similar.js';
import { criarAnswerLlmDemo, criarBuscarDemo, criarGradeLlmDemo } from './demo/grafo-demo.js';
import { modoDemo } from './demo/modo-demo.js';
import { criarEmbeddings } from './embeddings.js';
import { buildGraph, type GraphDeps, type ResearchStateType } from './graph.js';
import { makeAnswerNode, type GeradorDeTexto } from './nodes/answer.js';
import { gradeResult } from './nodes/grade.js';
import { criarBaixarHtml, criarSearchProvider } from './search/index.js';
import { criarMetricsCallback } from './metrics/metrics-callback.js';
import { criarLangfuseCallbacks, enviarSpansPendentes } from './tracing.js';

// O que quem consome o agente precisa dele: uma pergunta entra e a resposta final sai, já citada
// e passada pelo filtro de recomendação. Há duas formas de consumir, sobre o MESMO grafo:
//   - `invoke`: só a resposta final (servidor MCP, que devolve uma resposta por chamada);
//   - `stream`: um chunk por nó concluído, no formato `{ nomeDoNó: update }` (rota /api/chat, em SSE).
export type PerguntaEntrada = { question: string };
export type PerguntaSaida = { answer: string };
export type GraphChunk = Record<string, unknown>;
export type Grafo = {
  invoke: (entrada: PerguntaEntrada) => Promise<PerguntaSaida>;
  stream: (entrada: PerguntaEntrada) => AsyncIterable<GraphChunk>;
};

// Quem monta o servidor recebe isto, nunca o grafo direto: assim o grafo real só é
// construído quando alguém de fato pergunta, e os testes entregam uma função que devolve um fake.
export type GetGraph = () => Promise<Grafo>;

function exigir(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`${nome} não definida. Copie .env.example para .env.`);
  return valor;
}

// A resposta do modelo pode vir como texto ou como lista de partes; o nó `answer` só quer texto.
function extrairTexto(conteudo: unknown): string {
  if (typeof conteudo === 'string') return conteudo;
  if (!Array.isArray(conteudo)) return '';
  return conteudo
    .map((parte) =>
      typeof parte === 'string' ? parte : ((parte as { text?: unknown }).text ?? ''),
    )
    .filter((texto): texto is string => typeof texto === 'string')
    .join('');
}

// Tudo o que muda entre o grafo real e o de demonstração: as dependências do grafo e o
// gerador de texto do `answer`. O resto de `construirGrafoReal` é igual nos dois modos.
// O gerador é uma função porque o `answer` roda fora do grafo e precisa receber, a cada pergunta,
// o handler de trace daquela pergunta: assim a chamada ao LLM da resposta aparece no Langfuse.
type Dependencias = {
  deps: GraphDeps;
  criarGeradorDeTexto: (callbacks: BaseCallbackHandler[]) => GeradorDeTexto;
};

// Dependências de verdade: Postgres + Vertex AI (embeddings) + Gemini (grade e answer) + busca web.
function dependenciasReais(): Dependencias {
  const pool = new Pool({ connectionString: exigir('DATABASE_URL') });
  const db = drizzle(pool);
  const embeddings = criarEmbeddings();

  // `grade` é classificação com saída estruturada: valida contra o mesmo schema que o nó usa.
  // Os modelos de geração usam a Gemini API (AI Studio, chave em GEMINI_API_KEY): a Vertex
  // exige conta de cobrança paga para eles. Os embeddings continuam na Vertex, que o seed já usou.
  // O nome NÃO pode ser GOOGLE_API_KEY: a biblioteca da Vertex lê essa variável sozinha e passaria
  // a autenticar os embeddings com a chave, em vez das credenciais do gcloud (ADC).
  const apiKey = exigir('GEMINI_API_KEY');
  const classificador = new ChatGoogleGenerativeAI({
    model: exigir('MODEL_GRADE'),
    temperature: 0,
    apiKey,
  }).withStructuredOutput(gradeResult);

  const llmResposta = new ChatGoogleGenerativeAI({
    model: exigir('MODEL_ANSWER'),
    temperature: 0,
    apiKey,
  });

  return {
    deps: {
      embeddings,
      buscar: (vetor, topK) => retrieveSimilar(db, vetor, topK),
      classificador,
      webSearch: {
        searchProvider: criarSearchProvider(),
        embeddings,
        gravar: (linhas) => gravarDocumentosWeb(db, linhas),
        baixarHtml: criarBaixarHtml(),
      },
    },
    criarGeradorDeTexto: (callbacks) => ({
      invoke: async (prompt) =>
        extrairTexto(
          // O `answer` roda fora do grafo, então o LangGraph não informa o nó: dizemos aqui, para
          // as métricas atribuírem a chamada a `answer` (o MetricsCallback lê `langgraph_node`).
          (await llmResposta.invoke(prompt, { callbacks, metadata: { langgraph_node: 'answer' } }))
            .content,
        ),
    }),
  };
}

// Dependências de demonstração: nenhuma toca rede nem banco, então não exigem DATABASE_URL
// nem chaves. O `grade` sempre aprova, então o `webSearch` nunca roda; o `gravar` é um no-op
// só para cumprir o tipo (o provedor e o download de página já são fixtures em search/).
function dependenciasDemo(): Dependencias {
  const embeddings = criarEmbeddings();
  return {
    deps: {
      embeddings,
      buscar: criarBuscarDemo(),
      classificador: criarGradeLlmDemo(),
      webSearch: {
        searchProvider: criarSearchProvider(),
        embeddings,
        gravar: async () => {},
        baixarHtml: criarBaixarHtml(),
      },
    },
    criarGeradorDeTexto: () => criarAnswerLlmDemo(),
  };
}

// Monta o grafo: o de verdade, ou o de demonstração quando DEMO=true. Só é chamada por `getRealGraph`.
async function construirGrafoReal(): Promise<Grafo> {
  const { deps, criarGeradorDeTexto } = modoDemo() ? dependenciasDemo() : dependenciasReais();
  const grafo = buildGraph(deps);

  return {
    // O `answer` ainda não é um nó do grafo: roda sobre o estado final, depois de retrieve → grade → webSearch.
    // Callbacks por chamada, repassados ao grafo e ao `answer`.
    invoke: async ({ question }) => {
      // Langfuse (vazio sem chaves) + métricas, somados aqui, no call site; o LangGraph os propaga aos nós.
      const callbacks = [...criarLangfuseCallbacks(), criarMetricsCallback()];
      const answer = makeAnswerNode(criarGeradorDeTexto(callbacks));
      try {
        return await answer(await grafo.invoke({ question }, { callbacks }));
      } finally {
        enviarSpansPendentes();
      }
    },

    // Mesmo percurso do `invoke`, mas emitindo um chunk por nó. Pede dois modos ao LangGraph:
    // `updates` (o que cada nó acabou de produzir, repassado a quem consome) e `values` (o estado
    // completo, de que só o último importa: é ele que o `answer` lê). Depois do último nó do
    // grafo, o `answer` roda e emite o seu próprio chunk, no mesmo formato dos outros.
    stream: async function* ({ question }) {
      // Langfuse (vazio sem chaves) + métricas, somados aqui, no call site; o LangGraph os propaga aos nós.
      const callbacks = [...criarLangfuseCallbacks(), criarMetricsCallback()];
      const answer = makeAnswerNode(criarGeradorDeTexto(callbacks));
      let estadoFinal: ResearchStateType | undefined;

      try {
        for await (const [modo, chunk] of await grafo.stream(
          { question },
          { streamMode: ['updates', 'values'], callbacks },
        )) {
          if (modo === 'updates') yield chunk as GraphChunk;
          else estadoFinal = chunk as ResearchStateType;
        }

        if (!estadoFinal) throw new Error('o grafo terminou sem emitir estado');
        yield { answer: await answer(estadoFinal) };
      } finally {
        enviarSpansPendentes();
      }
    },
  };
}

// Memoiza a *promessa*, não o resultado: duas chamadas concorrentes na primeira vez
// compartilham a mesma construção (um único Pool).
let grafoReal: Promise<Grafo> | undefined;

// Constrói o grafo real na primeira chamada e reaproveita nas seguintes (uma vez por processo).
// Se a construção falhar (variável faltando, por exemplo), o cache é limpo para a próxima chamada tentar de novo.
export const getRealGraph: GetGraph = () => {
  grafoReal ??= construirGrafoReal().catch((erro: unknown) => {
    grafoReal = undefined;
    throw erro;
  });
  return grafoReal;
};
