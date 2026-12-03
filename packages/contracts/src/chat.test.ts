import { describe, expect, it } from 'vitest';
import { chatRequestSchema } from './chat.js';

describe('chatRequestSchema', () => {
  it('aceita uma pergunta e remove espaços nas pontas', () => {
    expect(chatRequestSchema.parse({ question: '  Qual o lucro da Petrobras?  ' })).toEqual({
      question: 'Qual o lucro da Petrobras?',
    });
  });

  it('rejeita pergunta vazia, ausente ou grande demais', () => {
    expect(() => chatRequestSchema.parse({ question: '   ' })).toThrow();
    expect(() => chatRequestSchema.parse({})).toThrow();
    expect(() => chatRequestSchema.parse({ question: 'x'.repeat(1001) })).toThrow();
  });
});
