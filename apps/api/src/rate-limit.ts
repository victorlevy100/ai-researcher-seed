import type { FastifyRateLimitOptions } from '@fastify/rate-limit';
import type { FastifyRequest } from 'fastify';

// Rotas que o rate limit nunca conta: health check do Cloud Run e scrape do Prometheus não podem
// tomar 429, senão o serviço parece fora do ar justamente quando está sob carga.
const ROTAS_ISENTAS = new Set(['/api/health', '/api/metrics']);

const MAX_PADRAO = 60;
const JANELA_PADRAO = '1 minute';

// RATE_LIMIT_MAX: pedidos por IP em cada janela (inteiro positivo).
function lerMax(bruto: string | undefined): number {
  if (!bruto) return MAX_PADRAO;
  const max = Number(bruto);
  if (!Number.isInteger(max) || max <= 0) {
    console.warn(`RATE_LIMIT_MAX inválida ("${bruto}"): usando ${MAX_PADRAO}`);
    return MAX_PADRAO;
  }
  return max;
}

// RATE_LIMIT_WINDOW: só dígitos são milissegundos ("60000"); texto é lido pelo plugin ("1 minute", "30s").
function lerJanela(bruto: string | undefined): number | string {
  if (!bruto) return JANELA_PADRAO;
  return /^\d+$/.test(bruto) ? Number(bruto) : bruto;
}

// As opções são CALCULADAS quando `build()` chama esta função, não lidas uma vez no import do módulo:
// assim um teste que ajusta process.env antes de `build()` enxerga o valor novo, e produção
// continua lendo a env do processo. O `env` por parâmetro serve para testar a função isolada.
export function opcoesDeRateLimit(env: NodeJS.ProcessEnv = process.env): FastifyRateLimitOptions {
  return {
    global: true,
    max: lerMax(env.RATE_LIMIT_MAX),
    timeWindow: lerJanela(env.RATE_LIMIT_WINDOW),
    allowList: (request: FastifyRequest) => ROTAS_ISENTAS.has(request.routeOptions.url ?? ''),
  };
}
