import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { lerDocumentosDoCorpus } from './documento-corpus.js';

describe('lerDocumentosDoCorpus', () => {
  it('lê e valida os 80 documentos versionados (20 empresas × 4 trimestres)', async () => {
    const diretorio = fileURLToPath(new URL('../../../corpus/data/documentos/', import.meta.url));
    const documentos = await lerDocumentosDoCorpus(diretorio);
    expect(documentos).toHaveLength(80);
  });

  it('rejeita arquivo fora do formato, dizendo qual arquivo e qual campo', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'corpus-'));
    await writeFile(join(diretorio, 'XXXX3.json'), JSON.stringify([{ ticker: 'XXXX3' }]));
    await expect(lerDocumentosDoCorpus(diretorio)).rejects.toThrow(/XXXX3\.json.*companyName/s);
  });
});
