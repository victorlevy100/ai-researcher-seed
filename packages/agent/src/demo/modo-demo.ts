// DEMO=true troca todas as dependências externas do grafo (embeddings, banco, LLMs e busca web)
// por fixtures, para gravar sem rede e sem custo. Só o texto exato "true" liga o modo.
// Recebe o `env` por parâmetro, com process.env como padrão, para o teste não mexer no ambiente real.
export function modoDemo(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.DEMO === 'true';
}
