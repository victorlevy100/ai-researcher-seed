import { Injectable, signal } from '@angular/core';
import type { GraphEvent } from '@hero/contracts';

// Espelha `MAX_ITERATIONS` de packages/agent/src/graph.ts: o máximo de passadas por `grade`.
// Não importamos @hero/agent aqui porque ele carrega LangGraph, Vertex AI e Postgres, que são
// dependências de servidor e não pertencem ao bundle do navegador. Se o limite mudar lá, mude aqui.
export const MAX_ITERATIONS = 2;

export type StepName = GraphEvent['type'];

export type Step = {
  name: StepName;
  // `running`: é a etapa que o grafo está executando agora (prevista, o evento dela ainda não chegou).
  status: 'running' | 'done';
  // Instante (Date.now) em que a etapa passou a ser a que está rodando.
  startedAt: number;
  // Preenchida quando o evento da etapa chega: tempo entre `startedAt` e o evento.
  durationMs?: number;
};

@Injectable({ providedIn: 'root' })
export class GraphStore {
  private readonly _steps = signal<Step[]>([]);
  readonly steps = this._steps.asReadonly();

  // Quantas vezes o `grade` já rodou nesta pergunta. O `iterations` do evento `grade` não serve
  // para isso: o nó devolve sempre 1 (o reducer do grafo é que soma), então contamos aqui.
  private gradeExecutados = 0;

  // Nova pergunta: o grafo sempre começa em `retrieve`, então ele já nasce em execução.
  start(): void {
    this.gradeExecutados = 0;
    this._steps.set([{ name: 'retrieve', status: 'running', startedAt: Date.now() }]);
  }

  // Um evento significa que a etapa em execução terminou: marca a última como concluída
  // e acrescenta a próxima, prevista pelas mesmas regras das arestas do grafo.
  apply(event: GraphEvent): void {
    if (event.type === 'grade') this.gradeExecutados++;

    const proxima = this.preverProxima(event);
    const agora = Date.now();

    this._steps.update((atuais) => {
      const concluidas = atuais.map((step, i) =>
        i === atuais.length - 1
          ? { ...step, status: 'done' as const, durationMs: agora - step.startedAt }
          : step,
      );
      return proxima
        ? [...concluidas, { name: proxima, status: 'running' as const, startedAt: agora }]
        : concluidas;
    });
  }

  // Espelha as arestas de packages/agent/src/graph.ts (e o `answer`, que roda depois do grafo).
  private preverProxima(event: GraphEvent): StepName | null {
    switch (event.type) {
      case 'retrieve':
        return 'grade';
      case 'webSearch':
        return 'retrieve';
      case 'grade':
        if (event.sufficient) return 'answer';
        // Estourar o limite não é erro: o grafo segue para a resposta com o contexto que tem.
        if (this.gradeExecutados >= MAX_ITERATIONS) return 'answer';
        return 'webSearch';
      case 'answer':
        return null;
    }
  }
}
