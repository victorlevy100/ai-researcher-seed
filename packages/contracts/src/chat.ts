import { z } from 'zod';

// Corpo de POST /api/chat. O limite de tamanho protege o custo do embedding e do prompt.
export const chatRequestSchema = z.object({
  question: z.string().trim().min(1).max(1000),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
