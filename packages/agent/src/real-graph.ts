import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { VertexAIEmbeddings } from '@langchain/google-vertexai';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { gravarDocumentosWeb } from './db/gravar-documentos-web.js';
import { retrieveSimilar } from './db/retrieve-similar.js';
import { DIMENSOES_EMBEDDING } from './db/schema.js';
import { buildGraph, type ResearchStateType } from './graph.js';
import { makeAnswerNode, type GeradorDeTexto } from './nodes/answer.js';
import { gradeResult } from './nodes/grade.js';
import { criarBaixarHtml, criarSearchProvider } from './search/index.js';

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

// Configuração comum aos modelos Vertex: mesma região e mesmo projeto do seed.
function configuracaoVertex() {
  return {
    location: process.env.GOOGLE_CLOUD_LOCATION ?? 'us-central1',
    // Sem projectId, a biblioteca usa o projeto das credenciais padrão (ADC).
    ...(process.env.GOOGLE_CLOUD_PROJECT_ID && {
      authOptions: { projectId: process.env.GOOGLE_CLOUD_PROJECT_ID },
    }),
  };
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

// Monta o grafo de verdade: Postgres + Vertex AI + busca web. Só é chamada por `getRealGraph`.
async function construirGrafoReal(): Promise<Grafo> {
  const pool = new Pool({ connectionString: exigir('DATABASE_URL') });
  const db = drizzle(pool);
  const vertex = configuracaoVertex();

  const embeddings = new VertexAIEmbeddings({
    model: exigir('MODEL_EMBEDDING'),
    dimensions: DIMENSOES_EMBEDDING,
    ...vertex,
  });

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
  const geradorDeTexto: GeradorDeTexto = {
    invoke: async (prompt) => extrairTexto((await llmResposta.invoke(prompt)).content),
  };

  const grafo = buildGraph({
    embeddings,
    buscar: (vetor, topK) => retrieveSimilar(db, vetor, topK),
    classificador,
    webSearch: {
      searchProvider: criarSearchProvider(),
      embeddings,
      gravar: (linhas) => gravarDocumentosWeb(db, linhas),
      baixarHtml: criarBaixarHtml(),
    },
  });
  const answer = makeAnswerNode(geradorDeTexto);

  return {
    // O `answer` ainda não é um nó do grafo: roda sobre o estado final, depois de retrieve → grade → webSearch.
    invoke: async ({ question }) => answer(await grafo.invoke({ question })),

    // Mesmo percurso do `invoke`, mas emitindo um chunk por nó. Pede dois modos ao LangGraph:
    // `updates` (o que cada nó acabou de produzir, repassado a quem consome) e `values` (o estado
    // completo, de que só o último importa: é ele que o `answer` lê). Depois do último nó do
    // grafo, o `answer` roda e emite o seu próprio chunk, no mesmo formato dos outros.
    stream: async function* ({ question }) {
      let estadoFinal: ResearchStateType | undefined;

      for await (const [modo, chunk] of await grafo.stream(
        { question },
        { streamMode: ['updates', 'values'] },
      )) {
        if (modo === 'updates') yield chunk as GraphChunk;
        else estadoFinal = chunk as ResearchStateType;
      }

      if (!estadoFinal) throw new Error('o grafo terminou sem emitir estado');
      yield { answer: await answer(estadoFinal) };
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
