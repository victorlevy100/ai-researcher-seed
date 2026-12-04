import { ChangeDetectionStrategy, Component, inject, resource } from '@angular/core';
import { HealthService } from '../api/health.service';

/** Página /health: mostra o status devolvido por GET /api/health. */
@Component({
  selector: 'app-health',
  templateUrl: './health.html',
  styleUrl: './health.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Health {
  private readonly healthService = inject(HealthService);

  protected readonly health = resource({
    loader: () => this.healthService.fetchHealth(),
  });
}
