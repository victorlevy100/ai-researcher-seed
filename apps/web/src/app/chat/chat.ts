import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GraphPanel } from '../graph/graph-panel/graph-panel';
import { ChatStore } from '../state/chat-store';
import { parseAnswer } from '../state/citation';

/**
 * Tela do chat: header, conversa, composer e disclaimer.
 * Não conhece HTTP nem SSE: lê signals do `ChatStore` e emite a intenção `send`.
 */
@Component({
  selector: 'app-chat',
  imports: [GraphPanel],
  templateUrl: './chat.html',
  styleUrl: './chat.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Chat {
  private readonly store = inject(ChatStore);

  protected readonly question = signal('');

  // Mensagem do assistente com o texto já separado do bloco "Fontes:". As citações só aparecem
  // quando a resposta termina: durante a digitação o bloco ainda está sendo revelado.
  protected readonly conversa = computed(() =>
    this.store.messages().map((message) => {
      const { body, citations } = parseAnswer(message.text);
      return {
        ...message,
        body,
        citations: message.status === 'done' ? citations : [],
      };
    }),
  );

  // A última mensagem é sempre o assistente depois de um `send`; enquanto ele não terminou,
  // não deixamos enviar outra pergunta.
  private readonly respondendo = computed(() => {
    const ultima = this.store.messages().at(-1);
    return ultima?.role === 'assistant' && ['pending', 'streaming'].includes(ultima.status);
  });

  protected readonly podeEnviar = computed(
    () => this.question().trim() !== '' && !this.respondendo(),
  );

  protected atualizarPergunta(event: Event): void {
    this.question.set((event.target as HTMLTextAreaElement).value);
  }

  // Enter envia; Shift+Enter deixa o navegador inserir a quebra de linha.
  // `isComposing` evita enviar no Enter que confirma uma composição (acento, IME).
  protected aoTeclar(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;

    event.preventDefault();
    this.enviar();
  }

  protected enviar(): void {
    if (!this.podeEnviar()) return;

    const pergunta = this.question().trim();
    this.question.set('');
    void this.store.send(pergunta);
  }
}
