import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideLoaderCircle,
  LucideRefreshCw,
  LucideTrash2,
} from '@lucide/angular';
import { ConvertedImageItem, ImageToolsService } from '../../core/services/image-tools.service';
import {
  downloadBlob,
  formatBytes,
  getFileExtension,
  isSupportedImageFile,
} from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

interface QueuedConvertImage {
  id: string;
  file: File;
  previewUrl: string;
  extLabel: string;
}

interface ConvertedImageView extends ConvertedImageItem {
  previewUrl: string;
}

let nextConvertItemId = 0;

@Component({
  selector: 'app-convert-image',
  standalone: true,
  imports: [
    FormsModule,
    ToolShellComponent,
    FileDropzoneComponent,
    LucideTrash2,
    LucideRefreshCw,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Image Format Converter"
      description="Batch convert JPG, PNG, and WebP images right in your browser and download individually or as a ZIP."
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
          <h2 class="text-sm font-semibold text-slate-900">Upload images to convert</h2>
        </div>

        <app-file-dropzone
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          [multiple]="true"
          [disabled]="isConverting()"
          [validator]="isImage"
          invalidTypeMessage="Please select valid JPG, PNG, or WebP images."
          title="Drop JPG, PNG, or WebP images here, or click to add"
          subtitle="Supports batch conversion · Processed locally on an HTML5 Canvas"
          buttonLabel="Select images"
          (filesSelected)="onFilesAdded($event)"
          (errorOccurred)="errorMessage.set($event)"
        />
      </section>

      <!-- Step 2: Queue & Format Settings -->
      @if (queue().length > 0) {
        <section class="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                2
              </span>
              <h2 class="text-sm font-semibold text-slate-900">
                Choose output format ({{ queue().length }}
                {{ queue().length === 1 ? 'image' : 'images' }})
              </h2>
            </div>

            <button
              type="button"
              (click)="clearAll()"
              [disabled]="isConverting()"
              class="text-xs font-medium text-slate-500 transition-colors hover:text-red-600"
            >
              Clear all
            </button>
          </div>

          <ul class="space-y-2" aria-label="Images queued for conversion">
            @for (item of queue(); track item.id) {
              <li
                class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <img
                    [src]="item.previewUrl"
                    [alt]="item.file.name"
                    class="h-10 w-10 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                  />
                  <div class="min-w-0">
                    <p class="truncate text-sm font-medium text-slate-900">{{ item.file.name }}</p>
                    <p class="text-xs text-slate-500">
                      {{ item.extLabel }} · {{ formatSize(item.file.size) }}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  (click)="removeItem(item.id)"
                  [disabled]="isConverting()"
                  class="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                  [attr.aria-label]="'Remove ' + item.file.name"
                >
                  <svg lucideTrash2 [size]="15"></svg>
                </button>
              </li>
            }
          </ul>

          <div class="grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
            <div>
              <p class="text-xs font-semibold text-slate-700">Convert all to</p>
              <div class="mt-2 grid grid-cols-3 gap-2">
                @for (fmt of formatOptions; track fmt.value) {
                  <button
                    type="button"
                    (click)="setTargetFormat(fmt.value)"
                    class="rounded-xl border px-3 py-2.5 text-left transition-colors"
                    [class]="
                      targetFormat() === fmt.value
                        ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    "
                  >
                    <p class="text-xs font-semibold text-slate-900">{{ fmt.label }}</p>
                    <p class="text-[11px] text-slate-500">{{ fmt.hint }}</p>
                  </button>
                }
              </div>
            </div>

            <div>
              @if (targetFormat() !== 'png') {
                <div class="flex items-center justify-between text-xs">
                  <label for="convert-quality" class="font-semibold text-slate-700">
                    {{ targetFormat() === 'jpeg' ? 'JPG' : 'WebP' }} quality
                  </label>
                  <span class="font-semibold text-indigo-600">{{ quality() }}%</span>
                </div>
                <input
                  id="convert-quality"
                  type="range"
                  min="40"
                  max="100"
                  step="2"
                  [ngModel]="quality()"
                  (ngModelChange)="quality.set($event); clearConverted()"
                  class="mt-3 w-full cursor-pointer"
                />
              } @else {
                <p class="text-xs font-semibold text-slate-700">Compression</p>
                <p class="mt-2 text-xs text-slate-500">
                  PNG exports lossless quality with transparency preserved.
                </p>
              }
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
                <h2 class="text-sm font-semibold text-slate-900">Convert images</h2>
                <p class="text-xs text-slate-500">
                  Converts {{ queue().length }}
                  {{ queue().length === 1 ? 'image' : 'images' }} to
                  {{ targetFormat().toUpperCase() }}.
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="convert()"
              [disabled]="isConverting()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isConverting()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Converting...</span>
              } @else {
                <svg lucideRefreshCw [size]="16"></svg>
                <span>Convert Images</span>
              }
            </button>
          </div>

          @if (isConverting()) {
            <div class="mt-4 space-y-1.5">
              <progress
                class="localpdf-progress"
                [value]="progress()"
                max="100"
                aria-label="Converting images"
              ></progress>
              <p class="text-right text-xs text-slate-500">{{ progress() }}% complete</p>
            </div>
          }
        </section>
      }

      <!-- Step 4: Download -->
      @if (converted().length > 0) {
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
                  Converted {{ converted().length }}
                  {{ converted().length === 1 ? 'image' : 'images' }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  Save individual files or download the full batch as a ZIP archive.
                </p>
              </div>
            </div>

            @if (converted().length > 1) {
              <button
                type="button"
                (click)="downloadAllZip()"
                [disabled]="isZipping()"
                class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
              >
                <svg lucideDownload [size]="16"></svg>
                <span>{{ isZipping() ? 'Creating ZIP...' : 'Download All as ZIP' }}</span>
              </button>
            }
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            @for (item of converted(); track item.filename + $index) {
              <div
                class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <img
                    [src]="item.previewUrl"
                    [alt]="item.filename"
                    class="h-11 w-11 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                  />
                  <div class="min-w-0">
                    <p class="truncate text-xs font-semibold text-slate-900">
                      {{ item.filename }}
                    </p>
                    <p class="text-[11px] text-slate-500">
                      {{ item.width }}×{{ item.height }} · {{ formatSize(item.outputSize) }}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  (click)="downloadSingle(item)"
                  class="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600"
                >
                  <svg lucideDownload [size]="13"></svg>
                  <span>Save</span>
                </button>
              </div>
            }
          </div>
        </section>
      }
    </app-tool-shell>
  `,
})
export class ConvertImageComponent {
  private readonly imageTools = inject(ImageToolsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isImage = isSupportedImageFile;
  protected readonly formatSize = formatBytes;
  protected readonly formatOptions = [
    { value: 'jpeg', label: 'JPG', hint: 'Universal photo' },
    { value: 'png', label: 'PNG', hint: 'Lossless' },
    { value: 'webp', label: 'WebP', hint: 'Modern web' },
  ] as const;

  protected readonly queue = signal<QueuedConvertImage[]>([]);
  protected readonly targetFormat = signal<'jpeg' | 'png' | 'webp'>('webp');
  protected readonly quality = signal(88);
  protected readonly isConverting = signal(false);
  protected readonly isZipping = signal(false);
  protected readonly progress = signal(0);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly converted = signal<ConvertedImageView[]>([]);

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const item of this.queue()) URL.revokeObjectURL(item.previewUrl);
      for (const item of this.converted()) URL.revokeObjectURL(item.previewUrl);
    });
  }

  onFilesAdded(files: File[]): void {
    this.errorMessage.set(null);
    this.clearConverted();

    const added: QueuedConvertImage[] = files.map((file) => ({
      id: `conv-${++nextConvertItemId}`,
      file,
      previewUrl: URL.createObjectURL(file),
      extLabel: (getFileExtension(file.name) || 'IMG').toUpperCase(),
    }));
    this.queue.update((prev) => [...prev, ...added]);
  }

  removeItem(id: string): void {
    const target = this.queue().find((q) => q.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    this.queue.update((prev) => prev.filter((q) => q.id !== id));
    this.clearConverted();
  }

  clearAll(): void {
    for (const item of this.queue()) URL.revokeObjectURL(item.previewUrl);
    this.queue.set([]);
    this.clearConverted();
    this.errorMessage.set(null);
  }

  setTargetFormat(fmt: 'jpeg' | 'png' | 'webp'): void {
    this.targetFormat.set(fmt);
    this.clearConverted();
  }

  clearConverted(): void {
    for (const item of this.converted()) URL.revokeObjectURL(item.previewUrl);
    this.converted.set([]);
  }

  async convert(): Promise<void> {
    const items = this.queue();
    if (items.length === 0) return;

    this.errorMessage.set(null);
    this.clearConverted();
    this.isConverting.set(true);
    this.progress.set(0);

    const results: ConvertedImageView[] = [];
    try {
      for (let i = 0; i < items.length; i++) {
        const res = await this.imageTools.convertImageFormat(
          items[i].file,
          this.targetFormat(),
          this.quality() / 100,
        );
        results.push({
          ...res,
          previewUrl: URL.createObjectURL(res.blob),
        });
        this.progress.set(Math.round(((i + 1) / items.length) * 100));
      }
      this.converted.set(results);
    } catch (error) {
      for (const res of results) URL.revokeObjectURL(res.previewUrl);
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to convert selected images.',
      );
    } finally {
      this.isConverting.set(false);
    }
  }

  downloadSingle(item: ConvertedImageView): void {
    downloadBlob(item.blob, item.filename);
  }

  async downloadAllZip(): Promise<void> {
    const items = this.converted();
    if (items.length === 0) return;
    this.isZipping.set(true);
    try {
      const zipBlob = await this.imageTools.createConvertedZip(items);
      downloadBlob(zipBlob, 'converted-images.zip');
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to build ZIP archive.',
      );
    } finally {
      this.isZipping.set(false);
    }
  }
}
