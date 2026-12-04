import { afterEach, describe, expect, it, vi } from 'vitest';

// O módulo guarda o provider em uma variável de módulo; `vi.resetModules` dá um módulo limpo a cada teste.
async function carregar() {
  vi.resetModules();
  return import('./tracing.js');
}

describe('tracing do Langfuse', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sem chaves não registra nada: callbacks vazios e nenhum erro', async () => {
    const { iniciarTracing, criarLangfuseCallbacks, enviarSpansPendentes } = await carregar();

    iniciarTracing({});

    expect(criarLangfuseCallbacks()).toEqual([]);
    expect(() => enviarSpansPendentes()).not.toThrow();
  });

  it('com só uma das chaves continua desligado', async () => {
    const { iniciarTracing, criarLangfuseCallbacks } = await carregar();

    iniciarTracing({ LANGFUSE_PUBLIC_KEY: 'pk-lf-teste' });

    expect(criarLangfuseCallbacks()).toEqual([]);
  });

  it('com as duas chaves devolve um handler novo a cada chamada', async () => {
    const { iniciarTracing, criarLangfuseCallbacks } = await carregar();

    iniciarTracing({
      LANGFUSE_PUBLIC_KEY: 'pk-lf-teste',
      LANGFUSE_SECRET_KEY: 'sk-lf-teste',
      LANGFUSE_BASE_URL: 'http://localhost:9',
    });

    const [primeiro] = criarLangfuseCallbacks();
    const [segundo] = criarLangfuseCallbacks();
    expect(primeiro).toBeDefined();
    expect(segundo).not.toBe(primeiro);
  });
});
