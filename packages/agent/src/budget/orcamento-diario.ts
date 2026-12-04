// Orçamento diário de tokens, em memória. Quem alimenta é o MetricsCallback, no mesmo ponto em que
// incrementa `llm_tokens_total`: a fonte é a mesma (o usage_metadata real do provedor), não há uma
// segunda contagem. Quem consulta é a rota /api/chat, antes de aceitar uma nova pergunta.
//
// Limites desta versão, de propósito: vive só na memória do processo (reiniciar zera; com várias
// instâncias do Cloud Run, cada uma tem o seu orçamento) e o limite é global, não por usuário.

// DAILY_TOKEN_BUDGET: número inteiro positivo de tokens por dia UTC. Ausente, vazio, zero ou inválido
// significa "sem limite". Lido a cada consulta (não no import), para o teste poder mudar a env.
export function limiteDiarioDeTokens(env: NodeJS.ProcessEnv = process.env): number | undefined {
  const bruto = env.DAILY_TOKEN_BUDGET;
  if (!bruto) return undefined;
  const limite = Number(bruto);
  if (!Number.isInteger(limite) || limite <= 0) {
    console.warn(`DAILY_TOKEN_BUDGET inválida ("${bruto}"): orçamento diário desligado`);
    return undefined;
  }
  return limite;
}

// O dia é o dia UTC: "2026-12-04". Quando a data muda, a contagem zera.
function diaUtc(data: Date): string {
  return data.toISOString().slice(0, 10);
}

export class OrcamentoDiarioDeTokens {
  private dia: string;
  private usados = 0;

  // `lerLimite` e `agora` são injetáveis para o teste controlar o limite e a virada do dia.
  constructor(
    private readonly lerLimite: () => number | undefined = limiteDiarioDeTokens,
    private readonly agora: () => Date = () => new Date(),
  ) {
    this.dia = diaUtc(agora());
  }

  registrar(tokens: number): void {
    this.virarSeNecessario();
    this.usados += tokens;
  }

  // O orçamento é verificado ANTES da pergunta: a pergunta que cruza o limite termina normalmente
  // (não dá para saber o custo antes de chamar o LLM), e a seguinte é recusada.
  excedido(): boolean {
    this.virarSeNecessario();
    const limite = this.lerLimite();
    return limite !== undefined && this.usados >= limite;
  }

  tokensUsados(): number {
    this.virarSeNecessario();
    return this.usados;
  }

  // Segundos até a próxima meia-noite UTC; vira o Retry-After da resposta.
  segundosAteReinicio(): number {
    const agora = this.agora();
    const proximaMeiaNoite = Date.UTC(
      agora.getUTCFullYear(),
      agora.getUTCMonth(),
      agora.getUTCDate() + 1,
    );
    return Math.ceil((proximaMeiaNoite - agora.getTime()) / 1000);
  }

  private virarSeNecessario(): void {
    const hoje = diaUtc(this.agora());
    if (hoje !== this.dia) {
      this.dia = hoje;
      this.usados = 0;
    }
  }
}

// A instância do processo: o callback escreve nela e a rota lê dela.
export const orcamentoDeTokens = new OrcamentoDiarioDeTokens();
