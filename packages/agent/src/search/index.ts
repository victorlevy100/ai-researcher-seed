import { baixarHtmlDemo, makeDemoSearchProvider } from './demo.js';
import { makeGoogleCustomSearchProvider } from './google-custom-search.js';
import { makeSerperProvider } from './serper.js';
import { baixarPagina } from './pagina-web.js';
import { comResiliencia } from './resiliencia.js';
import type { SearchProvider } from './search-provider.js';

export type { SearchProvider, SearchResult } from './search-provider.js';
export { makeGoogleCustomSearchProvider } from './google-custom-search.js';
export { makeSerperProvider } from './serper.js';
export { comResiliencia, CircuitoAbertoError } from './resiliencia.js';

// Lê a variável ou falha com a mensagem dizendo exatamente qual falta.
function exigir(env: NodeJS.ProcessEnv, nome: string, provider: string): string {
  const valor = env[nome];
  if (!valor) {
    throw new Error(`${nome} não definida. O provedor de busca "${provider}" precisa dela.`);
  }
  return valor;
}

// DEMO=true troca a busca web por fixtures (gravação sem depender do Serper). É lida aqui e
// em `criarBaixarHtml`, uma vez em cada dependência; serper.ts e pagina-web.ts não sabem do modo demo.
function modoDemo(env: NodeJS.ProcessEnv): boolean {
  return env.DEMO === 'true';
}

// Escolhe o provedor pela variável SEARCH_PROVIDER (default: serper).
// Recebe o `env` por parâmetro, com process.env como padrão, para o teste não mexer no ambiente real.
export function criarSearchProvider(env: NodeJS.ProcessEnv = process.env): SearchProvider {
  if (modoDemo(env)) return makeDemoSearchProvider();

  const provider = env.SEARCH_PROVIDER || 'serper';

  switch (provider) {
    // Os provedores com rede levam retry + circuit breaker; o demo (acima) não, porque não tem rede.
    case 'serper':
      return comResiliencia(makeSerperProvider(exigir(env, 'SERPER_API_KEY', provider)));
    case 'google':
      return comResiliencia(
        makeGoogleCustomSearchProvider(
          exigir(env, 'GOOGLE_SEARCH_API_KEY', provider),
          exigir(env, 'GOOGLE_SEARCH_CX', provider),
        ),
      );
    default:
      throw new Error(`SEARCH_PROVIDER "${provider}" desconhecido. Use "serper" ou "google".`);
  }
}

// Função que o nó `webSearch` usa para baixar o HTML de cada resultado (`baixarHtml`).
export function criarBaixarHtml(
  env: NodeJS.ProcessEnv = process.env,
): (url: string) => Promise<string> {
  return modoDemo(env) ? baixarHtmlDemo : (url) => baixarPagina(url);
}
