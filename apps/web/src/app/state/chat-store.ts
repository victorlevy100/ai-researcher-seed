import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { ChatService } from '../api/chat.service';
import { GraphStore } from './graph-store';
import { tokenize } from './tokenize';

// Intervalo entre palavras reveladas. O backend já entrega a resposta inteira num único evento
// `answer`; o ritmo de digitação é só efeito de interface.
export const INTERVALO_PALAVRA_MS = 70;

export const MENSAGEM_ERRO = 'Não foi possível concluir a resposta. Tente novamente.';

export type Message = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  // Só o assistente muda de estado: `pending` até o `answer` chegar, `streaming` enquanto
  // as palavras são reveladas, depois `done` ou `error`.
  status: 'pending' | 'streaming' | 'done' | 'error';
};

@Injectable({ providedIn: 'root' })
export class ChatStore {
  private readonly chatService = inject(ChatService);
  private readonly graph = inject(GraphStore);

  private readonly _messages = signal<Message[]>([]);
  readonly messages = this._messages.asReadonly();

  private proximoId = 1;
  // Um timer por mensagem do assistente em revelação, para poder cancelar todos ao destruir.
  private readonly timers = new Map<number, ReturnType<typeof setInterval>>();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const timer of this.timers.values()) clearInterval(timer);
      this.timers.clear();
    });
  }

  async send(question: string): Promise<void> {
    const assistente: Message = {
      id: this.proximoId++,
      role: 'assistant',
      text: '',
      status: 'pending',
    };
    const usuario: Message = { id: this.proximoId++, role: 'user', text: question, status: 'done' };
    this._messages.update((atuais) => [...atuais, usuario, assistente]);

    this.graph.start();

    try {
      let recebeuResposta = false;

      for await (const evento of this.chatService.ask(question)) {
        this.graph.apply(evento);
        if (evento.type === 'answer') {
          recebeuResposta = true;
          this.revelar(assistente.id, evento.answer);
        }
      }

      // Stream que termina sem `answer` deixaria o placeholder vazio para sempre.
      if (!recebeuResposta) throw new Error('O stream terminou sem o evento answer.');
    } catch {
      this.pararRevelacao(assistente.id);
      this.atualizar(assistente.id, { text: MENSAGEM_ERRO, status: 'error' });
    }
  }

  // Acrescenta uma palavra a cada INTERVALO_PALAVRA_MS até acabar o texto.
  private revelar(id: number, texto: string): void {
    const palavras = tokenize(texto);
    let revelado = 0;

    this.atualizar(id, { text: '', status: 'streaming' });

    const timer = setInterval(() => {
      revelado++;
      this.atualizar(id, { text: palavras.slice(0, revelado).join('') });

      if (revelado >= palavras.length) {
        this.pararRevelacao(id);
        this.atualizar(id, { status: 'done' });
      }
    }, INTERVALO_PALAVRA_MS);

    this.timers.set(id, timer);
  }

  private pararRevelacao(id: number): void {
    clearInterval(this.timers.get(id));
    this.timers.delete(id);
  }

  private atualizar(id: number, mudancas: Partial<Message>): void {
    this._messages.update((atuais) =>
      atuais.map((mensagem) => (mensagem.id === id ? { ...mensagem, ...mudancas } : mensagem)),
    );
  }
}
