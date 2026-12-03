import {
  bigint,
  date,
  index,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  vector,
} from 'drizzle-orm/pg-core';

// O gemini-embedding-001 devolve 3072 dimensões por padrão; pedimos 768 explicitamente (ver seed/embeddings.ts).
export const DIMENSOES_EMBEDDING = 768;

// Uma linha por empresa e trimestre: é o mesmo documento de packages/corpus/data/documentos,
// mais o embedding do parágrafo. No banco as colunas são snake_case; no JSON do corpus, camelCase.
export const documentos = pgTable(
  'documentos',
  {
    id: serial('id').primaryKey(),

    // Metadados
    ticker: text('ticker').notNull(),
    companyName: text('company_name').notNull(),
    setor: text('setor').notNull(),
    period: text('period').notNull(), // ex.: "2T25"
    periodEnd: date('period_end', { mode: 'string' }).notNull(), // ex.: "2025-06-30"
    sourceUrl: text('source_url').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull(),

    // Indicadores, em reais (a CVM publica em milhares; a conversão acontece na normalização).
    // bigint com mode 'number': o maior valor do corpus fica na casa de 1e11, muito abaixo do
    // limite seguro do JavaScript (~9e15), então não precisa de BigInt.
    receitaLiquida: bigint('receita_liquida', { mode: 'number' }).notNull(),
    lucroBruto: bigint('lucro_bruto', { mode: 'number' }).notNull(),
    lucroLiquido: bigint('lucro_liquido', { mode: 'number' }).notNull(),
    ativoTotal: bigint('ativo_total', { mode: 'number' }).notNull(),
    patrimonioLiquido: bigint('patrimonio_liquido', { mode: 'number' }).notNull(),
    caixaOperacional: bigint('caixa_operacional', { mode: 'number' }).notNull(),

    // O parágrafo determinístico, pronto, e o vetor dele. É o parágrafo que vira embedding.
    paragraph: text('paragraph').notNull(),
    embedding: vector('embedding', { dimensions: DIMENSOES_EMBEDDING }).notNull(),
  },
  (tabela) => [
    // Uma empresa tem no máximo um documento por trimestre. Também é a chave do upsert do seed.
    uniqueIndex('documentos_ticker_period_uniq').on(tabela.ticker, tabela.period),
    // Busca por similaridade. vector_cosine_ops casa com o operador <=> (distância de cosseno).
    index('documentos_embedding_hnsw_idx').using('hnsw', tabela.embedding.op('vector_cosine_ops')),
  ],
);

// Enriquecimento vindo da busca web: um chunk de página por linha. Diferente de `documentos`,
// estas linhas expiram (expiresAt) — notícia envelhece, indicador trimestral não.
export const documentosWeb = pgTable(
  'documentos_web',
  {
    id: serial('id').primaryKey(),
    query: text('query').notNull(), // a query que levou até esta página
    title: text('title').notNull(),
    content: text('content').notNull(), // o chunk (~1000 caracteres), que é o que vira embedding
    sourceUrl: text('source_url').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    embedding: vector('embedding', { dimensions: DIMENSOES_EMBEDDING }).notNull(),
  },
  (tabela) => [
    // Para apagar os chunks antigos de uma URL antes de gravar a versão nova.
    index('documentos_web_source_url_idx').on(tabela.sourceUrl),
    index('documentos_web_embedding_hnsw_idx').using(
      'hnsw',
      tabela.embedding.op('vector_cosine_ops'),
    ),
  ],
);
