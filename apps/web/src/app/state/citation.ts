export const ORIGEM_CORPUS = 'Base local (CVM)';

export type Citation = {
  // Texto do item como a API escreveu, sem o hífen e sem a URL: "PETR4, 2T25 (data-base 30/06/2025)".
  label: string;
  url: string;
  // "2T25 (data-base 30/06/2025)" nas fontes do corpus; `null` nas fontes da web, que não têm período.
  period: string | null;
  // 'Base local (CVM)' para o corpus; o hostname da URL para a web.
  origin: string;
};

export type ParsedAnswer = {
  body: string;
  citations: Citation[];
};

// Item do bloco: `- <rótulo>: <url>`. O rótulo pode conter ":" (título de página), por isso o
// quantificador é não guloso e a URL ancora o fim da linha.
const LINHA_FONTE = /^[-*]\s*(.+?):\s*(https?:\/\/\S+)\s*$/;

// Rótulo do corpus: `TICKER, período (data-base DD/MM/AAAA)`. Aceita "·" além da vírgula,
// que é o separador do protótipo visual; a API hoje escreve a vírgula (format-resposta.ts).
const ROTULO_CORPUS = /^[A-Z0-9]{4,6}\s*[,·]\s*(.+\(data-base [^)]+\))$/;

/**
 * Separa o corpo da resposta do bloco "Fontes:" que o nó `answer` anexa no final,
 * e transforma cada item do bloco em uma `Citation`.
 */
export function parseAnswer(answerText: string): ParsedAnswer {
  const linhas = answerText.split('\n');
  const inicioFontes = ultimaLinhaDeFontes(linhas);

  // Sem bloco de fontes, a resposta inteira é corpo.
  if (inicioFontes === -1) return { body: answerText.trim(), citations: [] };

  const body = linhas.slice(0, inicioFontes).join('\n').trim();
  const citations: Citation[] = [];

  for (const linha of linhas.slice(inicioFontes + 1)) {
    const citation = parseLinhaFonte(linha.trim());
    if (citation) citations.push(citation);
  }

  return { body, citations };
}

// `findLastIndex` é ES2023 e o tsconfig do app não inclui essa lib.
function ultimaLinhaDeFontes(linhas: string[]): number {
  for (let i = linhas.length - 1; i >= 0; i--) {
    if (linhas[i]!.trim().startsWith('Fontes:')) return i;
  }
  return -1;
}

function parseLinhaFonte(linha: string): Citation | null {
  const partes = LINHA_FONTE.exec(linha);
  if (!partes) return null;

  const [, label, url] = partes as unknown as [string, string, string];
  const corpus = ROTULO_CORPUS.exec(label);

  if (corpus) return { label, url, period: corpus[1]!, origin: ORIGEM_CORPUS };
  return { label, url, period: null, origin: hostnameDe(url) };
}

function hostnameDe(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    // URL que passou no regex mas não é parseável: mostrar a própria URL é melhor que esconder a fonte.
    return url;
  }
}
