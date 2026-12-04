/**
 * Divide o texto em palavras para o efeito de digitação.
 * Cada token leva junto o espaço (ou a quebra de linha) que vem depois dele, então
 * `tokenize(texto).join('') === texto`: revelar token a token reconstrói o texto exato.
 */
export function tokenize(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [];
}
