import { Component, DestroyRef, inject, signal } from '@angular/core';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideCircleCheck,
  LucideDownload,
  LucideFileText,
  LucideLayoutGrid,
  LucideLoaderCircle,
  LucideRotateCcw,
  LucideRotateCw,
  LucideTrash2,
} from '@lucide/angular';
import { ProcessedFileResult } from '../../core/models/tool.models';
import { PdfToolsService } from '../../core/services/pdf-tools.service';
import { downloadBlob, formatBytes, isPdfFile, reorderList } from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

interface OrganizedPageCard {
  id: string;
  sourcePageIndex: number;
  originalPageNumber: number;
  previewUrl: string;
  rotationDelta: number;
}

@Component({
  selector: 'app-organize-pdf',
  standalone: true,
  imports: [
    ToolShellComponent,
    FileDropzoneComponent,
    LucideFileText,
    LucideRotateCcw,
    LucideRotateCw,
    LucideArrowLeft,
    LucideArrowRight,
    LucideTrash2,
    LucideLayoutGrid,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Organize PDF"
      description="Rotate, delete, and reorder individual PDF pages with instant local thumbnail previews."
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
          [disabled]="isRenderingThumbs() || isSaving()"
          [validator]="isPdf"
          invalidTypeMessage="Please select a valid PDF file (.pdf)."
          title="Drop a PDF file here, or click to select"
          subtitle="Page thumbnails render locally using PDF.js"
          buttonLabel="Select PDF file"
          (filesSelected)="onFileSelected($event)"
          (errorOccurred)="errorMessage.set($event)"
        />

        @if (isRenderingThumbs()) {
          <div class="mt-4 space-y-1.5">
            <progress
              class="localpdf-progress"
              [value]="renderProgress()"
              max="100"
              aria-label="Rendering PDF thumbnails"
            ></progress>
            <p class="text-right text-xs text-slate-500">
              Rendering page previews ({{ renderProgress() }}%)...
            </p>
          </div>
        }
      </section>

      <!-- Step 2: Organize Thumbnails -->
      @if (pages().length > 0) {
        <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                2
              </span>
              <h2 class="text-sm font-semibold text-slate-900">
                Organize pages ({{ pages().length }} remaining)
              </h2>
            </div>

            <div class="flex items-center gap-3">
              <button
                type="button"
                (click)="resetPages()"
                [disabled]="isSaving()"
                class="text-xs font-medium text-indigo-600 transition-colors hover:text-indigo-700"
              >
                Reset pages
              </button>
              <button
                type="button"
                (click)="clearFile()"
                [disabled]="isSaving()"
                class="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
              >
                Change file
              </button>
            </div>
          </div>

          @if (selectedFile(); as file) {
            <div
              class="mb-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5"
            >
              <svg lucideFileText [size]="17" class="shrink-0 text-indigo-600"></svg>
              <p class="truncate text-xs font-medium text-slate-700">
                {{ file.name }} · {{ formatSize(file.size) }} · Drag cards or use arrows to reorder
              </p>
            </div>
          }

          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            @for (page of pages(); track page.id; let idx = $index; let last = $last) {
              <div
                draggable="true"
                (dragstart)="onDragStart(idx)"
                (dragover)="onDragOver($event, idx)"
                (drop)="onDrop($event, idx)"
                (dragend)="onDragEnd()"
                class="flex flex-col rounded-xl border bg-slate-50 p-2.5 transition-colors"
                [class]="
                  dragOverIndex() === idx
                    ? 'border-indigo-600 bg-indigo-50/50'
                    : 'border-slate-200'
                "
              >
                <div
                  class="flex h-40 items-center justify-center overflow-hidden rounded-lg bg-white p-2 ring-1 ring-slate-200/80"
                >
                  <img
                    [src]="page.previewUrl"
                    [alt]="'Original page ' + page.originalPageNumber"
                    class="max-h-full max-w-full object-contain transition-transform duration-200"
                    [style.transform]="'rotate(' + page.rotationDelta + 'deg)'"
                  />
                </div>

                <div class="mt-2 flex items-center justify-between text-xs">
                  <span class="font-semibold text-slate-800">
                    #{{ idx + 1 }}
                    <span class="font-normal text-slate-400">
                      (p.{{ page.originalPageNumber }})
                    </span>
                  </span>
                  @if (normalizedAngle(page.rotationDelta) !== 0) {
                    <span class="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                      {{ normalizedAngle(page.rotationDelta) }}°
                    </span>
                  }
                </div>

                <div class="mt-2 flex items-center justify-between gap-1 border-t border-slate-200 pt-2">
                  <div class="flex items-center gap-0.5">
                    <button
                      type="button"
                      (click)="rotatePage(page.id, -90)"
                      [disabled]="isSaving()"
                      class="rounded p-1 text-slate-600 transition-colors hover:bg-white hover:text-indigo-600"
                      [attr.aria-label]="'Rotate page ' + (idx + 1) + ' left'"
                    >
                      <svg lucideRotateCcw [size]="14"></svg>
                    </button>
                    <button
                      type="button"
                      (click)="rotatePage(page.id, 90)"
                      [disabled]="isSaving()"
                      class="rounded p-1 text-slate-600 transition-colors hover:bg-white hover:text-indigo-600"
                      [attr.aria-label]="'Rotate page ' + (idx + 1) + ' right'"
                    >
                      <svg lucideRotateCw [size]="14"></svg>
                    </button>
                  </div>

                  <div class="flex items-center gap-0.5">
                    <button
                      type="button"
                      (click)="movePage(idx, idx - 1)"
                      [disabled]="idx === 0 || isSaving()"
                      class="rounded p-1 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-30"
                      [attr.aria-label]="'Move page ' + (idx + 1) + ' earlier'"
                    >
                      <svg lucideArrowLeft [size]="14"></svg>
                    </button>
                    <button
                      type="button"
                      (click)="movePage(idx, idx + 1)"
                      [disabled]="last || isSaving()"
                      class="rounded p-1 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-30"
                      [attr.aria-label]="'Move page ' + (idx + 1) + ' later'"
                    >
                      <svg lucideArrowRight [size]="14"></svg>
                    </button>
                    <button
                      type="button"
                      (click)="deletePage(page.id)"
                      [disabled]="pages().length <= 1 || isSaving()"
                      class="rounded p-1 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      [attr.aria-label]="'Delete page ' + (idx + 1)"
                    >
                      <svg lucideTrash2 [size]="14"></svg>
                    </button>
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
                <h2 class="text-sm font-semibold text-slate-900">Rebuild organized PDF</h2>
                <p class="text-xs text-slate-500">
                  Exports {{ pages().length }} {{ pages().length === 1 ? 'page' : 'pages' }} with
                  your order and rotations.
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="save()"
              [disabled]="isSaving() || pages().length === 0"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isSaving()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Saving...</span>
              } @else {
                <svg lucideLayoutGrid [size]="16"></svg>
                <span>Save Organized PDF</span>
              }
            </button>
          </div>
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as organized) {
        <section class="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">Organized PDF ready</h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ organized.filename }} · {{ organized.pageCount }} pages ·
                  {{ formatSize(organized.outputSize) }}
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="downloadResult()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <svg lucideDownload [size]="16"></svg>
              <span>Download Organized PDF</span>
            </button>
          </div>
        </section>
      }
    </app-tool-shell>
  `,
})
export class OrganizePdfComponent {
  private readonly pdfTools = inject(PdfToolsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isPdf = isPdfFile;
  protected readonly formatSize = formatBytes;

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly pages = signal<OrganizedPageCard[]>([]);
  protected readonly isRenderingThumbs = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly renderProgress = signal(0);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<ProcessedFileResult | null>(null);
  protected readonly dragOverIndex = signal<number | null>(null);

  private initialPages: OrganizedPageCard[] = [];
  private draggedIndex: number | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.revokeAllUrls());
  }

  async onFileSelected(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;

    this.errorMessage.set(null);
    this.result.set(null);
    this.revokeAllUrls();
    this.pages.set([]);
    this.initialPages = [];
    this.isRenderingThumbs.set(true);
    this.renderProgress.set(0);

    try {
      const thumbs = await this.pdfTools.renderPdfThumbnails(file, 0.45, (pct) =>
        this.renderProgress.set(pct),
      );
      const cards: OrganizedPageCard[] = thumbs.map((thumb) => ({
        id: `org-page-${thumb.pageNumber}`,
        sourcePageIndex: thumb.pageNumber - 1,
        originalPageNumber: thumb.pageNumber,
        previewUrl: URL.createObjectURL(thumb.blob),
        rotationDelta: 0,
      }));
      this.selectedFile.set(file);
      this.initialPages = cards;
      this.pages.set(cards.map((c) => ({ ...c })));
    } catch (error) {
      this.selectedFile.set(null);
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to read pages from this PDF.',
      );
    } finally {
      this.isRenderingThumbs.set(false);
    }
  }

  rotatePage(id: string, delta: number): void {
    this.pages.update((list) =>
      list.map((page) =>
        page.id === id ? { ...page, rotationDelta: page.rotationDelta + delta } : page,
      ),
    );
    this.result.set(null);
  }

  movePage(fromIndex: number, toIndex: number): void {
    this.pages.update((list) => reorderList(list, fromIndex, toIndex));
    this.result.set(null);
  }

  deletePage(id: string): void {
    if (this.pages().length <= 1) {
      this.errorMessage.set('A PDF must keep at least 1 page.');
      return;
    }
    this.pages.update((list) => list.filter((p) => p.id !== id));
    this.result.set(null);
  }

  resetPages(): void {
    this.pages.set(this.initialPages.map((c) => ({ ...c, rotationDelta: 0 })));
    this.result.set(null);
    this.errorMessage.set(null);
  }

  clearFile(): void {
    this.revokeAllUrls();
    this.selectedFile.set(null);
    this.pages.set([]);
    this.initialPages = [];
    this.result.set(null);
    this.errorMessage.set(null);
  }

  normalizedAngle(delta: number): number {
    return ((delta % 360) + 360) % 360;
  }

  onDragStart(index: number): void {
    this.draggedIndex = index;
  }

  onDragOver(event: DragEvent, index: number): void {
    event.preventDefault();
    if (this.draggedIndex !== null && this.draggedIndex !== index) {
      this.dragOverIndex.set(index);
    }
  }

  onDrop(event: DragEvent, targetIndex: number): void {
    event.preventDefault();
    if (this.draggedIndex !== null && this.draggedIndex !== targetIndex) {
      this.movePage(this.draggedIndex, targetIndex);
    }
    this.draggedIndex = null;
    this.dragOverIndex.set(null);
  }

  onDragEnd(): void {
    this.draggedIndex = null;
    this.dragOverIndex.set(null);
  }

  async save(): Promise<void> {
    const file = this.selectedFile();
    if (!file) return;

    this.errorMessage.set(null);
    this.result.set(null);
    this.isSaving.set(true);

    try {
      const organized = await this.pdfTools.organizePdf(
        file,
        this.pages().map((p) => ({
          sourcePageIndex: p.sourcePageIndex,
          rotationDelta: this.normalizedAngle(p.rotationDelta),
        })),
      );
      this.result.set(organized);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to save organized PDF.',
      );
    } finally {
      this.isSaving.set(false);
    }
  }

  downloadResult(): void {
    const res = this.result();
    if (res) {
      downloadBlob(res.blob, res.filename);
    }
  }

  private revokeAllUrls(): void {
    for (const card of this.initialPages) {
      URL.revokeObjectURL(card.previewUrl);
    }
  }
}
