import { Component, computed, input } from '@angular/core';
import { calculateSavingsPercent, formatBytes } from '../../../core/utils/file.utils';

@Component({
  selector: 'app-size-comparison',
  standalone: true,
  template: `
    <div class="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
      <div>
        <p class="text-xs font-medium text-slate-500">Original size</p>
        <p class="mt-1 text-base font-semibold text-slate-900">{{ formattedOriginal() }}</p>
      </div>
      <div>
        <p class="text-xs font-medium text-slate-500">{{ outputLabel() }}</p>
        <p class="mt-1 text-base font-semibold text-slate-900">{{ formattedOutput() }}</p>
      </div>
      <div>
        <p class="text-xs font-medium text-slate-500">Size change</p>
        <div class="mt-1 flex items-center gap-2">
          @if (savings() > 0) {
            <span
              class="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200"
            >
              {{ savings() }}% smaller
            </span>
          } @else if (savings() === 0) {
            <span
              class="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
            >
              No change
            </span>
          } @else {
            <span
              class="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200"
            >
              +{{ Math.abs(savings()) }}% larger
            </span>
          }
        </div>
      </div>
    </div>
  `,
})
export class SizeComparisonComponent {
  protected readonly Math = Math;
  readonly originalSize = input.required<number>();
  readonly outputSize = input.required<number>();
  readonly outputLabel = input('Compressed size');

  protected readonly formattedOriginal = computed(() => formatBytes(this.originalSize()));
  protected readonly formattedOutput = computed(() => formatBytes(this.outputSize()));
  protected readonly savings = computed(() =>
    calculateSavingsPercent(this.originalSize(), this.outputSize()),
  );
}
