import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideFileText,
  LucideLoaderCircle,
  LucideScissors,
} from '@lucide/angular';
import { ProcessedFileResult } from '../../core/models/tool.models';
import { PdfToolsService } from '../../core/services/pdf-tools.service';
import {
  downloadBlob,
  formatBytes,
  isPdfFile,
  parsePageRanges,
} from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

type SplitMode = 'range' | 'all-zip';

@Component({
  selector: 'app-split-pdf',
  standalone: true,
  imports: [
    FormsModule,
    ToolShellComponent,
    FileDropzoneComponent,
    LucideFileText,
    LucideScissors,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Split PDF"
      description="Extract specific page ranges or split every page into individual PDFs in a ZIP."
      badge="100% Client-Side"
      [errorMessage]="errorMessage()"
      (clearError)="errorMessage.set(null)"
    >
      <!-- Step 1: Upload -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div class="mb-4 flex items-center gap-2.5">
          <span
            class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
          >
            1
          </span>
          <h2 class="text-sm font-semibold text-slate-900">Upload a PDF document</h2>
        </div>

        <app-file-dropzone
          accept=".pdf,application/pdf"
          [multiple]="false"
          [disabled]="isProcessing()"
          [validator]="isPdf"
          invalidTypeMessage="Please choose a valid PDF file (.pdf)."
          title="Drop a PDF file here, or click to select"
          subtitle="Single PDF file · Processed completely on your device"
          buttonLabel="Select PDF file"
          (filesSelected)="onFileSelected($event)"
          (errorOccurred)="errorMessage.set($event)"
        />
      </section>

      <!-- Step 2: Settings -->
      @if (selectedFile(); as file) {
        <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                2
              </span>
              <h2 class="text-sm font-semibold text-slate-900">Configure split options</h2>
            </div>

            <button
              type="button"
              (click)="resetFile()"
              [disabled]="isProcessing()"
              class="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
            >
              Change file
            </button>
          </div>

          <div class="mb-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600 ring-1 ring-slate-200"
            >
              <svg lucideFileText [size]="18"></svg>
            </div>
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-slate-900">{{ file.name }}</p>
              <p class="text-xs text-slate-500">
                {{ pageCount() }} {{ pageCount() === 1 ? 'page' : 'pages' }} ·
                {{ formatSize(file.size) }}
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              (click)="setMode('range')"
              class="rounded-xl border p-4 text-left transition-colors"
              [class]="
                mode() === 'range'
                  ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              "
            >
              <p class="text-sm font-semibold text-slate-900">Extract page range</p>
              <p class="mt-1 text-xs text-slate-600">
                Save specific pages (e.g. 1-3, 5) into a new PDF file.
              </p>
            </button>

            <button
              type="button"
              (click)="setMode('all-zip')"
              class="rounded-xl border p-4 text-left transition-colors"
              [class]="
                mode() === 'all-zip'
                  ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              "
            >
              <p class="text-sm font-semibold text-slate-900">Split all pages (ZIP)</p>
              <p class="mt-1 text-xs text-slate-600">
                Export every page as an individual PDF inside one ZIP archive.
              </p>
            </button>
          </div>

          @if (mode() === 'range') {
            <div class="mt-5">
              <label for="page-range-input" class="block text-xs font-semibold text-slate-700">
                Page numbers or ranges (1–{{ pageCount() }})
              </label>
              <input
                id="page-range-input"
                type="text"
                [ngModel]="rangeInput()"
                (ngModelChange)="onRangeChange($event)"
                placeholder="e.g. 1-3, 5"
                class="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
              @if (rangeValidation(); as validation) {
                @if (validation.error) {
                  <p class="mt-1.5 text-xs text-red-600">{{ validation.error }}</p>
                } @else {
                  <p class="mt-1.5 text-xs text-slate-500">
                    Will extract {{ validation.pages.length }}
                    {{ validation.pages.length === 1 ? 'page' : 'pages' }}:
                    {{ validation.pages.join(', ') }}
                  </p>
                }
              }
            </div>
          }
        </section>

        <!-- Step 3: Action -->
        <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                3
              </span>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">Split PDF</h2>
                <p class="text-xs text-slate-500">
                  {{
                    mode() === 'range'
                      ? 'Creates one PDF with your selected pages.'
                      : 'Creates ' + pageCount() + ' individual PDFs in a ZIP archive.'
                  }}
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="split()"
              [disabled]="!canSplit() || isProcessing()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isProcessing()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Splitting...</span>
              } @else {
                <svg lucideScissors [size]="16"></svg>
                <span>{{ mode() === 'range' ? 'Extract Pages' : 'Split All Pages' }}</span>
              }
            </button>
          </div>

          @if (isProcessing()) {
            <div class="mt-4 space-y-1.5">
              <progress
                class="localpdf-progress"
                [value]="mode() === 'all-zip' ? progress() : null"
                max="100"
                aria-label="Splitting PDF"
              ></progress>
              @if (mode() === 'all-zip') {
                <p class="text-right text-xs text-slate-500">{{ progress() }}%</p>
              }
            </div>
          }
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as splitRes) {
        <section class="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">Split complete</h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ splitRes.filename }} · {{ splitRes.pageCount }}
                  {{ splitRes.pageCount === 1 ? 'page' : 'pages' }} ·
                  {{ formatSize(splitRes.outputSize) }}
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="downloadResult()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <svg lucideDownload [size]="16"></svg>
              <span>{{ mode() === 'all-zip' ? 'Download ZIP' : 'Download Split PDF' }}</span>
            </button>
          </div>
        </section>
      }
    </app-tool-shell>
  `,
})
export class SplitPdfComponent {
  private readonly pdfTools = inject(PdfToolsService);

  protected readonly isPdf = isPdfFile;
  protected readonly formatSize = formatBytes;

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly pageCount = signal(0);
  protected readonly mode = signal<SplitMode>('range');
  protected readonly rangeInput = signal('1');
  protected readonly isProcessing = signal(false);
  protected readonly progress = signal(0);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<ProcessedFileResult | null>(null);

  protected readonly rangeValidation = computed(() => {
    const max = this.pageCount();
    if (max < 1) return null;
    try {
      const pages = parsePageRanges(this.rangeInput(), max);
      return { pages, error: null as string | null };
    } catch (err) {
      return {
        pages: [] as number[],
        error: err instanceof Error ? err.message : 'Invalid page range.',
      };
    }
  });

  protected readonly canSplit = computed(() => {
    if (!this.selectedFile() || this.pageCount() < 1) return false;
    if (this.mode() === 'all-zip') return true;
    return !this.rangeValidation()?.error;
  });

  async onFileSelected(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;

    this.errorMessage.set(null);
    this.result.set(null);

    try {
      const info = await this.pdfTools.inspectPdf(file);
      this.selectedFile.set(file);
      this.pageCount.set(info.pageCount);
      this.rangeInput.set(info.pageCount > 1 ? `1-${Math.min(2, info.pageCount)}` : '1');
    } catch (error) {
      this.selectedFile.set(null);
      this.pageCount.set(0);
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to read the selected PDF.',
      );
    }
  }

  setMode(nextMode: SplitMode): void {
    this.mode.set(nextMode);
    this.result.set(null);
    this.errorMessage.set(null);
  }

  onRangeChange(value: string): void {
    this.rangeInput.set(value);
    this.result.set(null);
  }

  resetFile(): void {
    this.selectedFile.set(null);
    this.pageCount.set(0);
    this.result.set(null);
    this.errorMessage.set(null);
  }

  async split(): Promise<void> {
    const file = this.selectedFile();
    if (!file) {
      this.errorMessage.set('Please upload a PDF file first.');
      return;
    }

    this.errorMessage.set(null);
    this.result.set(null);
    this.isProcessing.set(true);
    this.progress.set(0);

    try {
      const output =
        this.mode() === 'range'
          ? await this.pdfTools.splitPdfByRanges(file, this.rangeInput())
          : await this.pdfTools.splitPdfAllPagesZip(file, (pct) => this.progress.set(pct));
      this.result.set(output);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to split this PDF.',
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  downloadResult(): void {
    const res = this.result();
    if (res) {
      downloadBlob(res.blob, res.filename);
    }
  }
}
