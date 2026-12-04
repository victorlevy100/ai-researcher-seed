// Atrás do Firebase Hosting e do Cloud Run, o socket que o Fastify vê é o do proxy do Google, não o
// do usuário. Sem `trustProxy`, `request.ip` é sempre o do proxy e o rate limit (que conta por IP)
// colocaria todos os usuários no mesmo balde. Com ele, o Fastify lê o IP real do X-Forwarded-For.
//
// O valor é um NÚMERO DE SALTOS confiáveis, não `true`: com `true` o Fastify confiaria em qualquer
// entrada do X-Forwarded-For, inclusive uma que o próprio cliente forjou para escapar do limite.
// Contando só os saltos conhecidos, as entradas à esquerda (forjáveis) são ignoradas.
//
// Padrão 2: Firebase Hosting -> Cloud Run (o rewrite de /api/** do firebase.json). Se a API for chamada
// direto na URL do Cloud Run, o certo é 1; se rodar sem proxy (pnpm dev), 0/false.
const SALTOS_PADRAO = 2;

// TRUST_PROXY: "false" ou "0" desliga; inteiro positivo é o número de saltos; "true" confia em todos
// (só use se a API só for alcançável por um proxy que sobrescreve o X-Forwarded-For).
// Lido a cada build(), não no import, como as opções do rate limit.
export function lerTrustProxy(env: NodeJS.ProcessEnv = process.env): boolean | number {
  const bruto = env.TRUST_PROXY?.trim().toLowerCase();
  if (!bruto) return SALTOS_PADRAO;
  if (bruto === 'false' || bruto === '0') return false;
  if (bruto === 'true') return true;

  const saltos = Number(bruto);
  if (!Number.isInteger(saltos) || saltos < 0) {
    console.warn(`TRUST_PROXY inválida ("${env.TRUST_PROXY}"): usando ${SALTOS_PADRAO}`);
    return SALTOS_PADRAO;
  }
  return saltos;
}
