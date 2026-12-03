import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { GetGraph } from '@hero/agent/real-graph';
import { z } from 'zod';

// A descrição é lida pelo cliente MCP (o modelo) para decidir QUANDO chamar a tool.
// Não é documentação para humano: diz o domínio, o que a tool devolve e o que ela nunca faz.
export const DESCRICAO_PERGUNTAR = [
  'Responde perguntas sobre indicadores financeiros de 20 empresas da B3,',
  'com dados da CVM (ITR/DFP) dos últimos trimestres: receita líquida, lucro bruto, lucro líquido,',
  'ativo total, patrimônio líquido e caixa operacional.',
  'Use quando o usuário quiser números ou fatos sobre essas empresas.',
  'Se a base não tiver o suficiente, a tool complementa com busca na web.',
  'A resposta já vem com citação da fonte e data-base; repasse-a sem reescrever os números.',
  'A tool apenas informa: nunca recomenda compra, venda ou manutenção de ativos.',
  'Pedidos de recomendação ("devo comprar X?") recebem só os dados, sem conselho.',
].join(' ');

// Mensagem genérica de propósito: detalhe de erro (stack, host do banco, resposta da Vertex)
// não deve chegar ao cliente. O detalhe vai para o stderr.
export const MENSAGEM_DE_FALHA =
  'Não foi possível responder à pergunta agora. Tente novamente em instantes.';

export function criarServidor(getGraph: GetGraph): McpServer {
  const servidor = new McpServer({ name: 'ai-researcher', version: '0.0.0' });

  servidor.registerTool(
    'perguntar',
    {
      description: DESCRICAO_PERGUNTAR,
      inputSchema: {
        pergunta: z
          .string()
          .min(1)
          .describe('Pergunta em português sobre uma ou mais das 20 empresas da B3.'),
      },
    },
    async ({ pergunta }) => {
      try {
        // O grafo é obtido aqui, na chamada, e não na criação do servidor: iniciar o
        // processo não toca Postgres nem Vertex AI.
        const grafo = await getGraph();
        const { answer } = await grafo.invoke({ question: pergunta });
        return { content: [{ type: 'text', text: answer }] };
      } catch (erro) {
        // stdout é o canal do protocolo no transporte stdio; log só no stderr.
        console.error('falha ao executar o grafo:', erro);
        return { isError: true, content: [{ type: 'text', text: MENSAGEM_DE_FALHA }] };
      }
    },
  );

  return servidor;
}
