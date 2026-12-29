import { Component, inject, signal } from '@angular/core';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideFileText,
  LucideLoaderCircle,
  LucideMinimize2,
} from '@lucide/angular';
import { ProcessedFileResult } from '../../core/models/tool.models';
import { CompressionPreset, PdfToolsService } from '../../core/services/pdf-tools.service';
import { downloadBlob, formatBytes, isPdfFile } from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { SizeComparisonComponent } from '../../shared/components/size-comparison/size-comparison.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

interface PresetOption {
  id: CompressionPreset;
  title: string;
  subtitle: string;
}

const PRESETS: readonly PresetOption[] = [
  { id: 'light', title: 'Light', subtitle: 'High visual clarity · Gentle reduction' },
  { id: 'medium', title: 'Medium', subtitle: 'Balanced quality & file size' },
  { id: 'strong', title: 'Strong', subtitle: 'Smallest size · Compact resolution' },
];

@Component({
  selector: 'app-compress-pdf',
  standalone: true,
  imports: [
    ToolShellComponent,
    FileDropzoneComponent,
    SizeComparisonComponent,
    LucideFileText,
    LucideMinimize2,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Compress PDF"
      description="Reduce PDF file size directly in your browser using Light, Medium, or Strong presets."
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
          <h2 class="text-sm font-semibold text-slate-900">Upload a PDF to compress</h2>
        </div>

        <app-file-dropzone
          accept=".pdf,application/pdf"
          [multiple]="false"
          [disabled]="isProcessing()"
          [validator]="isPdf"
          invalidTypeMessage="Please select a valid PDF file (.pdf)."
          title="Drop a PDF file here, or click to select"
          subtitle="Pages are re-rendered locally on canvas and rebuilt in memory"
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
              <h2 class="text-sm font-semibold text-slate-900">Choose compression strength</h2>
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

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            @for (presetOpt of presets; track presetOpt.id) {
              <button
                type="button"
                (click)="selectPreset(presetOpt.id)"
                [disabled]="isProcessing()"
                class="rounded-xl border p-4 text-left transition-colors"
                [class]="
                  preset() === presetOpt.id
                    ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                "
              >
                <p class="text-sm font-semibold text-slate-900">{{ presetOpt.title }}</p>
                <p class="mt-1 text-xs text-slate-600">{{ presetOpt.subtitle }}</p>
              </button>
            }
          </div>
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
                <h2 class="text-sm font-semibold text-slate-900">Compress document</h2>
                <p class="text-xs text-slate-500">
                  Note: Pages are rasterized during browser compression, so selectable text becomes
                  image-based.
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="compress()"
              [disabled]="isProcessing()"
              class="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isProcessing()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Compressing...</span>
              } @else {
                <svg lucideMinimize2 [size]="16"></svg>
                <span>Compress PDF</span>
              }
            </button>
          </div>

          @if (isProcessing()) {
            <div class="mt-4 space-y-1.5">
              <progress
                class="localpdf-progress"
                [value]="progress()"
                max="100"
                aria-label="Compressing PDF pages"
              ></progress>
              <p class="text-right text-xs text-slate-500">{{ progress() }}% complete</p>
            </div>
          }
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as compressed) {
        <section class="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">Compression finished</h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ compressed.filename }} · {{ compressed.pageCount }} pages
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="downloadResult()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <svg lucideDownload [size]="16"></svg>
              <span>Download Compressed PDF</span>
            </button>
          </div>

          <app-size-comparison
            [originalSize]="compressed.originalSize"
            [outputSize]="compressed.outputSize"
          />
        </section>
      }
    </app-tool-shell>
  `,
})
export class CompressPdfComponent {
  private readonly pdfTools = inject(PdfToolsService);

  protected readonly isPdf = isPdfFile;
  protected readonly formatSize = formatBytes;
  protected readonly presets = PRESETS;

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly pageCount = signal(0);
  protected readonly preset = signal<CompressionPreset>('medium');
  protected readonly isProcessing = signal(false);
  protected readonly progress = signal(0);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<ProcessedFileResult | null>(null);

  async onFileSelected(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;

    this.errorMessage.set(null);
    this.result.set(null);

    try {
      const info = await this.pdfTools.inspectPdf(file);
      this.selectedFile.set(file);
      this.pageCount.set(info.pageCount);
    } catch (error) {
      this.selectedFile.set(null);
      this.pageCount.set(0);
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to read the selected PDF.',
      );
    }
  }

  selectPreset(nextPreset: CompressionPreset): void {
    this.preset.set(nextPreset);
    this.result.set(null);
  }

  resetFile(): void {
    this.selectedFile.set(null);
    this.pageCount.set(0);
    this.result.set(null);
    this.errorMessage.set(null);
  }

  async compress(): Promise<void> {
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
      const output = await this.pdfTools.compressPdf(file, this.preset(), (pct) =>
        this.progress.set(pct),
      );
      this.result.set(output);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to compress this PDF.',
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
