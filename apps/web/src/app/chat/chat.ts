import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Casca estática do chat: header, área de mensagens vazia, composer e disclaimer.
 * Ainda sem store, sem envio e sem streaming.
 */
@Component({
  selector: 'app-chat',
  templateUrl: './chat.html',
  styleUrl: './chat.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Chat {}
