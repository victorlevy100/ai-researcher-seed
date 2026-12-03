import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Empresa, LinhaCvm } from '../types.js';
import { nomeArquivoCsv, type TipoDocumento } from './cvm-urls.js';

// Sem rede: o download é substituído por diretórios temporários com CSVs montados no teste.
const diretorios = vi.hoisted(() => new Map<string, string>());

vi.mock('./fetch-cvm.js', () => {
  class ArquivoCvmNaoEncontradoError extends Error {}
  return {
    ArquivoCvmNaoEncontradoError,
    baixarEDescompactar: async (tipo: string, ano: number) => {
      const dir = diretorios.get(`${tipo}_${ano}`);
      if (!dir) throw new ArquivoCvmNaoEncontradoError(`${tipo} ${ano} não publicado`);
      return dir;
    },
  };
});

const {
  agruparPorEmpresa,
  buscarConta,
  buscarContaPorDescricao,
  candidatosTrimestres,
  coletarUltimosTrimestres,
  demonstrativosDaEmpresa,
  demonstrativosVazios,
  escolherMaiorVersao,
  inicioTrimestreIso,
  periodEndIso,
  periodoLabel,
  subtrairValorConta,
  valorConta,
} = await import('./select-quarters.js');

function linha(parcial: Partial<LinhaCvm>): LinhaCvm {
  return {
    CD_CVM: '000001',
    CD_CONTA: '3.01',
    DS_CONTA: 'Receita',
    ST_CONTA_FIXA: 'S',
    DT_REFER: '2025-09-30',
    DT_INI_EXERC: '2025-07-01',
    ORDEM_EXERC: 'ÚLTIMO',
    ESCALA_MOEDA: 'MIL',
    VERSAO: '1',
    VL_CONTA: '0',
    ...parcial,
  };
}

describe('datas', () => {
  it('periodEndIso devolve o último dia do mês, incluindo fevereiro de ano bissexto', () => {
    expect(periodEndIso(2024, 2)).toBe('2024-02-29'); // bissexto
    expect(periodEndIso(2025, 2)).toBe('2025-02-28');
    expect(periodEndIso(2100, 2)).toBe('2100-02-28'); // divisível por 100, não por 400
    expect(periodEndIso(2000, 2)).toBe('2000-02-29'); // divisível por 400
    expect(periodEndIso(2025, 3)).toBe('2025-03-31');
    expect(periodEndIso(2025, 6)).toBe('2025-06-30');
    expect(periodEndIso(2025, 9)).toBe('2025-09-30');
    expect(periodEndIso(2025, 12)).toBe('2025-12-31');
  });

  it('inicioTrimestreIso devolve o primeiro dia do trimestre', () => {
    expect(inicioTrimestreIso(2025, 3)).toBe('2025-01-01');
    expect(inicioTrimestreIso(2025, 6)).toBe('2025-04-01');
    expect(inicioTrimestreIso(2025, 9)).toBe('2025-07-01');
    expect(inicioTrimestreIso(2025, 12)).toBe('2025-10-01');
  });

  it('periodoLabel usa número do trimestre e ano com 2 dígitos', () => {
    expect(periodoLabel(3, 2025)).toBe('1T25');
    expect(periodoLabel(6, 2025)).toBe('2T25');
    expect(periodoLabel(9, 2025)).toBe('3T25');
    expect(periodoLabel(12, 2025)).toBe('4T25');
    expect(periodoLabel(12, 2009)).toBe('4T09');
  });
});

describe('candidatosTrimestres', () => {
  it('começa no trimestre corrente e recua, virando o ano em 1T → 4T anterior', () => {
    const candidatos = candidatosTrimestres(new Date(Date.UTC(2025, 1, 10)), 4); // fev/2025
    expect(candidatos).toEqual([
      { ano: 2025, mes: 3 },
      { ano: 2024, mes: 12 },
      { ano: 2024, mes: 9 },
      { ano: 2024, mes: 6 },
    ]);
  });

  it('mês que fecha o trimestre pertence a ele (dezembro → 4T, março → 1T)', () => {
    expect(candidatosTrimestres(new Date(Date.UTC(2025, 11, 31)), 1)).toEqual([
      { ano: 2025, mes: 12 },
    ]);
    expect(candidatosTrimestres(new Date(Date.UTC(2025, 2, 31)), 1)).toEqual([
      { ano: 2025, mes: 3 },
    ]);
    expect(candidatosTrimestres(new Date(Date.UTC(2025, 3, 1)), 1)).toEqual([
      { ano: 2025, mes: 6 },
    ]);
  });
});

describe('escolherMaiorVersao', () => {
  it('escolhe a versão retificada mais alta, independente da ordem', () => {
    const v1 = linha({ VERSAO: '1', VL_CONTA: '100' });
    const v3 = linha({ VERSAO: '3', VL_CONTA: '300' });
    const v2 = linha({ VERSAO: '2', VL_CONTA: '200' });
    expect(escolherMaiorVersao([v1, v3, v2])).toBe(v3);
  });

  it('compara numericamente, não como texto (10 > 9)', () => {
    const v9 = linha({ VERSAO: '9' });
    const v10 = linha({ VERSAO: '10' });
    expect(escolherMaiorVersao([v9, v10])).toBe(v10);
  });

  it('devolve undefined para lista vazia', () => {
    expect(escolherMaiorVersao([])).toBeUndefined();
  });
});

describe('buscarConta', () => {
  const linhas = [
    linha({ VL_CONTA: '10', VERSAO: '1' }),
    linha({ VL_CONTA: '11', VERSAO: '2' }), // retificação
    linha({ CD_CONTA: '3.03', VL_CONTA: '99' }),
    linha({ ORDEM_EXERC: 'PENÚLTIMO', VL_CONTA: '5' }),
    linha({ DT_INI_EXERC: '2025-01-01', VL_CONTA: '30' }), // acumulado do ano (YTD)
  ];

  it('filtra por conta, data, ordem e início do exercício, e pega a maior versão', () => {
    const achada = buscarConta(linhas, '3.01', '2025-09-30', 'ÚLTIMO', '2025-07-01');
    expect(achada?.VL_CONTA).toBe('11');
  });

  it('o início do exercício separa o trimestre isolado do acumulado do ano', () => {
    expect(buscarConta(linhas, '3.01', '2025-09-30', 'ÚLTIMO', '2025-01-01')?.VL_CONTA).toBe('30');
  });

  it('seleciona a linha PENÚLTIMO quando pedida', () => {
    expect(buscarConta(linhas, '3.01', '2025-09-30', 'PENÚLTIMO')?.VL_CONTA).toBe('5');
  });

  it('sem dtIniExerc, não filtra por início (balanço patrimonial não tem trimestre)', () => {
    expect(buscarConta(linhas, '3.01', '2025-09-30', 'ÚLTIMO')).toBeDefined();
  });

  it('devolve undefined quando nada casa', () => {
    expect(buscarConta(linhas, '9.99', '2025-09-30', 'ÚLTIMO')).toBeUndefined();
    expect(buscarConta(linhas, '3.01', '2024-09-30', 'ÚLTIMO')).toBeUndefined();
  });
});

describe('buscarContaPorDescricao', () => {
  const descricoes = ['Lucro/Prejuízo do Período', 'Lucro ou Prejuízo do Período'];

  it('acha o lucro líquido em posições diferentes conforme o setor (Itaú 3.09 vs Bradesco 3.11)', () => {
    const itau = [
      linha({ CD_CONTA: '3.09', DS_CONTA: 'Lucro/Prejuízo do Período', VL_CONTA: '1' }),
    ];
    const bradesco = [
      linha({ CD_CONTA: '3.11', DS_CONTA: 'Lucro/Prejuízo do Período', VL_CONTA: '2' }),
    ];
    expect(buscarContaPorDescricao(itau, descricoes, '2025-09-30', 'ÚLTIMO')?.VL_CONTA).toBe('1');
    expect(buscarContaPorDescricao(bradesco, descricoes, '2025-09-30', 'ÚLTIMO')?.VL_CONTA).toBe(
      '2',
    );
  });

  it('ignora linhas que não são conta fixa (ST_CONTA_FIXA diferente de S)', () => {
    const linhas = [
      linha({ DS_CONTA: 'Lucro/Prejuízo do Período', ST_CONTA_FIXA: 'N', VL_CONTA: '7' }),
    ];
    expect(buscarContaPorDescricao(linhas, descricoes, '2025-09-30', 'ÚLTIMO')).toBeUndefined();
  });

  it('com várias linhas de mesmo nome, fica com a de código mais raso (linha-resumo)', () => {
    const linhas = [
      linha({ CD_CONTA: '3.11.01', DS_CONTA: 'Lucro/Prejuízo do Período', VL_CONTA: '1' }),
      linha({ CD_CONTA: '3.11', DS_CONTA: 'Lucro/Prejuízo do Período', VL_CONTA: '2' }),
      linha({ CD_CONTA: '3.11.01.01', DS_CONTA: 'Lucro/Prejuízo do Período', VL_CONTA: '3' }),
    ];
    expect(buscarContaPorDescricao(linhas, descricoes, '2025-09-30', 'ÚLTIMO')?.VL_CONTA).toBe('2');
  });

  it('entre linhas de mesma profundidade, vale a maior versão', () => {
    const linhas = [
      linha({
        CD_CONTA: '3.11',
        DS_CONTA: 'Lucro/Prejuízo do Período',
        VERSAO: '1',
        VL_CONTA: '1',
      }),
      linha({
        CD_CONTA: '3.11',
        DS_CONTA: 'Lucro/Prejuízo do Período',
        VERSAO: '2',
        VL_CONTA: '2',
      }),
    ];
    expect(buscarContaPorDescricao(linhas, descricoes, '2025-09-30', 'ÚLTIMO')?.VL_CONTA).toBe('2');
  });

  it('descrição fora da lista de aceitas não casa', () => {
    const linhas = [linha({ DS_CONTA: 'Outra coisa' })];
    expect(buscarContaPorDescricao(linhas, descricoes, '2025-09-30', 'ÚLTIMO')).toBeUndefined();
  });
});

describe('valorConta e subtrairValorConta', () => {
  it('valorConta lê ESCALA_MOEDA; qualquer valor desconhecido vira MIL', () => {
    expect(valorConta(linha({ VL_CONTA: '1500', ESCALA_MOEDA: 'MIL' }))).toEqual({
      valor: 1500,
      escalaMoeda: 'MIL',
    });
    expect(valorConta(linha({ VL_CONTA: '1500', ESCALA_MOEDA: 'UNIDADE' }))).toEqual({
      valor: 1500,
      escalaMoeda: 'UNIDADE',
    });
    expect(valorConta(linha({ ESCALA_MOEDA: '' })).escalaMoeda).toBe('MIL');
  });

  it('subtrai sem converter escala (YTD anual − YTD do 3T = 4T)', () => {
    expect(
      subtrairValorConta({ valor: 1000, escalaMoeda: 'MIL' }, { valor: 700, escalaMoeda: 'MIL' }),
    ).toEqual({ valor: 300, escalaMoeda: 'MIL' });
  });

  it('pode dar negativo (prejuízo no trimestre)', () => {
    expect(
      subtrairValorConta({ valor: 50, escalaMoeda: 'MIL' }, { valor: 80, escalaMoeda: 'MIL' })
        .valor,
    ).toBe(-30);
  });

  it('recusa subtrair escalas diferentes', () => {
    expect(() =>
      subtrairValorConta({ valor: 1, escalaMoeda: 'MIL' }, { valor: 1, escalaMoeda: 'UNIDADE' }),
    ).toThrow(/ESCALA_MOEDA divergente/);
  });
});

describe('demonstrativosDaEmpresa', () => {
  it('usa o consolidado quando existe', () => {
    const ano = demonstrativosVazios();
    ano.dreCon = agruparPorEmpresa([linha({ CD_CVM: '1', VL_CONTA: 'con' })]);
    ano.dreInd = agruparPorEmpresa([linha({ CD_CVM: '1', VL_CONTA: 'ind' })]);
    ano.bpaCon = agruparPorEmpresa([linha({ CD_CVM: '1', VL_CONTA: 'bpa-con' })]);
    ano.bpaInd = agruparPorEmpresa([linha({ CD_CVM: '1', VL_CONTA: 'bpa-ind' })]);

    const resultado = demonstrativosDaEmpresa(ano, '1');
    expect(resultado?.dre[0].VL_CONTA).toBe('con');
    expect(resultado?.bpa[0].VL_CONTA).toBe('bpa-con');
  });

  it('cai para o individual quando não há consolidado, nas quatro demonstrações juntas', () => {
    const ano = demonstrativosVazios();
    ano.dreInd = agruparPorEmpresa([linha({ CD_CVM: '1', VL_CONTA: 'ind' })]);
    ano.bpaInd = agruparPorEmpresa([linha({ CD_CVM: '1', VL_CONTA: 'bpa-ind' })]);
    ano.bppInd = agruparPorEmpresa([linha({ CD_CVM: '1', VL_CONTA: 'bpp-ind' })]);
    ano.dfcInd = agruparPorEmpresa([linha({ CD_CVM: '1', VL_CONTA: 'dfc-ind' })]);
    // Um BPA consolidado solto não pode contaminar o individual escolhido.
    ano.bpaCon = agruparPorEmpresa([linha({ CD_CVM: '1', VL_CONTA: 'bpa-con' })]);

    const resultado = demonstrativosDaEmpresa(ano, '1');
    expect(resultado?.dre[0].VL_CONTA).toBe('ind');
    expect(resultado?.bpa[0].VL_CONTA).toBe('bpa-ind');
    expect(resultado?.bpp[0].VL_CONTA).toBe('bpp-ind');
    expect(resultado?.dfc[0].VL_CONTA).toBe('dfc-ind');
  });

  it('devolve undefined quando a empresa não tem DRE nenhuma', () => {
    expect(demonstrativosDaEmpresa(demonstrativosVazios(), '1')).toBeUndefined();
  });
});

describe('agruparPorEmpresa', () => {
  it('agrupa as linhas por CD_CVM', () => {
    const mapa = agruparPorEmpresa([
      linha({ CD_CVM: 'A' }),
      linha({ CD_CVM: 'B' }),
      linha({ CD_CVM: 'A' }),
    ]);
    expect(mapa.get('A')).toHaveLength(2);
    expect(mapa.get('B')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Integração do 4º trimestre: CSVs reais em latin1 em disco, download substituído.
// ---------------------------------------------------------------------------

const CABECALHO =
  'CD_CVM;CD_CONTA;DS_CONTA;ST_CONTA_FIXA;DT_REFER;DT_INI_EXERC;ORDEM_EXERC;ESCALA_MOEDA;VERSAO;VL_CONTA';

type Demonstrativo = 'BPA' | 'BPP' | 'DRE' | 'DFC_MI';

/** Uma conta: [cdCvm, cdConta, descrição, dtRefer, dtIni, versão, valor]. */
function csvLatin1(contas: LinhaCvm[]): Buffer {
  const corpo = contas.map((c) =>
    [
      c.CD_CVM,
      c.CD_CONTA,
      c.DS_CONTA,
      c.ST_CONTA_FIXA,
      c.DT_REFER,
      c.DT_INI_EXERC,
      c.ORDEM_EXERC,
      c.ESCALA_MOEDA,
      c.VERSAO,
      c.VL_CONTA,
    ].join(';'),
  );
  return Buffer.from([CABECALHO, ...corpo].join('\n') + '\n', 'latin1');
}

function criarZipFalso(
  raiz: string,
  tipo: TipoDocumento,
  ano: number,
  variante: 'con' | 'ind',
  porDemonstrativo: Partial<Record<Demonstrativo, LinhaCvm[]>>,
): void {
  const dir = path.join(raiz, `${tipo}_${ano}`);
  mkdirSync(dir, { recursive: true });
  diretorios.set(`${tipo}_${ano}`, dir);
  for (const demo of ['BPA', 'BPP', 'DRE', 'DFC_MI'] as const) {
    const arquivo = nomeArquivoCsv(tipo, `${demo}_${variante}`, ano);
    writeFileSync(path.join(dir, arquivo), csvLatin1(porDemonstrativo[demo] ?? []));
  }
}

const ANO = 2024; // bissexto de propósito
const empresaConsolidada: Empresa = {
  ticker: 'AAAA',
  razaoSocial: 'Empresa A',
  cdCvm: '000001',
  setor: 'Indústria',
};
const empresaSoIndividual: Empresa = {
  ticker: 'BBBB',
  razaoSocial: 'Empresa B',
  cdCvm: '000002',
  setor: 'Varejo',
};
const empresaSemDfp: Empresa = {
  ticker: 'CCCC',
  razaoSocial: 'Empresa C',
  cdCvm: '000003',
  setor: 'Energia',
};

function contasAno(
  cdCvm: string,
  tipo: 'DFP' | 'ITR',
  v: {
    receita: number;
    bruto: number;
    lucro: number;
    caixa: number;
    ativo?: number;
    pl?: number;
    receitaV1?: number; // se informada, gera versão 1 antiga e a `receita` vira versão 2
  },
): Partial<Record<Demonstrativo, LinhaCvm[]>> {
  const dtRefer = tipo === 'DFP' ? `${ANO}-12-31` : `${ANO}-09-30`;
  const ini = `${ANO}-01-01`;
  const base = { CD_CVM: cdCvm, DT_REFER: dtRefer, DT_INI_EXERC: ini };
  const dre: LinhaCvm[] = [
    linha({
      ...base,
      CD_CONTA: '3.01',
      VL_CONTA: String(v.receita),
      VERSAO: v.receitaV1 ? '2' : '1',
    }),
    linha({ ...base, CD_CONTA: '3.03', DS_CONTA: 'Resultado Bruto', VL_CONTA: String(v.bruto) }),
    linha({
      ...base,
      CD_CONTA: '3.11',
      DS_CONTA: 'Lucro/Prejuízo Consolidado do Período',
      VL_CONTA: String(v.lucro),
    }),
  ];
  if (v.receitaV1 !== undefined) {
    dre.push(linha({ ...base, CD_CONTA: '3.01', VL_CONTA: String(v.receitaV1), VERSAO: '1' }));
  }
  return {
    DRE: dre,
    DFC_MI: [
      linha({
        ...base,
        CD_CONTA: '6.01',
        DS_CONTA: 'Caixa Operacional',
        VL_CONTA: String(v.caixa),
      }),
    ],
    BPA: [
      linha({
        CD_CVM: cdCvm,
        DT_REFER: dtRefer,
        DT_INI_EXERC: '',
        CD_CONTA: '1',
        DS_CONTA: 'Ativo Total',
        VL_CONTA: String(v.ativo ?? 0),
      }),
    ],
    BPP: [
      linha({
        CD_CVM: cdCvm,
        DT_REFER: dtRefer,
        DT_INI_EXERC: '',
        CD_CONTA: '2.03',
        DS_CONTA: 'Patrimônio Líquido Consolidado',
        VL_CONTA: String(v.pl ?? 0),
      }),
    ],
  };
}

function juntar(
  ...partes: Partial<Record<Demonstrativo, LinhaCvm[]>>[]
): Partial<Record<Demonstrativo, LinhaCvm[]>> {
  const resultado: Partial<Record<Demonstrativo, LinhaCvm[]>> = {};
  for (const parte of partes) {
    for (const demo of Object.keys(parte) as Demonstrativo[]) {
      resultado[demo] = [...(resultado[demo] ?? []), ...(parte[demo] ?? [])];
    }
  }
  return resultado;
}

describe('coletarUltimosTrimestres — 4º trimestre (DFP anual − ITR acumulado até 3T)', () => {
  const raiz = mkdtempSync(path.join(tmpdir(), 'select-quarters-'));
  afterAll(() => rmSync(raiz, { recursive: true, force: true }));

  beforeAll(() => {
    // Empresa A (consolidada) e C (só no ITR, sem DFP) → arquivos consolidados.
    // Empresa B só publica individual → arquivos individuais.
    const dfpCon = juntar(
      // Receita anual retificada: v1 = 900 (errada), v2 = 1000 (vale).
      contasAno('000001', 'DFP', {
        receita: 1000,
        receitaV1: 900,
        bruto: 400,
        lucro: 100,
        caixa: 300,
        ativo: 5000,
        pl: 2000,
      }),
    );
    const itrCon = juntar(
      contasAno('000001', 'ITR', { receita: 700, bruto: 280, lucro: 70, caixa: 200 }),
      contasAno('000003', 'ITR', { receita: 10, bruto: 4, lucro: 1, caixa: 2 }),
    );
    const dfpInd = contasAno('000002', 'DFP', {
      receita: 500,
      bruto: 200,
      lucro: -20, // prejuízo no ano
      caixa: 90,
      ativo: 3000,
      pl: 1000,
    });
    const itrInd = contasAno('000002', 'ITR', { receita: 380, bruto: 150, lucro: 10, caixa: 60 });

    criarZipFalso(raiz, 'DFP', ANO, 'con', dfpCon);
    criarZipFalso(raiz, 'DFP', ANO, 'ind', dfpInd);
    criarZipFalso(raiz, 'ITR', ANO, 'con', itrCon);
    criarZipFalso(raiz, 'ITR', ANO, 'ind', itrInd);
  });

  async function coletar4T(empresas: Empresa[] = [empresaConsolidada, empresaSoIndividual]) {
    // 20/dez/2024 → candidato único: 4T24. Ano 2025 nunca é pedido.
    return coletarUltimosTrimestres(empresas, {
      hoje: new Date(Date.UTC(ANO, 11, 20)),
      quantidadeTrimestres: 1,
      candidatosMax: 1,
    });
  }

  it('calcula o 4T como anual − acumulado do 3T, usando a versão retificada', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const periodos = await coletar4T();
    const a = periodos.find((p) => p.empresa.ticker === 'AAAA');

    expect(a?.period).toBe('4T24');
    expect(a?.periodEnd).toBe('2024-12-31');
    expect(a?.indicadores.receitaLiquida).toEqual({ valor: 300, escalaMoeda: 'MIL' }); // 1000 − 700
    expect(a?.indicadores.lucroBruto.valor).toBe(120); // 400 − 280
    expect(a?.indicadores.lucroLiquido.valor).toBe(30); // 100 − 70
    expect(a?.indicadores.caixaOperacional.valor).toBe(100); // 300 − 200
    // Balanço não é acumulado: vale o saldo do fim do ano, sem subtração.
    expect(a?.indicadores.ativoTotal.valor).toBe(5000);
    expect(a?.indicadores.patrimonioLiquido.valor).toBe(2000);
    expect(a?.receitaMesmoTrimestreAnoAnterior).toBeUndefined();
    expect(a?.sourceUrl).toContain('dfp_cia_aberta_2024.zip');
  });

  it('empresa que só publica individual é coletada pelas demonstrações _ind (e aceita prejuízo)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const periodos = await coletar4T();
    const b = periodos.find((p) => p.empresa.ticker === 'BBBB');

    expect(b?.indicadores.receitaLiquida.valor).toBe(120); // 500 − 380
    expect(b?.indicadores.lucroLiquido.valor).toBe(-30); // −20 − 10
    expect(b?.indicadores.caixaOperacional.valor).toBe(30); // 90 − 60
  });

  it('descarta o trimestre inteiro quando a cobertura fica abaixo de 75% (2 de 3 empresas)', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const periodos = await coletar4T([empresaConsolidada, empresaSoIndividual, empresaSemDfp]);

    expect(periodos).toEqual([]);
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('4T24 ignorado'));
  });
});
