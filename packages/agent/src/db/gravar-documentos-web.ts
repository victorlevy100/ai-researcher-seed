import { inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { documentosWeb } from './schema.js';

// Uma linha de documentos_web, antes de receber id.
export type NovoDocumentoWeb = typeof documentosWeb.$inferInsert;

// Assinatura que o nó `webSearch` espera. Quem monta o grafo fecha o `db` aqui:
//   const gravar: GravarDocumentosWeb = (linhas) => gravarDocumentosWeb(db, linhas);
export type GravarDocumentosWeb = (linhas: NovoDocumentoWeb[]) => Promise<void>;

// Grava os chunks. Antes, apaga os chunks já guardados das mesmas URLs: buscar a mesma
// página de novo substitui a versão antiga em vez de duplicar (duplicata ocuparia vagas do top-k).
// Os dois passos rodam numa transação, para uma falha no insert não deixar a URL sem chunk nenhum.
export async function gravarDocumentosWeb(
  db: NodePgDatabase,
  linhas: NovoDocumentoWeb[],
): Promise<void> {
  if (linhas.length === 0) return;

  const urls = [...new Set(linhas.map((linha) => linha.sourceUrl))];
  await db.transaction(async (tx) => {
    await tx.delete(documentosWeb).where(inArray(documentosWeb.sourceUrl, urls));
    await tx.insert(documentosWeb).values(linhas);
  });
}
