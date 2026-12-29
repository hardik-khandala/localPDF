import { Component, computed, inject, signal } from '@angular/core';
import {
  LucideArrowDown,
  LucideArrowUp,
  LucideCircleCheck,
  LucideDownload,
  LucideFileText,
  LucideGripVertical,
  LucideLoaderCircle,
  LucideTrash2,
} from '@lucide/angular';
import { ProcessedFileResult } from '../../core/models/tool.models';
import { PdfToolsService } from '../../core/services/pdf-tools.service';
import {
  downloadBlob,
  formatBytes,
  isPdfFile,
  reorderList,
} from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

interface MergePdfItem {
  id: string;
  file: File;
  pageCount: number;
}

let nextMergeItemId = 0;

@Component({
  selector: 'app-merge-pdf',
  standalone: true,
  imports: [
    ToolShellComponent,
    FileDropzoneComponent,
    LucideFileText,
    LucideGripVertical,
    LucideArrowUp,
    LucideArrowDown,
    LucideTrash2,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Merge PDF"
      description="Combine multiple PDFs into one document. Reorder files before merging."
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
          <h2 class="text-sm font-semibold text-slate-900">Upload PDF files</h2>
        </div>

        <app-file-dropzone
          accept=".pdf,application/pdf"
          [multiple]="true"
          [disabled]="isProcessing()"
          [validator]="isPdf"
          invalidTypeMessage="Please select valid PDF files (.pdf)."
          title="Drop PDF files here, or click to add"
          subtitle="Supports multiple PDF documents · Processed locally in browser memory"
          buttonLabel="Select PDF files"
          (filesSelected)="onFilesAdded($event)"
          (errorOccurred)="errorMessage.set($event)"
        />
      </section>

      <!-- Step 2: Reorder / Preview -->
      @if (items().length > 0) {
        <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                2
              </span>
              <h2 class="text-sm font-semibold text-slate-900">
                Arrange file order ({{ items().length }} files · {{ totalPages() }} pages)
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

          <ul class="space-y-2" aria-label="PDF files to merge">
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

                  <div
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600 ring-1 ring-slate-200"
                  >
                    <svg lucideFileText [size]="17"></svg>
                  </div>

                  <div class="min-w-0">
                    <p class="truncate text-sm font-medium text-slate-900">
                      {{ idx + 1 }}. {{ item.file.name }}
                    </p>
                    <p class="text-xs text-slate-500">
                      {{ item.pageCount }} {{ item.pageCount === 1 ? 'page' : 'pages' }} ·
                      {{ formatSize(item.file.size) }}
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
                <h2 class="text-sm font-semibold text-slate-900">Combine documents</h2>
                <p class="text-xs text-slate-500">
                  @if (items().length < 2) {
                    Add at least one more PDF to enable merging.
                  } @else {
                    Ready to merge {{ items().length }} PDFs ({{ totalPages() }} total pages).
                  }
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="merge()"
              [disabled]="items().length < 2 || isProcessing()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isProcessing()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Merging...</span>
              } @else {
                <span>Merge PDF</span>
              }
            </button>
          </div>

          @if (isProcessing()) {
            <div class="mt-4 space-y-1.5">
              <progress
                class="localpdf-progress"
                [value]="progress()"
                max="100"
                aria-label="Merging PDFs"
              ></progress>
              <p class="text-right text-xs text-slate-500">{{ progress() }}%</p>
            </div>
          }
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as merged) {
        <section class="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">Your merged PDF is ready</h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ merged.filename }} · {{ merged.pageCount }} pages ·
                  {{ formatSize(merged.outputSize) }}
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="downloadResult()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <svg lucideDownload [size]="16"></svg>
              <span>Download Merged PDF</span>
            </button>
          </div>
        </section>
      }
    </app-tool-shell>
  `,
})
export class MergePdfComponent {
  private readonly pdfTools = inject(PdfToolsService);

  protected readonly isPdf = isPdfFile;
  protected readonly formatSize = formatBytes;

  protected readonly items = signal<MergePdfItem[]>([]);
  protected readonly isProcessing = signal(false);
  protected readonly progress = signal(0);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<ProcessedFileResult | null>(null);
  protected readonly liveAnnouncement = signal('');
  protected readonly dragOverIndex = signal<number | null>(null);

  private draggedIndex: number | null = null;

  protected readonly totalPages = computed(() =>
    this.items().reduce((sum, item) => sum + item.pageCount, 0),
  );

  async onFilesAdded(files: File[]): Promise<void> {
    this.errorMessage.set(null);
    this.result.set(null);

    const validated: MergePdfItem[] = [];
    for (const file of files) {
      try {
        const info = await this.pdfTools.inspectPdf(file);
        validated.push({
          id: `merge-${++nextMergeItemId}`,
          file,
          pageCount: info.pageCount,
        });
      } catch (error) {
        this.errorMessage.set(
          error instanceof Error ? error.message : `Unable to read "${file.name}".`,
        );
      }
    }

    if (validated.length > 0) {
      this.items.update((prev) => [...prev, ...validated]);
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
    this.items.update((prev) => prev.filter((item) => item.id !== id));
    this.result.set(null);
  }

  clearAll(): void {
    this.items.set([]);
    this.result.set(null);
    this.errorMessage.set(null);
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

  async merge(): Promise<void> {
    if (this.items().length < 2) {
      this.errorMessage.set('Please add at least 2 PDF files before merging.');
      return;
    }

    this.errorMessage.set(null);
    this.result.set(null);
    this.isProcessing.set(true);
    this.progress.set(0);

    try {
      const files = this.items().map((item) => item.file);
      const merged = await this.pdfTools.mergePdfs(files, (pct) => this.progress.set(pct));
      this.result.set(merged);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'An unexpected error occurred while merging.',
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
