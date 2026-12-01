import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { documentos } from '../db/schema.js';
import type { DocumentoCorpus } from './documento-corpus.js';

// Insere os documentos; se (ticker, period) já existe, atualiza a linha em vez de duplicar.
// É isso que torna o seed idempotente: rodar de novo é seguro.
export async function gravarDocumentos(
  db: NodePgDatabase,
  lote: DocumentoCorpus[],
  vetores: number[][],
): Promise<void> {
  const linhas = lote.map((documento, i) => ({
    ...documento,
    fetchedAt: new Date(documento.fetchedAt),
    embedding: vetores[i]!,
  }));

  await db
    .insert(documentos)
    .values(linhas)
    .onConflictDoUpdate({
      target: [documentos.ticker, documentos.period],
      // `excluded` é a linha que tentamos inserir. Tudo, menos a chave, é atualizado.
      set: {
        companyName: sql`excluded.company_name`,
        setor: sql`excluded.setor`,
        periodEnd: sql`excluded.period_end`,
        sourceUrl: sql`excluded.source_url`,
        fetchedAt: sql`excluded.fetched_at`,
        receitaLiquida: sql`excluded.receita_liquida`,
        lucroBruto: sql`excluded.lucro_bruto`,
        lucroLiquido: sql`excluded.lucro_liquido`,
        ativoTotal: sql`excluded.ativo_total`,
        patrimonioLiquido: sql`excluded.patrimonio_liquido`,
        caixaOperacional: sql`excluded.caixa_operacional`,
        paragraph: sql`excluded.paragraph`,
        embedding: sql`excluded.embedding`,
      },
    });
}
