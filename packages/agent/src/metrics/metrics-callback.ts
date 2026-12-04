import { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import { isAIMessage } from '@langchain/core/messages';
import type { ChatGeneration, LLMResult } from '@langchain/core/outputs';
import { orcamentoDeTokens } from '../budget/orcamento-diario.js';
import { llmCostUsdTotal, llmTokensTotal } from './registry.js';
import { buscarPreco, calcularCustoUsd, type PrecoPorMilhao } from './precos.js';

// O que guardamos entre o início e o fim de uma chamada ao LLM: quem chamou e com qual modelo.
// O fim da chamada (handleLLMEnd) NÃO recebe o metadata, só o runId; por isso a correlação.
type ChamadaEmAndamento = { node: string; model: string };

const DESCONHECIDO = 'desconhecido';

// Callback genérico: não conhece nenhum nó nem modelo. Descobre os dois pelo metadata que o
// LangGraph/LangChain já colocam em cada chamada (`langgraph_node` e `ls_model_name`).
//
// Atenção ao usar: ele precisa ser entregue no call site do grafo, somado aos demais em
// `callbacks: [...criarLangfuseCallbacks(), criarMetricsCallback()]`. Dentro de um nó, um
// `callbacks` explícito SUBSTITUIRIA o ambiente propagado pelo LangGraph em vez de somar a ele.
export class MetricsCallback extends BaseCallbackHandler {
  name = 'metrics_callback';

  private readonly emAndamento = new Map<string, ChamadaEmAndamento>();

  // `orcamento` recebe os MESMOS tokens que vão para `llm_tokens_total`; por padrão, o do processo.
  constructor(
    private readonly tabelaDePrecos?: Record<string, PrecoPorMilhao>,
    private readonly orcamento: { registrar(tokens: number): void } = orcamentoDeTokens,
  ) {
    super();
  }

  override handleChatModelStart(
    _llm: unknown,
    _messages: unknown,
    runId: string,
    _parentRunId?: string,
    _extraParams?: Record<string, unknown>,
    _tags?: string[],
    metadata?: Record<string, unknown>,
  ): void {
    this.emAndamento.set(runId, {
      node: textoOu(metadata?.langgraph_node),
      model: textoOu(metadata?.ls_model_name),
    });
  }

  override handleLLMEnd(saida: LLMResult, runId: string): void {
    const chamada = this.emAndamento.get(runId);
    this.emAndamento.delete(runId);
    if (!chamada) return;

    // Métrica nunca derruba a resposta: qualquer falha aqui vira log e a pergunta segue.
    try {
      this.contar(chamada, saida);
    } catch (erro) {
      console.error('falha ao registrar métricas do LLM:', erro);
    }
  }

  // Chamada que falhou não tem uso a contar; só libera a entrada para o Map não crescer.
  override handleLLMError(_erro: unknown, runId: string): void {
    this.emAndamento.delete(runId);
  }

  private contar({ node, model }: ChamadaEmAndamento, saida: LLMResult): void {
    let input = 0;
    let output = 0;
    let reasoning = 0;
    let temUso = false;

    for (const geracoes of saida.generations) {
      for (const geracao of geracoes) {
        // Só geração de chat tem `message`; as de texto puro não trazem usage_metadata.
        const mensagem = (geracao as Partial<ChatGeneration>).message;
        const uso = mensagem && isAIMessage(mensagem) ? mensagem.usage_metadata : undefined;
        if (!uso) continue;

        temUso = true;
        input += uso.input_tokens;
        output += uso.output_tokens;
        // O @langchain/google-genai põe em `output_tokens` só os tokens candidatos; os de raciocínio
        // (thinking) ficam de fora, mas entram em `total_tokens` e são cobrados como saída.
        // O resto da conta é dado do provedor, não estimativa.
        reasoning += Math.max(0, uso.total_tokens - uso.input_tokens - uso.output_tokens);
      }
    }

    // Sem usage_metadata não há o que contar: nunca estimamos.
    if (!temUso) {
      console.warn(`chamada ao LLM sem usage_metadata (node=${node}, model=${model}): não contada`);
      return;
    }

    llmTokensTotal.inc({ node, model, kind: 'input' }, input);
    llmTokensTotal.inc({ node, model, kind: 'output' }, output);
    if (reasoning > 0) llmTokensTotal.inc({ node, model, kind: 'reasoning' }, reasoning);
    this.orcamento.registrar(input + output + reasoning);

    const preco = buscarPreco(model, this.tabelaDePrecos);
    if (!preco) {
      console.warn(`modelo "${model}" fora da tabela de preços: custo contado como zero`);
    }
    // Registrar o zero também cria a série, então o modelo aparece no painel mesmo sem preço.
    const custo = preco
      ? calcularCustoUsd(preco, { inputTokens: input, outputTokens: output + reasoning })
      : 0;
    llmCostUsdTotal.inc({ node, model }, custo);
  }
}

function textoOu(valor: unknown): string {
  return typeof valor === 'string' && valor !== '' ? valor : DESCONHECIDO;
}

// Um callback por chamada ao grafo, como o handler do Langfuse.
export function criarMetricsCallback(): MetricsCallback {
  return new MetricsCallback();
}
