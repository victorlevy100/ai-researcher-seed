// Eventos que a rota /api/chat envia ao navegador, um por nó concluído do grafo.
// O frontend discrimina pelo campo `type`.

export type ResumoDocumento = {
  origem: 'corpus' | 'web';
  // "PETR4 2T25" para o corpus CVM, título da página para web.
  titulo: string;
  sourceUrl: string;
};

export type ChatEvent =
  | { type: 'retrieve'; documents: ResumoDocumento[] }
  | { type: 'grade'; sufficient: boolean; missingAspects: string[]; iterations: number }
  // `webSearch` não produz campo de estado novo: o evento só avisa que o nó rodou.
  | { type: 'webSearch' }
  | { type: 'answer'; answer: string }
  | { type: 'error'; message: string };

// Com streamMode 'updates', cada chunk do grafo tem a forma { nomeDoNó: updateDoNó }.
export type GraphChunk = Record<string, unknown>;

// Traduz um chunk em eventos. Nó desconhecido é ignorado (não vira evento nem erro):
// um nó novo no grafo não pode quebrar a rota antes de ganhar seu evento.
export function traduzirChunk(chunk: GraphChunk): ChatEvent[] {
  const eventos: ChatEvent[] = [];

  for (const [no, update] of Object.entries(chunk)) {
    const evento = traduzirNo(no, update);
    if (evento) eventos.push(evento);
  }

  return eventos;
}

function traduzirNo(no: string, update: unknown): ChatEvent | null {
  const campos = comoObjeto(update);

  switch (no) {
    case 'retrieve':
      return { type: 'retrieve', documents: resumirDocumentos(campos.documents) };
    case 'grade':
      return {
        type: 'grade',
        sufficient: campos.sufficient === true,
        missingAspects: textos(campos.missingAspects),
        iterations: typeof campos.iterations === 'number' ? campos.iterations : 0,
      };
    case 'webSearch':
      return { type: 'webSearch' };
    case 'answer':
      return { type: 'answer', answer: typeof campos.answer === 'string' ? campos.answer : '' };
    default:
      return null;
  }
}

function comoObjeto(valor: unknown): Record<string, unknown> {
  return typeof valor === 'object' && valor !== null ? (valor as Record<string, unknown>) : {};
}

function textos(valor: unknown): string[] {
  return Array.isArray(valor)
    ? valor.filter((item): item is string => typeof item === 'string')
    : [];
}

function resumirDocumentos(valor: unknown): ResumoDocumento[] {
  if (!Array.isArray(valor)) return [];

  const resumos: ResumoDocumento[] = [];

  for (const item of valor) {
    const d = comoObjeto(item);
    if (typeof d.sourceUrl !== 'string') continue;

    if (d.origem === 'corpus') {
      resumos.push({
        origem: 'corpus',
        titulo: `${String(d.ticker)} ${String(d.period)}`,
        sourceUrl: d.sourceUrl,
      });
    } else if (d.origem === 'web') {
      resumos.push({ origem: 'web', titulo: String(d.title), sourceUrl: d.sourceUrl });
    }
  }

  return resumos;
}
