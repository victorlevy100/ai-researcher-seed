import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { lerDocumentosDoCorpus } from './documento-corpus.js';
import { conferirEmbeddings, criarEmbeddingsVertex, dividirEmLotes } from './embeddings.js';
import { gravarDocumentos } from './gravar.js';

const TAMANHO_DO_LOTE = 10;
const DIRETORIO_DO_CORPUS = fileURLToPath(
  new URL('../../../corpus/data/documentos/', import.meta.url),
);

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL não definida. Copie .env.example para .env.');
  }

  // Lê só os JSONs versionados: o seed roda offline, nunca acessa a CVM.
  const documentos = await lerDocumentosDoCorpus(DIRETORIO_DO_CORPUS);
  console.log(`${documentos.length} documentos lidos e validados.`);

  // Aqui é o ponto de troca do modo DEMO: um gerador fake no lugar do Vertex.
  const gerarEmbeddings = criarEmbeddingsVertex();

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);

  try {
    const lotes = dividirEmLotes(documentos, TAMANHO_DO_LOTE);
    for (const [i, lote] of lotes.entries()) {
      const paragrafos = lote.map((documento) => documento.paragraph);
      const vetores = await gerarEmbeddings(paragrafos);
      conferirEmbeddings(paragrafos, vetores);
      await gravarDocumentos(db, lote, vetores);
      console.log(`Lote ${i + 1}/${lotes.length} gravado (${lote.length} documentos).`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
