import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseCsvCvm } from './parse-csv.js';

const dirTemporario = mkdtempSync(path.join(tmpdir(), 'parse-csv-'));
afterAll(() => rmSync(dirTemporario, { recursive: true, force: true }));

/**
 * Monta o arquivo em ISO-8859-1 a partir de BYTES, não de uma string: em latin1 cada
 * caractere acentuado é um único byte (ç = 0xE7, ã = 0xE3, é = 0xE9, í = 0xED, ú = 0xFA).
 * Em UTF-8 esses mesmos bytes são sequências inválidas — por isso este arquivo não pode
 * ser lido como UTF-8, e é exatamente isso que o teste garante.
 */
function escreverLatin1(nome: string, partes: (string | number[])[]): string {
  const bytes = partes.flatMap((parte) =>
    typeof parte === 'string' ? [...Buffer.from(parte, 'ascii')] : parte,
  );
  const caminho = path.join(dirTemporario, nome);
  writeFileSync(caminho, Buffer.from(bytes));
  return caminho;
}

const LUCRO_PREJUIZO = [
  ...Buffer.from('Lucro/Preju', 'ascii'),
  0xed, // í
  ...Buffer.from('zo do Per', 'ascii'),
  0xed, // í
  ...Buffer.from('odo', 'ascii'),
];

describe('parseCsvCvm', () => {
  it('decodifica bytes ISO-8859-1 reais (e não UTF-8) preservando os acentos', () => {
    const caminho = escreverLatin1('acentos.csv', [
      'CD_CONTA;DS_CONTA;ORDEM_EXERC\n',
      '3.11;',
      LUCRO_PREJUIZO,
      ';',
      [0xda, 0x4c, 0x54, 0x49, 0x4d, 0x4f], // ÚLTIMO
      '\n',
      '2.03;Patrim',
      [0xf4], // ô
      'nio L',
      [0xed], // í
      'quido;PEN',
      [0xda, 0x4c, 0x54, 0x49, 0x4d, 0x4f], // PENÚLTIMO
      '\n',
    ]);

    // Prova de que a fixture é latin1 de verdade: em UTF-8 estrito ela nem decodifica.
    const bytesBrutos = Buffer.from([...Buffer.from('Preju', 'ascii'), 0xed, 0x7a, 0x6f]);
    expect(() => new TextDecoder('utf-8', { fatal: true }).decode(bytesBrutos)).toThrow();

    const linhas = parseCsvCvm(caminho);

    expect(linhas).toEqual([
      { CD_CONTA: '3.11', DS_CONTA: 'Lucro/Prejuízo do Período', ORDEM_EXERC: 'ÚLTIMO' },
      { CD_CONTA: '2.03', DS_CONTA: 'Patrimônio Líquido', ORDEM_EXERC: 'PENÚLTIMO' },
    ]);
    // Nenhum caractere de substituição (U+FFFD) — sinal clássico de decodificação errada.
    expect(JSON.stringify(linhas)).not.toContain('\uFFFD');
  });

  it('o texto lido casa com as descrições que o coletor procura por DS_CONTA', () => {
    const caminho = escreverLatin1('ds-conta.csv', ['DS_CONTA\n', LUCRO_PREJUIZO, '\n']);
    expect(parseCsvCvm(caminho)[0].DS_CONTA).toBe('Lucro/Prejuízo do Período');
  });

  it('aceita fim de linha CRLF e ignora linhas vazias', () => {
    const caminho = escreverLatin1('crlf.csv', ['A;B\r\n1;2\r\n\r\n3;4\r\n']);
    expect(parseCsvCvm(caminho)).toEqual([
      { A: '1', B: '2' },
      { A: '3', B: '4' },
    ]);
  });

  it('preenche com string vazia os campos que faltam na linha', () => {
    const caminho = escreverLatin1('curta.csv', ['A;B;C\n1;2\n']);
    expect(parseCsvCvm(caminho)).toEqual([{ A: '1', B: '2', C: '' }]);
  });

  it('mantém campos vazios no meio da linha', () => {
    const caminho = escreverLatin1('vazio.csv', ['A;B;C\n1;;3\n']);
    expect(parseCsvCvm(caminho)).toEqual([{ A: '1', B: '', C: '3' }]);
  });

  it('devolve lista vazia quando só existe o cabeçalho', () => {
    const caminho = escreverLatin1('so-header.csv', ['A;B\n']);
    expect(parseCsvCvm(caminho)).toEqual([]);
  });
});
