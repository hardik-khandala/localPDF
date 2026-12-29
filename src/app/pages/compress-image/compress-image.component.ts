import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideLoaderCircle,
  LucideSlidersHorizontal,
} from '@lucide/angular';
import {
  CompressedImageResult,
  ImageOutputFormat,
  ImageToolsService,
} from '../../core/services/image-tools.service';
import {
  downloadBlob,
  formatBytes,
  getFileExtension,
  isSupportedImageFile,
} from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { SizeComparisonComponent } from '../../shared/components/size-comparison/size-comparison.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

@Component({
  selector: 'app-compress-image',
  standalone: true,
  imports: [
    FormsModule,
    ToolShellComponent,
    FileDropzoneComponent,
    SizeComparisonComponent,
    LucideSlidersHorizontal,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Compress Image"
      description="Reduce JPG, PNG, or WebP file size with an HTML5 Canvas quality slider and optional resizing."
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
          <h2 class="text-sm font-semibold text-slate-900">Upload an image</h2>
        </div>

        <app-file-dropzone
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          [multiple]="false"
          [disabled]="isProcessing()"
          [validator]="isImage"
          invalidTypeMessage="Please choose a valid JPG, PNG, or WebP image."
          title="Drop a JPG, PNG, or WebP image here, or click to select"
          subtitle="Compressed via native HTML5 Canvas · Never uploaded"
          buttonLabel="Select image"
          (filesSelected)="onFileSelected($event)"
          (errorOccurred)="errorMessage.set($event)"
        />
      </section>

      <!-- Step 2: Settings & Live Comparison -->
      @if (selectedFile(); as file) {
        <section class="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                2
              </span>
              <h2 class="text-sm font-semibold text-slate-900">Quality &amp; resize settings</h2>
            </div>

            <button
              type="button"
              (click)="resetFile()"
              class="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
            >
              Change image
            </button>
          </div>

          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div class="space-y-4">
              <div>
                <div class="flex items-center justify-between text-xs">
                  <label for="image-quality-slider" class="font-semibold text-slate-700">
                    Quality
                  </label>
                  <span class="font-semibold text-indigo-600">{{ quality() }}%</span>
                </div>
                <input
                  id="image-quality-slider"
                  type="range"
                  min="10"
                  max="100"
                  step="2"
                  [ngModel]="quality()"
                  (ngModelChange)="onQualityChange($event)"
                  class="mt-2 w-full cursor-pointer"
                />
                <div class="mt-1 flex justify-between text-[11px] text-slate-400">
                  <span>Smaller file</span>
                  <span>Higher detail</span>
                </div>
              </div>

              <div>
                <label for="max-width-input" class="block text-xs font-semibold text-slate-700">
                  Max width (px, optional)
                </label>
                <div class="mt-1.5 flex items-center gap-2">
                  <input
                    id="max-width-input"
                    type="number"
                    min="64"
                    max="10000"
                    placeholder="Keep original width"
                    [ngModel]="maxWidthInput()"
                    (ngModelChange)="onMaxWidthChange($event)"
                    class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
                  />
                  @if (maxWidthInput() !== null) {
                    <button
                      type="button"
                      (click)="onMaxWidthChange(null)"
                      class="shrink-0 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Reset
                    </button>
                  }
                </div>
              </div>

              <div>
                <p class="text-xs font-semibold text-slate-700">Output format</p>
                <div class="mt-2 grid grid-cols-4 gap-1.5">
                  @for (fmt of formatOptions; track fmt.value) {
                    <button
                      type="button"
                      (click)="onFormatChange(fmt.value)"
                      class="rounded-lg border px-2 py-2 text-xs font-medium transition-colors"
                      [class]="
                        outputFormat() === fmt.value
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      "
                    >
                      {{ fmt.label }}
                    </button>
                  }
                </div>
                @if (isPngLosslessHint()) {
                  <p class="mt-1.5 text-[11px] text-slate-500">
                    PNG is lossless in browsers. Choose WebP or JPG for stronger size reduction.
                  </p>
                }
              </div>
            </div>

            <div
              class="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3"
            >
              @if (previewUrl()) {
                <img
                  [src]="previewUrl()"
                  [alt]="file.name"
                  class="max-h-56 w-auto rounded-lg object-contain"
                />
              }
              @if (result(); as res) {
                <p class="mt-2 text-xs text-slate-600">
                  {{ res.width }}×{{ res.height }}px · {{ formatSize(res.outputSize) }}
                </p>
              }
            </div>
          </div>

          @if (result(); as liveRes) {
            <app-size-comparison
              [originalSize]="liveRes.originalSize"
              [outputSize]="liveRes.outputSize"
              outputLabel="Live compressed size"
            />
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
                <h2 class="text-sm font-semibold text-slate-900">Compress image</h2>
                <p class="text-xs text-slate-500">
                  Live preview updates automatically, or click to re-render with current settings.
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="compressNow()"
              [disabled]="isProcessing()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isProcessing()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Compressing...</span>
              } @else {
                <svg lucideSlidersHorizontal [size]="16"></svg>
                <span>Compress Image</span>
              }
            </button>
          </div>
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as compressed) {
        <section class="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">Compressed image ready</h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ compressed.filename }} · {{ compressed.width }}×{{ compressed.height }}px ·
                  {{ formatSize(compressed.outputSize) }}
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="downloadResult()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <svg lucideDownload [size]="16"></svg>
              <span>Download Image</span>
            </button>
          </div>
        </section>
      }
    </app-tool-shell>
  `,
})
export class CompressImageComponent {
  private readonly imageTools = inject(ImageToolsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isImage = isSupportedImageFile;
  protected readonly formatSize = formatBytes;
  protected readonly formatOptions: readonly { value: ImageOutputFormat; label: string }[] = [
    { value: 'auto', label: 'Original' },
    { value: 'webp', label: 'WebP' },
    { value: 'jpeg', label: 'JPG' },
    { value: 'png', label: 'PNG' },
  ];

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly quality = signal(78);
  protected readonly maxWidthInput = signal<number | null>(null);
  protected readonly outputFormat = signal<ImageOutputFormat>('auto');
  protected readonly isProcessing = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<CompressedImageResult | null>(null);
  protected readonly previewUrl = signal<string | null>(null);

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private compressionRunId = 0;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
      }
      this.revokePreviewUrl();
    });
  }

  protected isPngLosslessHint(): boolean {
    const fmt = this.outputFormat();
    if (fmt === 'png') return true;
    if (fmt !== 'auto') return false;
    const file = this.selectedFile();
    return Boolean(file && (file.type === 'image/png' || getFileExtension(file.name) === 'png'));
  }

  async onFileSelected(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;

    this.errorMessage.set(null);
    this.selectedFile.set(file);
    await this.compressNow();
  }

  onQualityChange(nextQuality: number): void {
    this.quality.set(Number(nextQuality));
    this.scheduleLiveCompress();
  }

  onMaxWidthChange(nextValue: number | string | null): void {
    if (nextValue === null || nextValue === '') {
      this.maxWidthInput.set(null);
    } else {
      const parsed = Number(nextValue);
      this.maxWidthInput.set(Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null);
    }
    this.scheduleLiveCompress();
  }

  onFormatChange(nextFormat: ImageOutputFormat): void {
    this.outputFormat.set(nextFormat);
    this.scheduleLiveCompress();
  }

  resetFile(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.compressionRunId++;
    this.selectedFile.set(null);
    this.result.set(null);
    this.errorMessage.set(null);
    this.revokePreviewUrl();
    this.previewUrl.set(null);
  }

  async compressNow(): Promise<void> {
    const file = this.selectedFile();
    if (!file) return;

    const runId = ++this.compressionRunId;
    this.isProcessing.set(true);
    this.errorMessage.set(null);

    try {
      const compressed = await this.imageTools.compressImage(file, {
        quality: this.quality() / 100,
        maxWidth: this.maxWidthInput(),
        outputFormat: this.outputFormat(),
      });

      if (runId !== this.compressionRunId) return;

      this.revokePreviewUrl();
      this.previewUrl.set(URL.createObjectURL(compressed.blob));
      this.result.set(compressed);
    } catch (error) {
      if (runId !== this.compressionRunId) return;
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to compress the selected image.',
      );
    } finally {
      if (runId === this.compressionRunId) {
        this.isProcessing.set(false);
      }
    }
  }

  downloadResult(): void {
    const res = this.result();
    if (res) {
      downloadBlob(res.blob, res.filename);
    }
  }

  private scheduleLiveCompress(): void {
    if (!this.selectedFile()) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      void this.compressNow();
    }, 150);
  }

  private revokePreviewUrl(): void {
    const current = this.previewUrl();
    if (current) {
      URL.revokeObjectURL(current);
    }
  }
}
