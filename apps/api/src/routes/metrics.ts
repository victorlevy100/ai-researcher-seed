import type { FastifyPluginAsync } from 'fastify';

// O mínimo que a rota precisa de um registry de métricas: o Content-Type do formato de exposição e
// o texto das métricas. O `Registry` do prom-client satisfaz isto estruturalmente, e é por isso que
// a API não importa o prom-client: quem monta o app (`index.ts`) entrega o registry, e os testes
// entregam um objeto com estas duas propriedades.
export interface MetricsRegistry {
  readonly contentType: string;
  metrics(): Promise<string>;
}

export interface MetricsRouteOptions {
  registry: MetricsRegistry;
}

const metricsRoute: FastifyPluginAsync<MetricsRouteOptions> = async (app, { registry }) => {
  // Formato de exposição do Prometheus (texto). O Prometheus/Grafana Alloy faz scrape deste endpoint.
  app.get('/metrics', async (_request, reply) => {
    return reply.header('Content-Type', registry.contentType).send(await registry.metrics());
  });
};

export default metricsRoute;
