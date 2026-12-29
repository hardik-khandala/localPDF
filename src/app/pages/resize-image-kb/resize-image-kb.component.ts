import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideGauge,
  LucideLoaderCircle,
} from '@lucide/angular';
import {
  ImageToolsService,
  TargetKbResizeResult,
} from '../../core/services/image-tools.service';
import { downloadBlob, formatBytes, isSupportedImageFile } from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { SizeComparisonComponent } from '../../shared/components/size-comparison/size-comparison.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

@Component({
  selector: 'app-resize-image-kb',
  standalone: true,
  imports: [
    FormsModule,
    ToolShellComponent,
    FileDropzoneComponent,
    SizeComparisonComponent,
    LucideGauge,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Target-KB Image Resizer"
      description="Shrink JPG, PNG, or WebP photos under an exact KB limit for forms, portals, and passport uploads."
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
          invalidTypeMessage="Please select a valid JPG, PNG, or WebP image."
          title="Drop a photo or scan here, or click to select"
          subtitle="Resized iteratively on an HTML5 Canvas without leaving your device"
          buttonLabel="Select image"
          (filesSelected)="onFileSelected($event)"
          (errorOccurred)="errorMessage.set($event)"
        />
      </section>

      <!-- Step 2: Settings -->
      @if (selectedFile(); as file) {
        <section class="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                2
              </span>
              <h2 class="text-sm font-semibold text-slate-900">Target size &amp; dimensions</h2>
            </div>

            <button
              type="button"
              (click)="resetFile()"
              class="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
            >
              Change image
            </button>
          </div>

          <div
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs"
          >
            <span class="truncate font-medium text-slate-900">{{ file.name }}</span>
            <span class="text-slate-600">
              {{ origWidth() }}×{{ origHeight() }}px · {{ formatSize(file.size) }}
            </span>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label for="target-kb-input" class="block text-xs font-semibold text-slate-700">
                Maximum file size (KB)
              </label>
              <input
                id="target-kb-input"
                type="number"
                min="5"
                max="10240"
                [ngModel]="targetKb()"
                (ngModelChange)="onTargetKbChange($event)"
                class="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
              <div class="mt-2 flex flex-wrap gap-1.5">
                @for (preset of kbPresets; track preset) {
                  <button
                    type="button"
                    (click)="onTargetKbChange(preset)"
                    class="rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors"
                    [class]="
                      targetKb() === preset
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    "
                  >
                    {{ preset }} KB
                  </button>
                }
              </div>
            </div>

            <div>
              <p class="text-xs font-semibold text-slate-700">Output format</p>
              <div class="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="setFormat('jpeg')"
                  class="rounded-xl border px-3 py-2 text-left transition-colors"
                  [class]="
                    format() === 'jpeg'
                      ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  "
                >
                  <p class="text-xs font-semibold text-slate-900">JPG</p>
                  <p class="text-[11px] text-slate-500">Most form portals</p>
                </button>
                <button
                  type="button"
                  (click)="setFormat('webp')"
                  class="rounded-xl border px-3 py-2 text-left transition-colors"
                  [class]="
                    format() === 'webp'
                      ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  "
                >
                  <p class="text-xs font-semibold text-slate-900">WebP</p>
                  <p class="text-[11px] text-slate-500">Higher detail/KB</p>
                </button>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label for="kb-max-width" class="block text-xs font-semibold text-slate-700">
                Max width (px, optional)
              </label>
              <input
                id="kb-max-width"
                type="number"
                min="32"
                max="10000"
                placeholder="Auto"
                [ngModel]="maxWidth()"
                (ngModelChange)="maxWidth.set(parseOptionalPx($event)); result.set(null)"
                class="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
            </div>

            <div>
              <label for="kb-max-height" class="block text-xs font-semibold text-slate-700">
                Max height (px, optional)
              </label>
              <input
                id="kb-max-height"
                type="number"
                min="32"
                max="10000"
                placeholder="Auto"
                [ngModel]="maxHeight()"
                (ngModelChange)="maxHeight.set(parseOptionalPx($event)); result.set(null)"
                class="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
            </div>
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
                <h2 class="text-sm font-semibold text-slate-900">Optimize to target KB</h2>
                <p class="text-xs text-slate-500">
                  Searches for the highest visual quality under {{ targetKb() }} KB.
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="resize()"
              [disabled]="isProcessing() || targetKb() < 5"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isProcessing()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Optimizing...</span>
              } @else {
                <svg lucideGauge [size]="16"></svg>
                <span>Resize to {{ targetKb() }} KB</span>
              }
            </button>
          </div>
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as resized) {
        <section class="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-sm font-semibold text-slate-900">Image resized</h2>
                  <span
                    class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                    [class]="
                      resized.hitTarget
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    "
                  >
                    {{
                      resized.hitTarget
                        ? 'Under ' + resized.targetKb + ' KB target'
                        : 'Smallest achievable size'
                    }}
                  </span>
                </div>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ resized.filename }} · {{ resized.width }}×{{ resized.height }}px · Quality
                  {{ resized.finalQuality }}%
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

          <app-size-comparison
            [originalSize]="resized.originalSize"
            [outputSize]="resized.outputSize"
            outputLabel="Final size"
          />

          @if (previewUrl()) {
            <div class="flex justify-center rounded-xl border border-slate-200 bg-slate-50 p-3">
              <img
                [src]="previewUrl()"
                [alt]="resized.filename"
                class="max-h-56 w-auto rounded-lg object-contain"
              />
            </div>
          }
        </section>
      }
    </app-tool-shell>
  `,
})
export class ResizeImageKbComponent {
  private readonly imageTools = inject(ImageToolsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isImage = isSupportedImageFile;
  protected readonly formatSize = formatBytes;
  protected readonly kbPresets = [20, 50, 100, 200] as const;

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly origWidth = signal(0);
  protected readonly origHeight = signal(0);
  protected readonly targetKb = signal(50);
  protected readonly maxWidth = signal<number | null>(null);
  protected readonly maxHeight = signal<number | null>(null);
  protected readonly format = signal<'jpeg' | 'webp'>('jpeg');
  protected readonly isProcessing = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<TargetKbResizeResult | null>(null);
  protected readonly previewUrl = signal<string | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => this.revokePreviewUrl());
  }

  async onFileSelected(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;

    this.errorMessage.set(null);
    this.result.set(null);
    this.revokePreviewUrl();
    this.previewUrl.set(null);

    try {
      const dims = await this.imageTools.readImageDimensions(file);
      this.selectedFile.set(file);
      this.origWidth.set(dims.width);
      this.origHeight.set(dims.height);
    } catch (error) {
      this.selectedFile.set(null);
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to read the selected image.',
      );
    }
  }

  onTargetKbChange(val: number | string): void {
    const num = Number(val);
    this.targetKb.set(Number.isFinite(num) && num > 0 ? Math.round(num) : 50);
    this.result.set(null);
  }

  setFormat(next: 'jpeg' | 'webp'): void {
    this.format.set(next);
    this.result.set(null);
  }

  parseOptionalPx(val: number | string | null): number | null {
    if (val === null || val === '') return null;
    const num = Number(val);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
  }

  resetFile(): void {
    this.revokePreviewUrl();
    this.previewUrl.set(null);
    this.selectedFile.set(null);
    this.result.set(null);
    this.errorMessage.set(null);
  }

  async resize(): Promise<void> {
    const file = this.selectedFile();
    if (!file) return;

    this.errorMessage.set(null);
    this.result.set(null);
    this.isProcessing.set(true);

    try {
      const resized = await this.imageTools.resizeImageToTargetKb(file, {
        targetKb: this.targetKb(),
        maxWidth: this.maxWidth(),
        maxHeight: this.maxHeight(),
        format: this.format(),
      });
      this.revokePreviewUrl();
      this.previewUrl.set(URL.createObjectURL(resized.blob));
      this.result.set(resized);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to resize this image.',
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

  private revokePreviewUrl(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
  }
}
