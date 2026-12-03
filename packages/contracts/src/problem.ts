import { z } from 'zod';

// Corpo de toda resposta de erro da API (RFC 7807), enviada com Content-Type
// `application/problem+json`. O frontend usa este mesmo schema para ler o erro.
export const problemDetailsSchema = z.object({
  // URI que identifica o tipo do problema. `about:blank` significa "sem tipo específico":
  // o `title` já descreve o status HTTP.
  type: z.string(),
  // Resumo curto e estável do problema, igual para toda ocorrência do mesmo tipo.
  title: z.string(),
  // Mesmo código do status HTTP da resposta.
  status: z.number().int().min(400).max(599),
  // Explicação desta ocorrência, legível por pessoas. Nunca contém detalhe interno (stack, SQL, etc.).
  detail: z.string(),
});

export type ProblemDetails = z.infer<typeof problemDetailsSchema>;
