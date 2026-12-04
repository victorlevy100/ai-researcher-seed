import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { CircuitoAbertoError } from '@hero/agent/search';
import type { ProblemDetails } from '@hero/contracts';
import { OrcamentoDiarioEsgotadoError } from './orcamento.js';

// Traduz um erro para o problema HTTP que o cliente vai ver.
// É o único lugar da API que decide status e texto de erro: as rotas só deixam o erro subir.
function paraProblema(erro: unknown): {
  problema: ProblemDetails;
  headers?: Record<string, string>;
} {
  if (erro instanceof ZodError) {
    return {
      problema: {
        type: 'about:blank',
        title: 'Requisição inválida',
        status: 400,
        detail: erro.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '),
      },
    };
  }

  if (erro instanceof CircuitoAbertoError) {
    return {
      problema: {
        type: 'about:blank',
        title: 'Serviço de busca indisponível',
        status: 503,
        detail: `A busca na web está temporariamente indisponível. Tente novamente em ${erro.segundosParaTentarDeNovo}s.`,
      },
      headers: { 'Retry-After': String(erro.segundosParaTentarDeNovo) },
    };
  }

  if (erro instanceof OrcamentoDiarioEsgotadoError) {
    return {
      problema: {
        type: 'about:blank',
        title: 'Orçamento diário esgotado',
        status: 429,
        detail: `O limite diário de uso do modelo foi atingido. Tente novamente em ${erro.segundosParaReiniciar}s.`,
      },
      headers: { 'Retry-After': String(erro.segundosParaReiniciar) },
    };
  }

  // Rate limit (@fastify/rate-limit): o plugin já põe o Retry-After no cabeçalho antes de lançar.
  if ((erro as FastifyError).statusCode === 429) {
    return {
      problema: {
        type: 'about:blank',
        title: 'Muitas requisições',
        status: 429,
        detail: (erro as FastifyError).message,
      },
    };
  }

  // Erros do próprio Fastify com status 4xx (ex.: JSON malformado no corpo) são falha do cliente,
  // não do servidor. Sua mensagem é escrita pelo framework e é segura para expor.
  const status = (erro as FastifyError).statusCode;
  if (status !== undefined && status >= 400 && status < 500) {
    return {
      problema: {
        type: 'about:blank',
        title: 'Requisição inválida',
        status,
        detail: (erro as FastifyError).message,
      },
    };
  }

  // Qualquer outra coisa é bug ou falha de infraestrutura: resposta genérica, sem a mensagem original.
  return {
    problema: {
      type: 'about:blank',
      title: 'Erro interno',
      status: 500,
      detail: 'Ocorreu um erro inesperado. Tente novamente mais tarde.',
    },
  };
}

// Registrado uma única vez em `build()` com `app.setErrorHandler(errorHandler)`.
export function errorHandler(
  erro: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  const { problema, headers } = paraProblema(erro);

  // O erro completo (com stack) só vai para o log; o cliente recebe apenas o problema.
  if (problema.status >= 500) {
    request.log.error({ err: erro }, 'erro não tratado na requisição');
  } else {
    request.log.warn({ err: erro }, 'requisição rejeitada');
  }

  if (headers) reply.headers(headers);
  return reply.code(problema.status).type('application/problem+json').send(problema);
}
