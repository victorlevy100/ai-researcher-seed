import { defineConfig } from '@playwright/test';

// Portas fixas: o proxy do `ng serve` (proxy.conf.json) aponta /api para :3000, e o e2e precisa
// do mesmo caminho que o navegador usa em desenvolvimento, sem CORS.
const PORTA_API = 3000;
const PORTA_WEB = 4200;

export default defineConfig({
  testDir: './e2e',
  // O teste de caminho feliz é um só e os dois servidores são compartilhados: sem paralelismo.
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORTA_WEB}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],

  // Os dois servidores são os de verdade (nada de mock de HTTP). A única diferença para
  // `pnpm dev` é DEMO=true na API: o grafo roda com fixtures, sem Postgres, Vertex AI nem rede.
  webServer: [
    {
      // O @hero/api importa o agente pelo `dist`, então constrói a API e as suas dependências antes.
      command: 'pnpm --filter "@hero/api..." run build && pnpm --filter @hero/api run start',
      cwd: '../..',
      env: { DEMO: 'true', PORT: String(PORTA_API) },
      // `port` e não `url`: o /api/health consulta o Postgres e responderia erro no modo demo.
      port: PORTA_API,
      // Nunca reaproveita um servidor já aberto: um `pnpm dev` sem DEMO faria o teste usar o grafo real.
      reuseExistingServer: false,
      // O build do monorepo vem antes de a porta abrir.
      timeout: 180_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: `pnpm exec ng serve --proxy-config proxy.conf.json --port ${PORTA_WEB}`,
      url: `http://localhost:${PORTA_WEB}`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
