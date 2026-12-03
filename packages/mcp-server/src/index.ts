// Superfície pública do pacote: é o que `apps/*` importa.
//
// Este arquivo só reexporta. Os dois pontos de entrada que têm efeito colateral ao rodar
// (`stdio.ts`, que assume o stdin/stdout do processo, e `http-standalone.ts`, que abre uma porta)
// ficam de fora de propósito: importar o pacote como biblioteca nunca pode disparar nenhum dos dois.
export { mcpHttpPlugin, type McpHttpPluginOptions } from './http-plugin.js';
export { criarServidor, DESCRICAO_PERGUNTAR, MENSAGEM_DE_FALHA } from './server.js';
export type { GetGraph, Grafo, PerguntaEntrada, PerguntaSaida } from '@hero/agent/real-graph';
