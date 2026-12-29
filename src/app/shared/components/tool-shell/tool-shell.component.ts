import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideCircleAlert, LucideX } from '@lucide/angular';

@Component({
  selector: 'app-tool-shell',
  standalone: true,
  imports: [RouterLink, LucideArrowLeft, LucideCircleAlert, LucideX],
  template: `
    <div class="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div class="mb-6">
        <a
          routerLink="/"
          class="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-indigo-600"
        >
          <svg lucideArrowLeft [size]="16"></svg>
          <span>All Tools</span>
        </a>

        <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {{ title() }}
            </h1>
            <p class="mt-1.5 text-sm text-slate-600">
              {{ description() }}
            </p>
          </div>
          @if (badge()) {
            <span
              class="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600"
            >
              {{ badge() }}
            </span>
          }
        </div>
      </div>

      @if (errorMessage()) {
        <div
          role="alert"
          class="mb-6 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <div class="flex items-start gap-2.5">
            <svg lucideCircleAlert [size]="18" class="mt-0.5 shrink-0 text-red-600"></svg>
            <p>{{ errorMessage() }}</p>
          </div>
          <button
            type="button"
            (click)="clearError.emit()"
            class="rounded-md p-1 text-red-500 transition-colors hover:bg-red-100 hover:text-red-700"
            aria-label="Dismiss error"
          >
            <svg lucideX [size]="16"></svg>
          </button>
        </div>
      }

      <div class="space-y-6">
        <ng-content />
      </div>
    </div>
  `,
})
export class ToolShellComponent {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly badge = input<string>('');
  readonly errorMessage = input<string | null>(null);
  readonly clearError = output<void>();
}
