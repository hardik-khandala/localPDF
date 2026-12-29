import {
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideCircleCheck,
  LucideDownload,
  LucideEraser,
  LucideLoaderCircle,
  LucidePenTool,
  LucideUpload,
} from '@lucide/angular';
import { ProcessedFileResult } from '../../core/models/tool.models';
import { ImageToolsService } from '../../core/services/image-tools.service';
import { PdfToolsService } from '../../core/services/pdf-tools.service';
import {
  downloadBlob,
  formatBytes,
  getFileExtension,
  isPdfFile,
} from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

type SignatureSourceMode = 'draw' | 'upload';

@Component({
  selector: 'app-sign-pdf',
  standalone: true,
  imports: [
    FormsModule,
    ToolShellComponent,
    FileDropzoneComponent,
    LucidePenTool,
    LucideEraser,
    LucideUpload,
    LucideArrowLeft,
    LucideArrowRight,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Sign PDF"
      description="Draw a signature or upload an image, position it directly on the page preview, and export."
      badge="100% Client-Side"
      [errorMessage]="errorMessage()"
      (clearError)="errorMessage.set(null)"
    >
      <!-- Step 1: Upload PDF -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div class="mb-4 flex items-center gap-2.5">
          <span
            class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
          >
            1
          </span>
          <h2 class="text-sm font-semibold text-slate-900">Upload PDF to sign</h2>
        </div>

        <app-file-dropzone
          accept=".pdf,application/pdf"
          [multiple]="false"
          [disabled]="isLoadingPreview() || isSigning()"
          [validator]="isPdf"
          invalidTypeMessage="Please choose a valid PDF file (.pdf)."
          title="Drop a PDF file here, or click to select"
          subtitle="Page preview is rendered locally via PDF.js"
          buttonLabel="Select PDF file"
          (filesSelected)="onPdfSelected($event)"
          (errorOccurred)="errorMessage.set($event)"
        />
      </section>

      <!-- Step 2: Signature & Placement -->
      @if (selectedPdf(); as file) {
        <section class="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                2
              </span>
              <h2 class="text-sm font-semibold text-slate-900">
                Create signature &amp; place on page
              </h2>
            </div>

            <button
              type="button"
              (click)="resetAll()"
              class="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
            >
              Change PDF
            </button>
          </div>

          <!-- Signature Mode Toggle -->
          <div class="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              (click)="setSignatureMode('draw')"
              class="rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
              [class]="
                signatureMode() === 'draw'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              "
            >
              Draw Signature
            </button>
            <button
              type="button"
              (click)="setSignatureMode('upload')"
              class="rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
              [class]="
                signatureMode() === 'upload'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              "
            >
              Upload Image (PNG/JPG)
            </button>
          </div>

          @if (signatureMode() === 'draw') {
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-medium text-slate-600">Ink color:</span>
                  <button
                    type="button"
                    (click)="setInkColor('#0f172a')"
                    class="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
                    [class]="
                      inkColor() === '#0f172a'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-700'
                    "
                  >
                    <span class="h-2.5 w-2.5 rounded-full bg-slate-900"></span>
                    Black
                  </button>
                  <button
                    type="button"
                    (click)="setInkColor('#1d4ed8')"
                    class="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
                    [class]="
                      inkColor() === '#1d4ed8'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-700'
                    "
                  >
                    <span class="h-2.5 w-2.5 rounded-full bg-blue-700"></span>
                    Blue
                  </button>
                </div>

                <button
                  type="button"
                  (click)="clearSignaturePad()"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                >
                  <svg lucideEraser [size]="13"></svg>
                  <span>Clear pad</span>
                </button>
              </div>

              <div class="overflow-hidden rounded-xl border border-slate-300 bg-slate-50/50">
                <canvas
                  #signaturePad
                  width="640"
                  height="200"
                  (pointerdown)="onPadPointerDown($event)"
                  (pointermove)="onPadPointerMove($event)"
                  (pointerup)="onPadPointerUp($event)"
                  (pointercancel)="onPadPointerUp($event)"
                  class="block h-40 w-full touch-none cursor-crosshair bg-white"
                  aria-label="Draw your signature here"
                ></canvas>
              </div>
              <p class="text-[11px] text-slate-500">
                Draw inside the box above, then drag or click on the page preview below to position.
              </p>
            </div>
          } @else {
            <div class="flex flex-wrap items-center gap-4">
              <label
                class="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-400 hover:text-indigo-600"
              >
                <input
                  type="file"
                  accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                  class="sr-only"
                  (change)="onSignatureFileChange($event)"
                />
                <svg lucideUpload [size]="15"></svg>
                <span>Choose PNG or JPG signature</span>
              </label>
              @if (uploadedSigName()) {
                <span class="text-xs text-slate-600">Loaded: {{ uploadedSigName() }}</span>
              }
            </div>
          }

          <!-- Placement Controls & Page Preview -->
          <div class="space-y-3 border-t border-slate-200 pt-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="changePage(currentPage() - 1)"
                  [disabled]="currentPage() <= 1 || isLoadingPreview()"
                  class="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <svg lucideArrowLeft [size]="15"></svg>
                </button>
                <span class="text-xs font-medium text-slate-700">
                  Page {{ currentPage() }} of {{ pageCount() }}
                </span>
                <button
                  type="button"
                  (click)="changePage(currentPage() + 1)"
                  [disabled]="currentPage() >= pageCount() || isLoadingPreview()"
                  class="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Next page"
                >
                  <svg lucideArrowRight [size]="15"></svg>
                </button>
              </div>

              <div class="flex items-center gap-3">
                <label for="sig-size-slider" class="text-xs font-medium text-slate-600">
                  Signature size: {{ Math.round(sigWidthRatio() * 100) }}%
                </label>
                <input
                  id="sig-size-slider"
                  type="range"
                  min="10"
                  max="60"
                  step="1"
                  [ngModel]="Math.round(sigWidthRatio() * 100)"
                  (ngModelChange)="onSizeSliderChange($event)"
                  class="w-32 cursor-pointer"
                />
              </div>
            </div>

            <div
              class="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-4"
            >
              @if (pagePreviewUrl()) {
                <div
                  #pageContainer
                  (click)="onPreviewClick($event)"
                  class="relative inline-block max-w-full select-none shadow-sm"
                >
                  <img
                    [src]="pagePreviewUrl()"
                    [alt]="file.name + ' page ' + currentPage()"
                    draggable="false"
                    class="block max-h-[540px] w-auto max-w-full rounded bg-white"
                  />

                  @if (activeSignatureUrl(); as sigUrl) {
                    <div
                      (pointerdown)="onSigDragStart($event)"
                      (pointermove)="onSigDragMove($event)"
                      (pointerup)="onSigDragEnd($event)"
                      (pointercancel)="onSigDragEnd($event)"
                      (click)="$event.stopPropagation()"
                      class="absolute cursor-move touch-none rounded border-2 border-dashed border-indigo-600 bg-indigo-50/15"
                      [style.left.%]="sigXRatio() * 100"
                      [style.top.%]="sigYRatio() * 100"
                      [style.width.%]="sigWidthRatio() * 100"
                      [style.height.%]="sigHeightRatio() * 100"
                      title="Drag to position signature"
                    >
                      <img
                        [src]="sigUrl"
                        alt="Placed signature preview"
                        draggable="false"
                        class="h-full w-full object-contain pointer-events-none"
                      />
                    </div>
                  }
                </div>
              } @else if (isLoadingPreview()) {
                <div class="flex h-64 items-center gap-2 text-xs text-slate-500">
                  <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                  <span>Rendering page preview...</span>
                </div>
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
                <h2 class="text-sm font-semibold text-slate-900">Embed signature</h2>
                <p class="text-xs text-slate-500">
                  @if (hasSignature()) {
                    Places signature on page {{ currentPage() }} of {{ pageCount() }}.
                  } @else {
                    Draw or upload a signature above to continue.
                  }
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="applySignature()"
              [disabled]="!hasSignature() || isSigning()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isSigning()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Signing...</span>
              } @else {
                <svg lucidePenTool [size]="16"></svg>
                <span>Sign PDF</span>
              }
            </button>
          </div>
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as signed) {
        <section class="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">Signed PDF ready</h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ signed.filename }} · {{ signed.pageCount }} pages ·
                  {{ formatSize(signed.outputSize) }}
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="downloadResult()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <svg lucideDownload [size]="16"></svg>
              <span>Download Signed PDF</span>
            </button>
          </div>
        </section>
      }
    </app-tool-shell>
  `,
})
export class SignPdfComponent {
  @ViewChild('signaturePad') private signaturePadRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('pageContainer') private pageContainerRef?: ElementRef<HTMLDivElement>;

  private readonly pdfTools = inject(PdfToolsService);
  private readonly imageTools = inject(ImageToolsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly Math = Math;
  protected readonly isPdf = isPdfFile;
  protected readonly formatSize = formatBytes;

  protected readonly selectedPdf = signal<File | null>(null);
  protected readonly pageCount = signal(0);
  protected readonly currentPage = signal(1);
  protected readonly pagePreviewUrl = signal<string | null>(null);
  protected readonly pagePreviewWidth = signal(1);
  protected readonly pagePreviewHeight = signal(1);
  protected readonly isLoadingPreview = signal(false);

  protected readonly signatureMode = signal<SignatureSourceMode>('draw');
  protected readonly inkColor = signal('#0f172a');
  protected readonly uploadedSigName = signal<string | null>(null);
  private drawnSigBlob: Blob | null = null;
  private drawnSigUrl = signal<string | null>(null);
  private uploadedSigBlob: Blob | null = null;
  private uploadedSigMime: 'image/png' | 'image/jpeg' = 'image/png';
  private uploadedSigUrl = signal<string | null>(null);
  private sigAspectRatio = signal(640 / 200); // width / height

  protected readonly sigXRatio = signal(0.62);
  protected readonly sigYRatio = signal(0.76);
  protected readonly sigWidthRatio = signal(0.26);
  protected readonly sigHeightRatio = computed(() => {
    const pageAspect = this.pagePreviewWidth() / Math.max(1, this.pagePreviewHeight());
    return Math.min(0.45, (this.sigWidthRatio() * pageAspect) / Math.max(0.2, this.sigAspectRatio()));
  });

  protected readonly activeSignatureUrl = computed(() =>
    this.signatureMode() === 'draw' ? this.drawnSigUrl() : this.uploadedSigUrl(),
  );
  protected readonly hasSignature = computed(() => Boolean(this.activeSignatureUrl()));

  protected readonly isSigning = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<ProcessedFileResult | null>(null);

  private isDrawing = false;
  private padPointerId: number | null = null;
  private isDraggingSig = false;
  private sigDragPointerId: number | null = null;
  private dragOffsetXRatio = 0;
  private dragOffsetYRatio = 0;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.revokePreviewUrl();
      this.revokeSigUrls();
    });
  }

  async onPdfSelected(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;

    this.errorMessage.set(null);
    this.result.set(null);
    this.selectedPdf.set(file);
    this.currentPage.set(1);
    await this.loadPagePreview(file, 1);
  }

  async changePage(nextPage: number): Promise<void> {
    const file = this.selectedPdf();
    if (!file || nextPage < 1 || nextPage > this.pageCount()) return;
    this.currentPage.set(nextPage);
    this.result.set(null);
    await this.loadPagePreview(file, nextPage);
  }

  setSignatureMode(mode: SignatureSourceMode): void {
    this.signatureMode.set(mode);
    this.result.set(null);
  }

  setInkColor(hex: string): void {
    this.inkColor.set(hex);
  }

  onPadPointerDown(event: PointerEvent): void {
    const canvas = this.signaturePadRef?.nativeElement;
    if (!canvas || event.button !== 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(event.pointerId);
    this.padPointerId = event.pointerId;
    this.isDrawing = true;

    const pt = this.getCanvasPoint(canvas, event);
    ctx.strokeStyle = this.inkColor();
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  }

  onPadPointerMove(event: PointerEvent): void {
    if (!this.isDrawing || event.pointerId !== this.padPointerId) return;
    const canvas = this.signaturePadRef?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pt = this.getCanvasPoint(canvas, event);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  onPadPointerUp(event: PointerEvent): void {
    if (!this.isDrawing || event.pointerId !== this.padPointerId) return;
    this.isDrawing = false;
    this.padPointerId = null;

    const canvas = this.signaturePadRef?.nativeElement;
    if (!canvas) return;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    canvas.toBlob((blob) => {
      if (!blob) return;
      const old = this.drawnSigUrl();
      if (old) URL.revokeObjectURL(old);
      this.drawnSigBlob = blob;
      this.drawnSigUrl.set(URL.createObjectURL(blob));
      this.sigAspectRatio.set(canvas.width / canvas.height);
      this.result.set(null);
    }, 'image/png');
  }

  clearSignaturePad(): void {
    const canvas = this.signaturePadRef?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    const old = this.drawnSigUrl();
    if (old) URL.revokeObjectURL(old);
    this.drawnSigBlob = null;
    this.drawnSigUrl.set(null);
    this.result.set(null);
  }

  async onSignatureFileChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const ext = getFileExtension(file.name);
    const isPng = file.type === 'image/png' || ext === 'png';
    const isJpg = file.type === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg';
    if (!isPng && !isJpg) {
      this.errorMessage.set('Signature image must be a PNG or JPG file.');
      return;
    }

    try {
      const dims = await this.imageTools.readImageDimensions(file);
      const old = this.uploadedSigUrl();
      if (old) URL.revokeObjectURL(old);

      this.uploadedSigBlob = file;
      this.uploadedSigMime = isJpg ? 'image/jpeg' : 'image/png';
      this.uploadedSigUrl.set(URL.createObjectURL(file));
      this.uploadedSigName.set(file.name);
      this.sigAspectRatio.set(dims.width / Math.max(1, dims.height));
      this.result.set(null);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to read signature image.',
      );
    }
  }

  onSizeSliderChange(percent: number): void {
    const nextWidth = Math.min(0.6, Math.max(0.1, Number(percent) / 100));
    this.sigWidthRatio.set(nextWidth);
    this.sigXRatio.set(Math.min(this.sigXRatio(), 1 - nextWidth));
    this.sigYRatio.set(Math.min(this.sigYRatio(), 1 - this.sigHeightRatio()));
    this.result.set(null);
  }

  onPreviewClick(event: MouseEvent): void {
    if (!this.hasSignature()) return;
    const container = this.pageContainerRef?.nativeElement;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const clickXRatio = (event.clientX - rect.left) / rect.width;
    const clickYRatio = (event.clientY - rect.top) / rect.height;

    const nextX = this.clamp(clickXRatio - this.sigWidthRatio() / 2, 0, 1 - this.sigWidthRatio());
    const nextY = this.clamp(clickYRatio - this.sigHeightRatio() / 2, 0, 1 - this.sigHeightRatio());
    this.sigXRatio.set(nextX);
    this.sigYRatio.set(nextY);
    this.result.set(null);
  }

  onSigDragStart(event: PointerEvent): void {
    event.stopPropagation();
    const container = this.pageContainerRef?.nativeElement;
    const target = event.currentTarget as HTMLElement;
    if (!container || event.button !== 0) return;

    target.setPointerCapture(event.pointerId);
    this.isDraggingSig = true;
    this.sigDragPointerId = event.pointerId;

    const rect = container.getBoundingClientRect();
    const pointerXRatio = (event.clientX - rect.left) / rect.width;
    const pointerYRatio = (event.clientY - rect.top) / rect.height;
    this.dragOffsetXRatio = pointerXRatio - this.sigXRatio();
    this.dragOffsetYRatio = pointerYRatio - this.sigYRatio();
  }

  onSigDragMove(event: PointerEvent): void {
    if (!this.isDraggingSig || event.pointerId !== this.sigDragPointerId) return;
    const container = this.pageContainerRef?.nativeElement;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const pointerXRatio = (event.clientX - rect.left) / rect.width;
    const pointerYRatio = (event.clientY - rect.top) / rect.height;

    this.sigXRatio.set(
      this.clamp(pointerXRatio - this.dragOffsetXRatio, 0, 1 - this.sigWidthRatio()),
    );
    this.sigYRatio.set(
      this.clamp(pointerYRatio - this.dragOffsetYRatio, 0, 1 - this.sigHeightRatio()),
    );
    this.result.set(null);
  }

  onSigDragEnd(event: PointerEvent): void {
    if (!this.isDraggingSig || event.pointerId !== this.sigDragPointerId) return;
    this.isDraggingSig = false;
    this.sigDragPointerId = null;
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture(event.pointerId)) {
      target.releasePointerCapture(event.pointerId);
    }
  }

  async applySignature(): Promise<void> {
    const file = this.selectedPdf();
    const sigBlob = this.signatureMode() === 'draw' ? this.drawnSigBlob : this.uploadedSigBlob;
    const sigMime = this.signatureMode() === 'draw' ? 'image/png' : this.uploadedSigMime;

    if (!file || !sigBlob) {
      this.errorMessage.set('Upload a PDF and create or upload a signature first.');
      return;
    }

    this.errorMessage.set(null);
    this.result.set(null);
    this.isSigning.set(true);

    try {
      const sigBytes = await sigBlob.arrayBuffer();
      const signed = await this.pdfTools.signPdf(file, {
        pageIndex: this.currentPage() - 1,
        signatureImageFileOrBytes: sigBytes,
        signatureMime: sigMime,
        xRatio: this.sigXRatio(),
        yRatio: this.sigYRatio(),
        widthRatio: this.sigWidthRatio(),
        heightRatio: this.sigHeightRatio(),
      });
      this.result.set(signed);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to apply signature to this PDF.',
      );
    } finally {
      this.isSigning.set(false);
    }
  }

  downloadResult(): void {
    const res = this.result();
    if (res) {
      downloadBlob(res.blob, res.filename);
    }
  }

  resetAll(): void {
    this.revokePreviewUrl();
    this.selectedPdf.set(null);
    this.pageCount.set(0);
    this.pagePreviewUrl.set(null);
    this.result.set(null);
    this.errorMessage.set(null);
  }

  private async loadPagePreview(file: File, pageNum: number): Promise<void> {
    this.isLoadingPreview.set(true);
    try {
      const preview = await this.pdfTools.renderPdfPagePreview(file, pageNum, 1.5);
      this.revokePreviewUrl();
      this.pagePreviewUrl.set(URL.createObjectURL(preview.blob));
      this.pagePreviewWidth.set(preview.width);
      this.pagePreviewHeight.set(preview.height);
      this.pageCount.set(preview.pageCount);
    } catch (error) {
      this.selectedPdf.set(null);
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to preview the selected PDF.',
      );
    } finally {
      this.isLoadingPreview.set(false);
    }
  }

  private getCanvasPoint(canvas: HTMLCanvasElement, event: PointerEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  private clamp(val: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, val));
  }

  private revokePreviewUrl(): void {
    const url = this.pagePreviewUrl();
    if (url) URL.revokeObjectURL(url);
  }

  private revokeSigUrls(): void {
    const d = this.drawnSigUrl();
    const u = this.uploadedSigUrl();
    if (d) URL.revokeObjectURL(d);
    if (u) URL.revokeObjectURL(u);
  }
}
