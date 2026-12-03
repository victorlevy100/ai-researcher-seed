export const TIMEOUT_PAGINA_MS = 10_000;
export const TAMANHO_CHUNK = 1000;
export const SOBREPOSICAO_CHUNK = 100;

// Só o que usamos do `fetch`. Nos testes basta uma função que devolve um objeto com `ok` e `text()`.
export type FetchDePagina = (
  url: string,
  init: { signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

// Baixa o HTML de uma URL. Lança erro se a página estiver fora do ar, responder com
// status de erro ou passar de `timeoutMs`; quem chama decide o que fazer com a falha.
export async function baixarPagina(
  url: string,
  fetchFn: FetchDePagina = fetch,
  timeoutMs: number = TIMEOUT_PAGINA_MS,
): Promise<string> {
  const resposta = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!resposta.ok) {
    throw new Error(`${url} respondeu ${resposta.status}.`);
  }
  return resposta.text();
}

// Entidades HTML mais comuns. Não é um decodificador completo: para texto que vai virar
// embedding, o que importa é não deixar "&nbsp;" e "&amp;" no meio das frases.
const ENTIDADES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

// HTML → texto legível, sem biblioteca: tira blocos que nunca são conteúdo (script, style...),
// troca as demais tags por espaço e normaliza os espaços.
export function extrairTexto(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (entidade) => ENTIDADES[entidade] ?? entidade)
    .replace(/\s+/g, ' ')
    .trim();
}

// Divide o texto em pedaços de até `tamanho` caracteres; cada um repete os últimos
// `sobreposicao` caracteres do anterior, para uma frase cortada na fronteira aparecer inteira em algum chunk.
export function dividirEmChunks(
  texto: string,
  tamanho: number = TAMANHO_CHUNK,
  sobreposicao: number = SOBREPOSICAO_CHUNK,
): string[] {
  if (sobreposicao >= tamanho) {
    throw new Error('A sobreposição precisa ser menor que o tamanho do chunk.');
  }

  if (texto.length === 0) return [];

  const chunks: string[] = [];
  const passo = tamanho - sobreposicao;
  for (let inicio = 0; inicio < texto.length; inicio += passo) {
    chunks.push(texto.slice(inicio, inicio + tamanho));
    if (inicio + tamanho >= texto.length) break; // este chunk já chegou ao fim do texto
  }
  return chunks;
}
