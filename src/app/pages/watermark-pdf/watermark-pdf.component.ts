import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideFileText,
  LucideLoaderCircle,
  LucideStamp,
} from '@lucide/angular';
import { ProcessedFileResult } from '../../core/models/tool.models';
import {
  PageNumberFormat,
  PageNumberPosition,
  PdfToolsService,
} from '../../core/services/pdf-tools.service';
import { downloadBlob, formatBytes, isPdfFile } from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

@Component({
  selector: 'app-watermark-pdf',
  standalone: true,
  imports: [
    FormsModule,
    ToolShellComponent,
    FileDropzoneComponent,
    LucideFileText,
    LucideStamp,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Watermark & Page Numbers"
      description="Stamp custom text watermarks and formatted page numbers across all pages locally."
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
          invalidTypeMessage="Please select a valid PDF file (.pdf)."
          title="Drop a PDF file here, or click to select"
          subtitle="Stamps vector text cleanly onto pages via pdf-lib"
          buttonLabel="Select PDF file"
          (filesSelected)="onFileSelected($event)"
          (errorOccurred)="errorMessage.set($event)"
        />
      </section>

      <!-- Step 2: Watermark & Page Numbers Settings -->
      @if (selectedFile(); as file) {
        <section class="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                2
              </span>
              <h2 class="text-sm font-semibold text-slate-900">Configure stamps</h2>
            </div>

            <button
              type="button"
              (click)="resetFile()"
              class="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
            >
              Change file
            </button>
          </div>

          <div
            class="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
          >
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

          <!-- Text Watermark Panel -->
          <div class="rounded-xl border border-slate-200 p-4">
            <label class="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p class="text-sm font-semibold text-slate-900">Text Watermark</p>
                <p class="text-xs text-slate-500">Centered overlay text across every page</p>
              </div>
              <input
                type="checkbox"
                [ngModel]="enableWatermark()"
                (ngModelChange)="enableWatermark.set($event); result.set(null)"
                class="h-4 w-4 rounded border-slate-300"
              />
            </label>

            @if (enableWatermark()) {
              <div class="mt-4 space-y-4 border-t border-slate-200 pt-4">
                <div>
                  <label for="wm-text" class="block text-xs font-semibold text-slate-700">
                    Watermark text
                  </label>
                  <input
                    id="wm-text"
                    type="text"
                    [ngModel]="watermarkText()"
                    (ngModelChange)="watermarkText.set($event); result.set(null)"
                    placeholder="e.g. CONFIDENTIAL"
                    class="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
                  />
                  <div class="mt-2 flex flex-wrap gap-1.5">
                    @for (sample of watermarkPresets; track sample) {
                      <button
                        type="button"
                        (click)="watermarkText.set(sample); result.set(null)"
                        class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
                      >
                        {{ sample }}
                      </button>
                    }
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div class="flex items-center justify-between text-xs">
                      <label for="wm-opacity" class="font-semibold text-slate-700">Opacity</label>
                      <span class="font-medium text-slate-600">{{ watermarkOpacity() }}%</span>
                    </div>
                    <input
                      id="wm-opacity"
                      type="range"
                      min="10"
                      max="90"
                      step="5"
                      [ngModel]="watermarkOpacity()"
                      (ngModelChange)="watermarkOpacity.set($event); result.set(null)"
                      class="mt-2 w-full cursor-pointer"
                    />
                  </div>

                  <div>
                    <div class="flex items-center justify-between text-xs">
                      <label for="wm-size" class="font-semibold text-slate-700">Font size</label>
                      <span class="font-medium text-slate-600">{{ watermarkFontSize() }} pt</span>
                    </div>
                    <input
                      id="wm-size"
                      type="range"
                      min="18"
                      max="96"
                      step="2"
                      [ngModel]="watermarkFontSize()"
                      (ngModelChange)="watermarkFontSize.set($event); result.set(null)"
                      class="mt-2 w-full cursor-pointer"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p class="text-xs font-semibold text-slate-700">Rotation</p>
                    <div class="mt-2 grid grid-cols-3 gap-1.5">
                      @for (ang of angleOptions; track ang.value) {
                        <button
                          type="button"
                          (click)="watermarkAngle.set(ang.value); result.set(null)"
                          class="rounded-lg border px-2 py-2 text-xs font-medium transition-colors"
                          [class]="
                            watermarkAngle() === ang.value
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          "
                        >
                          {{ ang.label }}
                        </button>
                      }
                    </div>
                  </div>

                  <div>
                    <p class="text-xs font-semibold text-slate-700">Color</p>
                    <div class="mt-2 flex flex-wrap gap-2">
                      @for (c of colorSwatches; track c.hex) {
                        <button
                          type="button"
                          (click)="watermarkColor.set(c.hex); result.set(null)"
                          class="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors"
                          [class]="
                            watermarkColor() === c.hex
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 bg-white text-slate-700'
                          "
                        >
                          <span
                            class="h-3 w-3 rounded-full"
                            [style.background-color]="c.hex"
                          ></span>
                          <span>{{ c.label }}</span>
                        </button>
                      }
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Page Numbers Panel -->
          <div class="rounded-xl border border-slate-200 p-4">
            <label class="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p class="text-sm font-semibold text-slate-900">Page Numbers</p>
                <p class="text-xs text-slate-500">Clean header or footer page numbering</p>
              </div>
              <input
                type="checkbox"
                [ngModel]="enablePageNumbers()"
                (ngModelChange)="enablePageNumbers.set($event); result.set(null)"
                class="h-4 w-4 rounded border-slate-300"
              />
            </label>

            @if (enablePageNumbers()) {
              <div class="mt-4 grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
                <div>
                  <p class="text-xs font-semibold text-slate-700">Position</p>
                  <div class="mt-2 grid grid-cols-3 gap-1.5">
                    @for (pos of positionOptions; track pos.value) {
                      <button
                        type="button"
                        (click)="pageNumPosition.set(pos.value); result.set(null)"
                        class="rounded-lg border px-2 py-2 text-xs font-medium transition-colors"
                        [class]="
                          pageNumPosition() === pos.value
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        "
                      >
                        {{ pos.label }}
                      </button>
                    }
                  </div>
                </div>

                <div>
                  <p class="text-xs font-semibold text-slate-700">Format</p>
                  <div class="mt-2 grid grid-cols-3 gap-1.5">
                    @for (fmt of numberFormatOptions; track fmt.value) {
                      <button
                        type="button"
                        (click)="pageNumFormat.set(fmt.value); result.set(null)"
                        class="rounded-lg border px-2 py-2 text-xs font-medium transition-colors"
                        [class]="
                          pageNumFormat() === fmt.value
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        "
                      >
                        {{ fmt.label }}
                      </button>
                    }
                  </div>
                </div>
              </div>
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
                <h2 class="text-sm font-semibold text-slate-900">Apply to PDF</h2>
                <p class="text-xs text-slate-500">
                  Stamps {{ pageCount() }} {{ pageCount() === 1 ? 'page' : 'pages' }} directly in
                  your browser.
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="apply()"
              [disabled]="isProcessing() || (!enableWatermark() && !enablePageNumbers())"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isProcessing()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Applying...</span>
              } @else {
                <svg lucideStamp [size]="16"></svg>
                <span>Apply Stamps</span>
              }
            </button>
          </div>
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as stamped) {
        <section class="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">Stamped PDF ready</h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ stamped.filename }} · {{ stamped.pageCount }} pages ·
                  {{ formatSize(stamped.outputSize) }}
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="downloadResult()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <svg lucideDownload [size]="16"></svg>
              <span>Download PDF</span>
            </button>
          </div>
        </section>
      }
    </app-tool-shell>
  `,
})
export class WatermarkPdfComponent {
  private readonly pdfTools = inject(PdfToolsService);

  protected readonly isPdf = isPdfFile;
  protected readonly formatSize = formatBytes;
  protected readonly watermarkPresets = ['CONFIDENTIAL', 'DRAFT', 'FOR KYC ONLY'] as const;
  protected readonly angleOptions = [
    { value: 45, label: 'Diagonal ↗' },
    { value: 0, label: 'Horizontal' },
    { value: -45, label: 'Diagonal ↘' },
  ] as const;
  protected readonly colorSwatches = [
    { hex: '#475569', label: 'Slate' },
    { hex: '#4f46e5', label: 'Indigo' },
    { hex: '#dc2626', label: 'Red' },
    { hex: '#059669', label: 'Emerald' },
  ] as const;
  protected readonly positionOptions: readonly { value: PageNumberPosition; label: string }[] = [
    { value: 'bottom-center', label: 'Bottom Center' },
    { value: 'bottom-right', label: 'Bottom Right' },
    { value: 'top-right', label: 'Top Right' },
  ];
  protected readonly numberFormatOptions: readonly { value: PageNumberFormat; label: string }[] = [
    { value: 'number', label: '1' },
    { value: 'page-n', label: 'Page 1' },
    { value: 'n-of-total', label: '1 / N' },
  ];

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly pageCount = signal(0);

  protected readonly enableWatermark = signal(true);
  protected readonly watermarkText = signal('CONFIDENTIAL');
  protected readonly watermarkOpacity = signal(25);
  protected readonly watermarkFontSize = signal(48);
  protected readonly watermarkAngle = signal(45);
  protected readonly watermarkColor = signal('#475569');

  protected readonly enablePageNumbers = signal(true);
  protected readonly pageNumPosition = signal<PageNumberPosition>('bottom-center');
  protected readonly pageNumFormat = signal<PageNumberFormat>('n-of-total');

  protected readonly isProcessing = signal(false);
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

  resetFile(): void {
    this.selectedFile.set(null);
    this.pageCount.set(0);
    this.result.set(null);
    this.errorMessage.set(null);
  }

  async apply(): Promise<void> {
    const file = this.selectedFile();
    if (!file) return;

    this.errorMessage.set(null);
    this.result.set(null);
    this.isProcessing.set(true);

    try {
      const output = await this.pdfTools.watermarkAndNumberPdf(file, {
        watermark: this.enableWatermark()
          ? {
              text: this.watermarkText(),
              opacity: this.watermarkOpacity() / 100,
              fontSize: this.watermarkFontSize(),
              angle: this.watermarkAngle(),
              colorHex: this.watermarkColor(),
            }
          : undefined,
        pageNumbers: this.enablePageNumbers()
          ? {
              position: this.pageNumPosition(),
              format: this.pageNumFormat(),
              fontSize: 11,
              colorHex: '#475569',
            }
          : undefined,
      });
      this.result.set(output);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to apply stamps to this PDF.',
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
