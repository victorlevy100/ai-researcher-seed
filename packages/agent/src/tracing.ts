import { CallbackHandler } from '@langfuse/langchain';
import { LangfuseSpanProcessor } from '@langfuse/otel';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';

// Observabilidade do grafo com Langfuse. Tem duas metades, e cada uma roda em um momento diferente:
//
//   1. `iniciarTracing()` — UMA vez, no boot de cada processo que pode invocar o grafo
//      (apps/api, MCP stdio, MCP HTTP standalone). Registra o provider do OpenTelemetry com o
//      LangfuseSpanProcessor, que é quem envia os spans ao Langfuse.
//   2. `criarLangfuseCallbacks()` — a CADA chamada de graph.stream()/graph.invoke(). Devolve um
//      CallbackHandler novo, que o LangChain/LangGraph usa para reportar cada nó e cada chamada de LLM.
//
// Sem LANGFUSE_PUBLIC_KEY e LANGFUSE_SECRET_KEY nada disso existe: nenhum provider é registrado,
// `criarLangfuseCallbacks()` devolve uma lista vazia e o grafo roda exatamente como rodava antes.

// O que o LangChain aceita em `callbacks`. Definido aqui para quem consome não depender do @langfuse/langchain.
export type CallbacksDeTrace = CallbackHandler[];

// Existe só depois de um `iniciarTracing()` bem-sucedido. É o que liga `criarLangfuseCallbacks()`.
let provider: NodeTracerProvider | undefined;

// Tracing é opcional: sem as duas chaves, fica desligado e o processo sobe normalmente.
function chavesConfiguradas(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.LANGFUSE_PUBLIC_KEY && env.LANGFUSE_SECRET_KEY);
}

// Chame uma vez, no topo do arquivo de entrada do processo. Nunca lança: observabilidade não pode
// impedir o servidor de subir. Chamar de novo não registra um segundo provider.
// Recebe o `env` por parâmetro (com process.env como padrão) para o teste não mexer no ambiente real.
export function iniciarTracing(env: NodeJS.ProcessEnv = process.env): void {
  if (provider || !chavesConfiguradas(env)) return;

  try {
    // O LangfuseSpanProcessor lê LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY e LANGFUSE_BASE_URL do ambiente.
    const novo = new NodeTracerProvider({ spanProcessors: [new LangfuseSpanProcessor()] });
    novo.register();
    provider = novo;
  } catch (erro) {
    // No transporte stdio, stdout é o canal do protocolo MCP: log só no stderr.
    console.error('tracing do Langfuse desativado, falha ao iniciar:', erro);
  }
}

// Chame a cada graph.stream()/graph.invoke(), e passe o resultado em `{ callbacks }`.
// Um handler por chamada: ele guarda o estado de UMA execução, então não é compartilhado entre perguntas.
export function criarLangfuseCallbacks(): CallbacksDeTrace {
  return provider ? [new CallbackHandler()] : [];
}

// Os spans saem em lote, em segundo plano. Ao fim de uma pergunta pedimos o envio sem esperar,
// para o processo (principalmente o stdio, de vida curta) não encerrar com spans pendentes
// e para a resposta ao usuário não esperar a rede do Langfuse.
export function enviarSpansPendentes(): void {
  provider?.forceFlush().catch((erro: unknown) => {
    console.error('falha ao enviar spans ao Langfuse:', erro);
  });
}
