import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

// Formato de um documento em packages/corpus/data/documentos/{TICKER}.json.
// Fronteira de leitura de arquivo: valida aqui e, daí em diante, confia nos tipos.
export const documentoCorpusSchema = z.object({
  ticker: z.string().min(1),
  companyName: z.string().min(1),
  setor: z.string().min(1),
  period: z.string().min(1),
  periodEnd: z.iso.date(),
  // Em reais. Inteiros, porque a coluna é bigint.
  receitaLiquida: z.number().int(),
  lucroBruto: z.number().int(),
  lucroLiquido: z.number().int(),
  ativoTotal: z.number().int(),
  patrimonioLiquido: z.number().int(),
  caixaOperacional: z.number().int(),
  sourceUrl: z.url(),
  fetchedAt: z.iso.datetime(),
  paragraph: z.string().min(1),
});

export type DocumentoCorpus = z.infer<typeof documentoCorpusSchema>;

// Cada arquivo é um array com os trimestres de uma empresa.
const arquivoSchema = z.array(documentoCorpusSchema);

export async function lerDocumentosDoCorpus(diretorio: string): Promise<DocumentoCorpus[]> {
  const arquivos = (await readdir(diretorio)).filter((nome) => nome.endsWith('.json')).sort();
  const documentos: DocumentoCorpus[] = [];

  for (const arquivo of arquivos) {
    const conteudo = JSON.parse(await readFile(join(diretorio, arquivo), 'utf-8'));
    const resultado = arquivoSchema.safeParse(conteudo);
    if (!resultado.success) {
      throw new Error(`${arquivo} fora do formato esperado:\n${z.prettifyError(resultado.error)}`);
    }
    documentos.push(...resultado.data);
  }

  return documentos;
}
