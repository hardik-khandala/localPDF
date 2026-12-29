import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowRight,
  LucideFileImage,
  LucideFiles,
  LucideGauge,
  LucideImage,
  LucideLayoutGrid,
  LucideLock,
  LucideMinimize2,
  LucidePenTool,
  LucideRefreshCw,
  LucideScanLine,
  LucideScissors,
  LucideShieldCheck,
  LucideSlidersHorizontal,
  LucideStamp,
} from '@lucide/angular';
import { TOOLS_METADATA, ToolDefinition } from '../../core/models/tool.models';

interface ToolGroup {
  heading: string;
  items: readonly ToolDefinition[];
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    RouterLink,
    LucideShieldCheck,
    LucideArrowRight,
    LucideFiles,
    LucideScissors,
    LucideMinimize2,
    LucideLayoutGrid,
    LucidePenTool,
    LucideLock,
    LucideStamp,
    LucideScanLine,
    LucideImage,
    LucideFileImage,
    LucideSlidersHorizontal,
    LucideGauge,
    LucideRefreshCw,
  ],
  template: `
    <section class="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16">
      <div class="mx-auto max-w-2xl text-center">
        <div
          class="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-medium text-emerald-800"
        >
          <svg lucideShieldCheck [size]="15" class="shrink-0 text-emerald-600"></svg>
          <span>100% Local &amp; Private — Your files never leave your device.</span>
        </div>

        <h1 class="text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
          Fast, Private PDF &amp; Image Tools
        </h1>

        <p class="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
          Merge, split, compress, sign, protect, and convert documents and images directly in your
          browser. No uploads, no accounts, and zero server processing.
        </p>
      </div>

      <div class="mt-12 space-y-10">
        @for (group of toolGroups; track group.heading) {
          <div>
            <div class="mb-4 flex items-center justify-between border-b border-slate-200/80 pb-2.5">
              <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {{ group.heading }}
              </h2>
              <span class="text-xs text-slate-400">{{ group.items.length }} tools</span>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              @for (tool of group.items; track tool.id) {
                <a
                  [routerLink]="tool.route"
                  class="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  <div>
                    <div class="flex items-center justify-between gap-3">
                      <div
                        class="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition-colors group-hover:bg-indigo-600 group-hover:text-white"
                      >
                        @switch (tool.id) {
                          @case ('merge-pdf') {
                            <svg lucideFiles [size]="21"></svg>
                          }
                          @case ('split-pdf') {
                            <svg lucideScissors [size]="21"></svg>
                          }
                          @case ('compress-pdf') {
                            <svg lucideMinimize2 [size]="21"></svg>
                          }
                          @case ('organize-pdf') {
                            <svg lucideLayoutGrid [size]="21"></svg>
                          }
                          @case ('sign-pdf') {
                            <svg lucidePenTool [size]="21"></svg>
                          }
                          @case ('protect-unlock-pdf') {
                            <svg lucideLock [size]="21"></svg>
                          }
                          @case ('watermark-pdf') {
                            <svg lucideStamp [size]="21"></svg>
                          }
                          @case ('camera-to-pdf') {
                            <svg lucideScanLine [size]="21"></svg>
                          }
                          @case ('image-to-pdf') {
                            <svg lucideImage [size]="21"></svg>
                          }
                          @case ('pdf-to-image') {
                            <svg lucideFileImage [size]="21"></svg>
                          }
                          @case ('compress-image') {
                            <svg lucideSlidersHorizontal [size]="21"></svg>
                          }
                          @case ('resize-image-kb') {
                            <svg lucideGauge [size]="21"></svg>
                          }
                          @case ('convert-image') {
                            <svg lucideRefreshCw [size]="21"></svg>
                          }
                        }
                      </div>

                      <span
                        class="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                      >
                        {{ tool.badge }}
                      </span>
                    </div>

                    <h3 class="mt-5 text-base font-semibold text-slate-900 group-hover:text-indigo-600">
                      {{ tool.title }}
                    </h3>
                    <p class="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {{ tool.shortDescription }}
                    </p>
                  </div>

                  <div
                    class="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600"
                  >
                    <span>Open tool</span>
                    <svg
                      lucideArrowRight
                      [size]="14"
                      class="transition-transform group-hover:translate-x-0.5"
                    ></svg>
                  </div>
                </a>
              }
            </div>
          </div>
        }
      </div>
    </section>
  `,
})
export class HomeComponent {
  protected readonly toolGroups: readonly ToolGroup[] = [
    {
      heading: 'PDF Tools',
      items: TOOLS_METADATA.filter((t) => t.category === 'PDF'),
    },
    {
      heading: 'Image Tools',
      items: TOOLS_METADATA.filter((t) => t.category === 'Image'),
    },
  ];
}
