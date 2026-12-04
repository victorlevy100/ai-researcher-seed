import { Injectable } from '@angular/core';
import type { ChatEvent, GraphEvent } from '@hero/contracts';

@Injectable({ providedIn: 'root' })
export class ChatService {
  /**
   * Envia a pergunta e devolve os eventos do grafo à medida que chegam.
   * Usa `fetch` e não `HttpClient`, porque o HttpClient só entrega a resposta depois de completa.
   */
  async *ask(question: string): AsyncGenerator<GraphEvent> {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });

    // Corpo inválido volta como 400 (problem+json) antes de o stream começar.
    if (!response.ok || !response.body) {
      throw new Error(`Falha ao consultar /api/chat (HTTP ${response.status}).`);
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += value;

        // Um frame termina em linha em branco; o que sobrar fica no buffer até chegar o resto.
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const evento = this.lerFrame(frame);
          if (!evento) continue;
          if (evento.type === 'error') throw new Error(evento.message);
          yield evento;
        }
      }
    } finally {
      // Libera a conexão se o consumidor parar de iterar no meio ou se lançarmos o erro acima.
      await reader.cancel();
    }
  }

  // Um frame é `event: <tipo>\ndata: <json>`. O JSON já traz `type`, então só a linha `data:` importa.
  private lerFrame(frame: string): ChatEvent | null {
    const linhaData = frame.split('\n').find((linha) => linha.startsWith('data: '));
    if (!linhaData) return null;

    return JSON.parse(linhaData.slice('data: '.length)) as ChatEvent;
  }
}
