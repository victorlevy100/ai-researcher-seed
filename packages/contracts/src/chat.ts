import { z } from 'zod';

// Corpo de POST /api/chat. O limite de tamanho protege o custo do embedding e do prompt.
export const chatRequestSchema = z.object({
  question: z.string().trim().min(1).max(1000),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

// Eventos que /api/chat envia ao navegador, um por nó concluído do grafo (frames SSE com o JSON
// do evento em `data:`). O frontend discrimina pelo campo `type`.
export type ResumoDocumento = {
  origem: 'corpus' | 'web';
  // "PETR4 2T25" para o corpus CVM, título da página para web.
  titulo: string;
  sourceUrl: string;
};

export type GraphEvent =
  | { type: 'retrieve'; documents: ResumoDocumento[] }
  | { type: 'grade'; sufficient: boolean; missingAspects: string[]; iterations: number }
  // `webSearch` não produz campo de estado novo: o evento só avisa que o nó rodou.
  | { type: 'webSearch' }
  | { type: 'answer'; answer: string };

// `error` não é um nó do grafo: a rota o envia quando a execução falha depois de o stream começar.
export type ChatEvent = GraphEvent | { type: 'error'; message: string };
