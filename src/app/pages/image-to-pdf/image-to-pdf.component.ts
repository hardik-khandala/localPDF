import { Component, DestroyRef, inject, signal } from '@angular/core';
import {
  LucideArrowDown,
  LucideArrowUp,
  LucideCircleCheck,
  LucideDownload,
  LucideGripVertical,
  LucideImage,
  LucideLoaderCircle,
  LucideTrash2,
} from '@lucide/angular';
import { ProcessedFileResult } from '../../core/models/tool.models';
import { ImageToolsService } from '../../core/services/image-tools.service';
import {
  PdfMarginOption,
  PdfOrientationOption,
  PdfPageSizeOption,
  PdfToolsService,
} from '../../core/services/pdf-tools.service';
import {
  downloadBlob,
  formatBytes,
  isSupportedImageFile,
  reorderList,
} from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

interface ImagePdfItem {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
}

let nextImageItemId = 0;

@Component({
  selector: 'app-image-to-pdf',
  standalone: true,
  imports: [
    ToolShellComponent,
    FileDropzoneComponent,
    LucideGripVertical,
    LucideArrowUp,
    LucideArrowDown,
    LucideTrash2,
    LucideImage,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Image to PDF"
      description="Convert JPG, PNG, and WebP images into a single PDF with custom page size and margins."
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
          <h2 class="text-sm font-semibold text-slate-900">Upload images</h2>
        </div>

        <app-file-dropzone
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          [multiple]="true"
          [disabled]="isProcessing()"
          [validator]="isImage"
          invalidTypeMessage="Please select valid JPG, PNG, or WebP images."
          title="Drop JPG, PNG, or WebP images here, or click to browse"
          subtitle="Supports multiple images · Converted locally in browser memory"
          buttonLabel="Select images"
          (filesSelected)="onFilesAdded($event)"
          (errorOccurred)="errorMessage.set($event)"
        />
      </section>

      <!-- Step 2: Reorder & Layout Settings -->
      @if (items().length > 0) {
        <section class="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div>
            <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <span
                  class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
                >
                  2
                </span>
                <h2 class="text-sm font-semibold text-slate-900">
                  Arrange images &amp; page layout ({{ items().length }}
                  {{ items().length === 1 ? 'image' : 'images' }})
                </h2>
              </div>

              <button
                type="button"
                (click)="clearAll()"
                [disabled]="isProcessing()"
                class="text-xs font-medium text-slate-500 transition-colors hover:text-red-600 disabled:opacity-50"
              >
                Clear all
              </button>
            </div>

            <ul class="space-y-2" aria-label="Images to convert to PDF">
              @for (item of items(); track item.id; let idx = $index; let last = $last) {
                <li
                  draggable="true"
                  (dragstart)="onItemDragStart(idx)"
                  (dragover)="onItemDragOver($event, idx)"
                  (drop)="onItemDrop($event, idx)"
                  (dragend)="onItemDragEnd()"
                  class="flex items-center justify-between gap-3 rounded-xl border bg-slate-50/70 px-3 py-2.5 transition-colors"
                  [class]="
                    dragOverIndex() === idx
                      ? 'border-indigo-500 bg-indigo-50/60'
                      : 'border-slate-200'
                  "
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <span
                      class="cursor-grab text-slate-400 active:cursor-grabbing"
                      aria-hidden="true"
                    >
                      <svg lucideGripVertical [size]="16"></svg>
                    </span>

                    <img
                      [src]="item.previewUrl"
                      [alt]="item.file.name"
                      class="h-11 w-11 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                    />

                    <div class="min-w-0">
                      <p class="truncate text-sm font-medium text-slate-900">
                        {{ idx + 1 }}. {{ item.file.name }}
                      </p>
                      <p class="text-xs text-slate-500">
                        {{ item.width }}×{{ item.height }}px · {{ formatSize(item.file.size) }}
                      </p>
                    </div>
                  </div>

                  <div class="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      (click)="moveItem(idx, idx - 1)"
                      [disabled]="idx === 0 || isProcessing()"
                      class="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-30"
                      [attr.aria-label]="'Move ' + item.file.name + ' up'"
                    >
                      <svg lucideArrowUp [size]="15"></svg>
                    </button>
                    <button
                      type="button"
                      (click)="moveItem(idx, idx + 1)"
                      [disabled]="last || isProcessing()"
                      class="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-30"
                      [attr.aria-label]="'Move ' + item.file.name + ' down'"
                    >
                      <svg lucideArrowDown [size]="15"></svg>
                    </button>
                    <button
                      type="button"
                      (click)="removeItem(item.id)"
                      [disabled]="isProcessing()"
                      class="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      [attr.aria-label]="'Remove ' + item.file.name"
                    >
                      <svg lucideTrash2 [size]="15"></svg>
                    </button>
                  </div>
                </li>
              }
            </ul>

            <div role="status" aria-live="polite" class="sr-only">
              {{ liveAnnouncement() }}
            </div>
          </div>

          <!-- Page Layout Options -->
          <div class="grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-3">
            <div>
              <p class="text-xs font-semibold text-slate-700">Page size</p>
              <div class="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="setPageSize('a4')"
                  class="rounded-lg border px-3 py-2 text-xs font-medium transition-colors"
                  [class]="
                    pageSize() === 'a4'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  "
                >
                  A4
                </button>
                <button
                  type="button"
                  (click)="setPageSize('fit')"
                  class="rounded-lg border px-3 py-2 text-xs font-medium transition-colors"
                  [class]="
                    pageSize() === 'fit'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  "
                >
                  Fit to Image
                </button>
              </div>
            </div>

            <div>
              <p class="text-xs font-semibold text-slate-700">Orientation</p>
              <div class="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="setOrientation('portrait')"
                  [disabled]="pageSize() === 'fit'"
                  class="rounded-lg border px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                  [class]="
                    orientation() === 'portrait' && pageSize() === 'a4'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  "
                >
                  Portrait
                </button>
                <button
                  type="button"
                  (click)="setOrientation('landscape')"
                  [disabled]="pageSize() === 'fit'"
                  class="rounded-lg border px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                  [class]="
                    orientation() === 'landscape' && pageSize() === 'a4'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  "
                >
                  Landscape
                </button>
              </div>
            </div>

            <div>
              <p class="text-xs font-semibold text-slate-700">Margin</p>
              <div class="mt-2 grid grid-cols-3 gap-1.5">
                @for (m of marginOptions; track m.value) {
                  <button
                    type="button"
                    (click)="setMargin(m.value)"
                    class="rounded-lg border px-2 py-2 text-xs font-medium transition-colors"
                    [class]="
                      margin() === m.value
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    "
                  >
                    {{ m.label }}
                  </button>
                }
              </div>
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
                <h2 class="text-sm font-semibold text-slate-900">Generate PDF</h2>
                <p class="text-xs text-slate-500">
                  Creates a {{ items().length }}-page PDF using your selected layout.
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
                <span>Converting...</span>
              } @else {
                <svg lucideImage [size]="16"></svg>
                <span>Convert to PDF</span>
              }
            </button>
          </div>

          @if (isProcessing()) {
            <div class="mt-4 space-y-1.5">
              <progress
                class="localpdf-progress"
                [value]="progress()"
                max="100"
                aria-label="Converting images to PDF"
              ></progress>
              <p class="text-right text-xs text-slate-500">{{ progress() }}%</p>
            </div>
          }
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as converted) {
        <section class="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">PDF created</h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ converted.filename }} · {{ converted.pageCount }}
                  {{ converted.pageCount === 1 ? 'page' : 'pages' }} ·
                  {{ formatSize(converted.outputSize) }}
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
export class ImageToPdfComponent {
  private readonly pdfTools = inject(PdfToolsService);
  private readonly imageTools = inject(ImageToolsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isImage = isSupportedImageFile;
  protected readonly formatSize = formatBytes;
  protected readonly marginOptions: readonly { value: PdfMarginOption; label: string }[] = [
    { value: 'none', label: 'None' },
    { value: 'small', label: 'Small' },
    { value: 'normal', label: 'Normal' },
  ];

  protected readonly items = signal<ImagePdfItem[]>([]);
  protected readonly pageSize = signal<PdfPageSizeOption>('a4');
  protected readonly orientation = signal<PdfOrientationOption>('portrait');
  protected readonly margin = signal<PdfMarginOption>('small');
  protected readonly isProcessing = signal(false);
  protected readonly progress = signal(0);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<ProcessedFileResult | null>(null);
  protected readonly liveAnnouncement = signal('');
  protected readonly dragOverIndex = signal<number | null>(null);

  private draggedIndex: number | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const item of this.items()) {
        URL.revokeObjectURL(item.previewUrl);
      }
    });
  }

  async onFilesAdded(files: File[]): Promise<void> {
    this.errorMessage.set(null);
    this.result.set(null);

    const added: ImagePdfItem[] = [];
    for (const file of files) {
      try {
        const dims = await this.imageTools.readImageDimensions(file);
        added.push({
          id: `img-${++nextImageItemId}`,
          file,
          previewUrl: URL.createObjectURL(file),
          width: dims.width,
          height: dims.height,
        });
      } catch (error) {
        this.errorMessage.set(
          error instanceof Error ? error.message : `Unable to read image "${file.name}".`,
        );
      }
    }

    if (added.length > 0) {
      this.items.update((prev) => [...prev, ...added]);
    }
  }

  moveItem(fromIndex: number, toIndex: number): void {
    const current = this.items();
    if (toIndex < 0 || toIndex >= current.length) return;
    const movedName = current[fromIndex].file.name;
    this.items.set(reorderList(current, fromIndex, toIndex));
    this.result.set(null);
    this.liveAnnouncement.set(`Moved ${movedName} to position ${toIndex + 1} of ${current.length}.`);
  }

  removeItem(id: string): void {
    const target = this.items().find((item) => item.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    this.items.update((prev) => prev.filter((item) => item.id !== id));
    this.result.set(null);
  }

  clearAll(): void {
    for (const item of this.items()) {
      URL.revokeObjectURL(item.previewUrl);
    }
    this.items.set([]);
    this.result.set(null);
    this.errorMessage.set(null);
  }

  setPageSize(size: PdfPageSizeOption): void {
    this.pageSize.set(size);
    this.result.set(null);
  }

  setOrientation(orientation: PdfOrientationOption): void {
    this.orientation.set(orientation);
    this.result.set(null);
  }

  setMargin(margin: PdfMarginOption): void {
    this.margin.set(margin);
    this.result.set(null);
  }

  onItemDragStart(index: number): void {
    this.draggedIndex = index;
  }

  onItemDragOver(event: DragEvent, index: number): void {
    event.preventDefault();
    if (this.draggedIndex !== null && this.draggedIndex !== index) {
      this.dragOverIndex.set(index);
    }
  }

  onItemDrop(event: DragEvent, targetIndex: number): void {
    event.preventDefault();
    if (this.draggedIndex !== null && this.draggedIndex !== targetIndex) {
      this.moveItem(this.draggedIndex, targetIndex);
    }
    this.draggedIndex = null;
    this.dragOverIndex.set(null);
  }

  onItemDragEnd(): void {
    this.draggedIndex = null;
    this.dragOverIndex.set(null);
  }

  async convert(): Promise<void> {
    if (this.items().length === 0) {
      this.errorMessage.set('Please add at least one image first.');
      return;
    }

    this.errorMessage.set(null);
    this.result.set(null);
    this.isProcessing.set(true);
    this.progress.set(0);

    try {
      const output = await this.pdfTools.imagesToPdf(
        this.items().map((item) => item.file),
        {
          pageSize: this.pageSize(),
          orientation: this.orientation(),
          margin: this.margin(),
        },
        (pct) => this.progress.set(pct),
      );
      this.result.set(output);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to convert images to PDF.',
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
