import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideFileImage,
  LucideFileText,
  LucideLoaderCircle,
} from '@lucide/angular';
import {
  PdfImageFormatOption,
  PdfToolsService,
  RenderedPdfPageImage,
} from '../../core/services/pdf-tools.service';
import { downloadBlob, formatBytes, isPdfFile } from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

interface RenderedImageView extends RenderedPdfPageImage {
  previewUrl: string;
}

@Component({
  selector: 'app-pdf-to-image',
  standalone: true,
  imports: [
    FormsModule,
    ToolShellComponent,
    FileDropzoneComponent,
    LucideFileText,
    LucideFileImage,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="PDF to Image"
      description="Render every PDF page into crisp PNG or JPG images and download individually or as a ZIP."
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
          subtitle="Rendered locally using PDF.js without uploading"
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
              <h2 class="text-sm font-semibold text-slate-900">Image export settings</h2>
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

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p class="text-xs font-semibold text-slate-700">Output format</p>
              <div class="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="setFormat('png')"
                  [disabled]="isProcessing()"
                  class="rounded-xl border px-3.5 py-2.5 text-left transition-colors"
                  [class]="
                    format() === 'png'
                      ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  "
                >
                  <p class="text-sm font-semibold text-slate-900">PNG</p>
                  <p class="text-xs text-slate-500">Lossless crisp text</p>
                </button>
                <button
                  type="button"
                  (click)="setFormat('jpeg')"
                  [disabled]="isProcessing()"
                  class="rounded-xl border px-3.5 py-2.5 text-left transition-colors"
                  [class]="
                    format() === 'jpeg'
                      ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  "
                >
                  <p class="text-sm font-semibold text-slate-900">JPG</p>
                  <p class="text-xs text-slate-500">Smaller image files</p>
                </button>
              </div>
            </div>

            <div>
              <p class="text-xs font-semibold text-slate-700">Render resolution</p>
              <div class="mt-2 grid grid-cols-3 gap-2">
                @for (opt of scaleOptions; track opt.value) {
                  <button
                    type="button"
                    (click)="setScale(opt.value)"
                    [disabled]="isProcessing()"
                    class="rounded-xl border px-3 py-2.5 text-left transition-colors"
                    [class]="
                      scale() === opt.value
                        ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    "
                  >
                    <p class="text-xs font-semibold text-slate-900">{{ opt.label }}</p>
                    <p class="text-[11px] text-slate-500">{{ opt.hint }}</p>
                  </button>
                }
              </div>
            </div>
          </div>

          @if (format() === 'jpeg') {
            <div class="mt-4">
              <div class="flex items-center justify-between text-xs">
                <label for="pdf-jpg-quality" class="font-semibold text-slate-700">
                  JPG quality
                </label>
                <span class="font-medium text-slate-600">{{ jpgQuality() }}%</span>
              </div>
              <input
                id="pdf-jpg-quality"
                type="range"
                min="40"
                max="100"
                step="2"
                [ngModel]="jpgQuality()"
                (ngModelChange)="jpgQuality.set($event)"
                class="mt-2 w-full cursor-pointer"
              />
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
                <h2 class="text-sm font-semibold text-slate-900">Render PDF pages</h2>
                <p class="text-xs text-slate-500">
                  Converts {{ pageCount() }} {{ pageCount() === 1 ? 'page' : 'pages' }} to
                  {{ format().toUpperCase() }}.
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="convert()"
              [disabled]="isProcessing()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isProcessing()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Rendering...</span>
              } @else {
                <svg lucideFileImage [size]="16"></svg>
                <span>Convert to Images</span>
              }
            </button>
          </div>

          @if (isProcessing()) {
            <div class="mt-4 space-y-1.5">
              <progress
                class="localpdf-progress"
                [value]="progress()"
                max="100"
                aria-label="Rendering PDF pages"
              ></progress>
              <p class="text-right text-xs text-slate-500">{{ progress() }}% complete</p>
            </div>
          }
        </section>
      }

      <!-- Step 4: Download -->
      @if (renderedImages().length > 0) {
        <section class="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">
                  Rendered {{ renderedImages().length }}
                  {{ renderedImages().length === 1 ? 'image' : 'images' }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  Download individual pages below or bundle all pages into one ZIP archive.
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="downloadAllZip()"
              [disabled]="isZipping()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              <svg lucideDownload [size]="16"></svg>
              <span>{{ isZipping() ? 'Creating ZIP...' : 'Download All as ZIP' }}</span>
            </button>
          </div>

          <div class="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            @for (img of renderedImages(); track img.pageNumber) {
              <div
                class="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
              >
                <div class="flex h-44 items-center justify-center bg-white p-2">
                  <img
                    [src]="img.previewUrl"
                    [alt]="'Page ' + img.pageNumber"
                    class="max-h-full max-w-full rounded object-contain"
                  />
                </div>
                <div class="flex items-center justify-between gap-2 border-t border-slate-200 p-3">
                  <div class="min-w-0">
                    <p class="truncate text-xs font-semibold text-slate-900">
                      Page {{ img.pageNumber }}
                    </p>
                    <p class="text-[11px] text-slate-500">
                      {{ img.width }}×{{ img.height }} · {{ formatSize(img.size) }}
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="downloadSingle(img)"
                    class="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600"
                    [attr.aria-label]="'Download page ' + img.pageNumber"
                  >
                    <svg lucideDownload [size]="13"></svg>
                    <span>Save</span>
                  </button>
                </div>
              </div>
            }
          </div>
        </section>
      }
    </app-tool-shell>
  `,
})
export class PdfToImageComponent {
  private readonly pdfTools = inject(PdfToolsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isPdf = isPdfFile;
  protected readonly formatSize = formatBytes;
  protected readonly scaleOptions = [
    { value: 1.5, label: 'Standard', hint: '1.5× scale' },
    { value: 2.0, label: 'Crisp', hint: '2× scale' },
    { value: 3.0, label: 'High-Res', hint: '3× scale' },
  ] as const;

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly pageCount = signal(0);
  protected readonly format = signal<PdfImageFormatOption>('png');
  protected readonly scale = signal<number>(2.0);
  protected readonly jpgQuality = signal(90);
  protected readonly isProcessing = signal(false);
  protected readonly isZipping = signal(false);
  protected readonly progress = signal(0);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly renderedImages = signal<RenderedImageView[]>([]);

  constructor() {
    this.destroyRef.onDestroy(() => this.revokeImageUrls());
  }

  async onFileSelected(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;

    this.errorMessage.set(null);
    this.clearRenderedImages();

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

  setFormat(nextFormat: PdfImageFormatOption): void {
    this.format.set(nextFormat);
    this.clearRenderedImages();
  }

  setScale(nextScale: number): void {
    this.scale.set(nextScale);
    this.clearRenderedImages();
  }

  resetFile(): void {
    this.selectedFile.set(null);
    this.pageCount.set(0);
    this.clearRenderedImages();
    this.errorMessage.set(null);
  }

  async convert(): Promise<void> {
    const file = this.selectedFile();
    if (!file) {
      this.errorMessage.set('Please upload a PDF file first.');
      return;
    }

    this.errorMessage.set(null);
    this.clearRenderedImages();
    this.isProcessing.set(true);
    this.progress.set(0);

    try {
      const pages = await this.pdfTools.pdfToImages(
        file,
        this.format(),
        this.scale(),
        this.jpgQuality() / 100,
        (pct) => this.progress.set(pct),
      );
      this.renderedImages.set(
        pages.map((page) => ({
          ...page,
          previewUrl: URL.createObjectURL(page.blob),
        })),
      );
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to render pages from this PDF.',
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  downloadSingle(img: RenderedImageView): void {
    downloadBlob(img.blob, img.filename);
  }

  async downloadAllZip(): Promise<void> {
    const file = this.selectedFile();
    const images = this.renderedImages();
    if (!file || images.length === 0) return;

    this.isZipping.set(true);
    try {
      const zipResult = await this.pdfTools.createImagesZip(images, file.name);
      downloadBlob(zipResult.blob, zipResult.filename);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to build ZIP archive.',
      );
    } finally {
      this.isZipping.set(false);
    }
  }

  private clearRenderedImages(): void {
    this.revokeImageUrls();
    this.renderedImages.set([]);
  }

  private revokeImageUrls(): void {
    for (const img of this.renderedImages()) {
      URL.revokeObjectURL(img.previewUrl);
    }
  }
}
