import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChatStore, type Message } from '../state/chat-store';
import { Chat } from './chat';

const RESPOSTA = [
  'O lucro líquido foi de R$ 1 bi [1].',
  '',
  'Fontes:',
  '- PETR4, 2T25 (data-base 30/06/2025): https://dados.cvm.gov.br/petr4-2t25',
].join('\n');

describe('Chat', () => {
  let messages: ReturnType<typeof signal<Message[]>>;
  let send: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<Chat>;
  let el: HTMLElement;

  function render(): void {
    messages = signal<Message[]>([]);
    send = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [{ provide: ChatStore, useValue: { messages: messages.asReadonly(), send } }],
    });
    fixture = TestBed.createComponent(Chat);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  }

  function textarea(): HTMLTextAreaElement {
    return el.querySelector('textarea')!;
  }

  function botao(): HTMLButtonElement {
    return el.querySelector('button.send')!;
  }

  function digitar(texto: string): void {
    textarea().value = texto;
    textarea().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function teclar(init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { cancelable: true, ...init });
    textarea().dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  beforeEach(render);

  it('mostra o wordmark, o composer e o botão de envio', () => {
    expect(el.querySelector('.wordmark')?.textContent).toContain('AI Researcher');
    expect(textarea()).toBeTruthy();
    expect(el.querySelector('button[aria-label="Enviar mensagem"]')).toBeTruthy();
  });

  it('mantém o disclaimer regulatório sempre visível', () => {
    expect(el.querySelector('.disclaimer')?.textContent).toContain(
      'Informativo, não é recomendação.',
    );
  });

  it('renderiza a faixa de disclaimer entre o header e as mensagens, sem botão de fechar', () => {
    const faixa = el.querySelector('.disclaimer-bar');
    expect(faixa?.textContent).toContain(
      'Este assistente apresenta informações públicas, não recomendação de investimento.',
    );
    expect(faixa?.previousElementSibling?.matches('header.topbar')).toBe(true);
    expect(faixa?.querySelector('button')).toBeNull();
  });

  it('começa com a área de mensagens vazia', () => {
    expect(el.querySelector('.messages')?.children.length).toBe(0);
  });

  describe('envio', () => {
    it('desabilita o botão enquanto a pergunta está vazia', () => {
      expect(botao().disabled).toBe(true);

      digitar('   ');
      expect(botao().disabled).toBe(true);

      digitar('Qual o lucro?');
      expect(botao().disabled).toBe(false);
    });

    it('envia pelo botão, com a pergunta aparada, e limpa o campo', () => {
      digitar('  Qual o lucro?  ');

      botao().click();
      fixture.detectChanges();

      expect(send).toHaveBeenCalledWith('Qual o lucro?');
      expect(textarea().value).toBe('');
    });

    it('Enter envia; Shift+Enter não envia nem bloqueia a quebra de linha', () => {
      digitar('Qual o lucro?');

      const comShift = teclar({ key: 'Enter', shiftKey: true });
      expect(send).not.toHaveBeenCalled();
      expect(comShift.defaultPrevented).toBe(false);

      const semShift = teclar({ key: 'Enter' });
      expect(send).toHaveBeenCalledWith('Qual o lucro?');
      expect(semShift.defaultPrevented).toBe(true);
    });

    it('não envia enquanto a última resposta não terminou', () => {
      messages.set([
        { id: 1, role: 'user', text: 'x', status: 'done' },
        { id: 2, role: 'assistant', text: '', status: 'pending' },
      ]);
      digitar('outra pergunta');

      expect(botao().disabled).toBe(true);
      teclar({ key: 'Enter' });
      expect(send).not.toHaveBeenCalled();

      messages.update((atuais) => atuais.map((m) => ({ ...m, status: 'done' as const })));
      fixture.detectChanges();
      expect(botao().disabled).toBe(false);
    });
  });

  describe('conversa', () => {
    it('mostra a mensagem do usuário como bolha', () => {
      messages.set([{ id: 1, role: 'user', text: 'Qual o lucro?', status: 'done' }]);
      fixture.detectChanges();

      expect(el.querySelector('.message--user')?.textContent).toContain('Qual o lucro?');
    });

    it('mostra o corpo da resposta e as citações com link e data-base quando termina', () => {
      messages.set([{ id: 2, role: 'assistant', text: RESPOSTA, status: 'done' }]);
      fixture.detectChanges();

      expect(el.querySelector('.answer')?.textContent).toBe('O lucro líquido foi de R$ 1 bi [1].');
      const link = el.querySelector<HTMLAnchorElement>('.source__link')!;
      expect(link.getAttribute('href')).toBe('https://dados.cvm.gov.br/petr4-2t25');
      expect(link.getAttribute('target')).toBe('_blank');
      expect(el.querySelector('.source__meta')?.textContent).toContain(
        '2T25 (data-base 30/06/2025)',
      );
      expect(el.querySelector('.source__meta')?.textContent).toContain('Base local (CVM)');
    });

    it('esconde as citações enquanto a resposta ainda está sendo revelada', () => {
      messages.set([{ id: 2, role: 'assistant', text: RESPOSTA, status: 'streaming' }]);
      fixture.detectChanges();

      expect(el.querySelector('.sources')).toBeNull();
      expect(el.querySelector('.answer')?.textContent).not.toContain('Fontes');
    });

    it('mostra "Pensando…" no placeholder e o texto de erro quando falha', () => {
      messages.set([{ id: 2, role: 'assistant', text: '', status: 'pending' }]);
      fixture.detectChanges();
      expect(el.querySelector('.thinking')).toBeTruthy();

      messages.set([{ id: 2, role: 'assistant', text: 'Não foi possível.', status: 'error' }]);
      fixture.detectChanges();
      expect(el.querySelector('.thinking')).toBeNull();
      expect(el.querySelector('.answer')?.textContent).toBe('Não foi possível.');
    });
  });
});
