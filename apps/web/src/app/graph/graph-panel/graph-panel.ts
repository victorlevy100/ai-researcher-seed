import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GraphStore, type Step, type StepName } from '../../state/graph-store';

// O nome do nó vem do contrato (`retrieve`, `grade`, ...); o rótulo humano é só da interface.
const ROTULOS: Record<StepName, string> = {
  retrieve: 'Retrieve',
  grade: 'Grade',
  webSearch: 'Search',
  answer: 'Answer',
};

const DESCRICOES: Record<StepName, { running: string; done: string }> = {
  retrieve: { running: 'Buscando no pgvector…', done: 'Trechos recuperados da base local' },
  grade: { running: 'Avaliando se o contexto basta…', done: 'Contexto avaliado' },
  webSearch: { running: 'Buscando na web…', done: 'Resultados da web incorporados' },
  answer: { running: 'Redigindo a resposta com citações…', done: 'Resposta gerada' },
};

// 850 → "850 ms"; 1234 → "1,2 s" (vírgula decimal, como no resto da interface).
export function formatarDuracao(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
}

/** Timeline vertical com as etapas do grafo, em tempo real. Só lê o `GraphStore`. */
@Component({
  selector: 'app-graph-panel',
  templateUrl: './graph-panel.html',
  styleUrl: './graph-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphPanel {
  private readonly graph = inject(GraphStore);

  protected readonly etapas = computed(() =>
    this.graph.steps().map((step: Step) => ({
      ...step,
      rotulo: ROTULOS[step.name],
      descricao: DESCRICOES[step.name][step.status],
      duracao: step.durationMs === undefined ? null : formatarDuracao(step.durationMs),
    })),
  );

  // O banner explica um comportamento do agente: aparece assim que a busca web é acionada
  // e fica até a próxima pergunta.
  protected readonly usouWebSearch = computed(() =>
    this.graph.steps().some((step) => step.name === 'webSearch'),
  );
}
