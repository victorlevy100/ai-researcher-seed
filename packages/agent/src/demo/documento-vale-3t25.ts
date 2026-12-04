import type { DocumentoCorpus } from '../db/retrieve-similar.js';

// Documento real da Vale no 3T25, copiado de packages/corpus/data/documentos/VALE.json e
// CONGELADO aqui. De propósito não lê o corpus: rodar `pnpm collect` de novo pode mudar
// os arquivos de lá, e a demonstração gravada precisa continuar mostrando sempre o mesmo dado.
export const DOCUMENTO_VALE_3T25: DocumentoCorpus = {
  origem: 'corpus',
  ticker: 'VALE',
  companyName: 'Vale S.A.',
  setor: 'Extração Mineral',
  period: '3T25',
  periodEnd: '2025-09-30',
  sourceUrl: 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/ITR/DADOS/itr_cia_aberta_2025.zip',
  fetchedAt: new Date('2026-08-08T02:19:40.760Z'),
  paragraph:
    'No 3T25, a Vale S.A. reportou receita líquida de R$ 56,7 bilhões, alta de 7,0% frente ao 3T24 e alta de 13,8% frente ao 2T25. O lucro líquido foi de R$ 14,7 bilhões, com margem líquida de 25,9%. O caixa gerado nas operações somou R$ 13,7 bilhões.',
  // A busca demo não calcula similaridade; 1 = vetores idênticos.
  similaridade: 1,
};
