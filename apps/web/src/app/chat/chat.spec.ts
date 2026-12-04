import { TestBed } from '@angular/core/testing';
import { Chat } from './chat';

describe('Chat', () => {
  function render(): HTMLElement {
    const fixture = TestBed.createComponent(Chat);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('mostra o wordmark, o composer e o botão de envio', () => {
    const el = render();

    expect(el.querySelector('.wordmark')?.textContent).toContain('AI Researcher');
    expect(el.querySelector('textarea')).toBeTruthy();
    expect(el.querySelector('button[aria-label="Enviar mensagem"]')).toBeTruthy();
  });

  it('mantém o disclaimer regulatório sempre visível', () => {
    const el = render();

    expect(el.querySelector('.disclaimer')?.textContent).toContain(
      'Informativo, não é recomendação.',
    );
  });

  it('começa com a área de mensagens vazia', () => {
    const el = render();

    expect(el.querySelector('.messages')?.children.length).toBe(0);
  });
});
