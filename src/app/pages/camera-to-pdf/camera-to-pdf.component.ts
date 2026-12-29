import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideCamera,
  LucideCircleCheck,
  LucideCrop,
  LucideDownload,
  LucideLoaderCircle,
  LucidePlus,
  LucideRefreshCw,
  LucideRotateCw,
  LucideScanLine,
  LucideSwitchCamera,
  LucideTrash2,
  LucideUpload,
  LucideVideoOff,
} from '@lucide/angular';
import { ProcessedFileResult } from '../../core/models/tool.models';
import {
  ImageToolsService,
  ScanEnhanceFilter,
} from '../../core/services/image-tools.service';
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
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

interface ScannedPageItem {
  id: string;
  rawBlob: Blob;
  processedBlob: Blob;
  previewUrl: string;
  rotationDeg: number;
  filter: ScanEnhanceFilter;
  cropTight: boolean;
  width: number;
  height: number;
  isEnhancing: boolean;
}

let nextScannedPageId = 0;

function formatTodayYyyymmdd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

@Component({
  selector: 'app-camera-to-pdf',
  standalone: true,
  imports: [
    FormsModule,
    ToolShellComponent,
    LucideCamera,
    LucideScanLine,
    LucideSwitchCamera,
    LucideUpload,
    LucidePlus,
    LucideRefreshCw,
    LucideRotateCw,
    LucideCrop,
    LucideTrash2,
    LucideArrowLeft,
    LucideArrowRight,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
    LucideVideoOff,
  ],
  template: `
    <app-tool-shell
      title="Camera to PDF"
      description="Scan documents using your device camera, enhance contrast locally, and export a clean multi-page PDF."
      badge="100% Client-Side"
      [errorMessage]="errorMessage()"
      (clearError)="errorMessage.set(null)"
    >
      <!-- Step 1: Camera View / Upload Mode -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <span
              class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
            >
              1
            </span>
            <h2 class="text-sm font-semibold text-slate-900">
              @if (retakingPageNumber(); as retakeNum) {
                Retake Page {{ retakeNum }}
              } @else {
                Scan or upload document pages
              }
            </h2>
          </div>

          <div class="flex items-center gap-2">
            @if (isCameraActive() && hasMultipleCameras()) {
              <button
                type="button"
                (click)="switchCamera()"
                class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600"
              >
                <svg lucideSwitchCamera [size]="14"></svg>
                <span>Switch Camera</span>
              </button>
            }
            @if (isCameraOpen() && pages().length > 0) {
              <button
                type="button"
                (click)="closeCameraView()"
                class="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                Hide Camera
              </button>
            }
          </div>
        </div>

        @if (isCameraOpen()) {
          <div
            class="relative mx-auto overflow-hidden rounded-2xl border border-slate-200 bg-slate-950"
          >
            @if (cameraStatus() === 'active') {
              <div class="relative aspect-[3/4] w-full sm:aspect-[4/3]">
                <video
                  #videoPreview
                  autoplay
                  playsinline
                  muted
                  class="h-full w-full object-cover"
                ></video>

                <!-- Document Scanning Guide Frame Overlay -->
                <div
                  aria-hidden="true"
                  class="pointer-events-none absolute inset-5 sm:inset-8 rounded-xl border border-dashed border-white/60"
                >
                  <span
                    class="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-lg border-l-2 border-t-2 border-white"
                  ></span>
                  <span
                    class="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-lg border-r-2 border-t-2 border-white"
                  ></span>
                  <span
                    class="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-lg border-b-2 border-l-2 border-white"
                  ></span>
                  <span
                    class="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-lg border-b-2 border-r-2 border-white"
                  ></span>

                  <div class="flex justify-center pt-2">
                    <span
                      class="rounded-full bg-slate-900/65 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-xs"
                    >
                      Align document inside frame
                    </span>
                  </div>
                </div>

                <!-- Shutter Flash Overlay -->
                <div
                  aria-hidden="true"
                  class="pointer-events-none absolute inset-0 bg-white transition-opacity duration-150"
                  [class]="flashActive() ? 'opacity-80' : 'opacity-0'"
                ></div>

                <!-- Floating Capture Controls -->
                <div
                  class="absolute inset-x-0 bottom-0 flex items-center justify-center gap-6 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent pb-5 pt-10"
                >
                  <label
                    class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                  >
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      multiple
                      class="sr-only"
                      (change)="onGalleryFilesSelected($event)"
                    />
                    <svg lucideUpload [size]="14"></svg>
                    <span>Upload</span>
                  </label>

                  <button
                    type="button"
                    (click)="captureFrame()"
                    aria-label="Capture document page"
                    class="group flex h-16 w-16 items-center justify-center rounded-full bg-white p-1 shadow-lg ring-4 ring-white/30 transition-transform active:scale-95"
                  >
                    <span
                      class="flex h-full w-full items-center justify-center rounded-full bg-indigo-600 text-white transition-colors group-hover:bg-indigo-700"
                    >
                      <svg lucideCamera [size]="24"></svg>
                    </span>
                  </button>

                  @if (retakingPageId()) {
                    <button
                      type="button"
                      (click)="cancelRetake()"
                      class="rounded-xl bg-white/15 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                    >
                      Cancel
                    </button>
                  } @else {
                    <div class="w-16 text-center text-xs font-medium text-white/90">
                      {{ pages().length }} {{ pages().length === 1 ? 'page' : 'pages' }}
                    </div>
                  }
                </div>
              </div>
            } @else {
              <!-- Permission Prompt / Fallback State -->
              <div
                class="flex flex-col items-center justify-center px-6 py-12 text-center text-white"
              >
                <div
                  class="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300"
                >
                  @if (cameraStatus() === 'denied' || cameraStatus() === 'unavailable') {
                    <svg lucideVideoOff [size]="24"></svg>
                  } @else {
                    <svg lucideScanLine [size]="24"></svg>
                  }
                </div>

                @if (cameraStatus() === 'requesting') {
                  <p class="text-sm font-semibold">Starting camera...</p>
                  <p class="mt-1 text-xs text-slate-300">
                    Accept the browser permission prompt to scan pages locally.
                  </p>
                } @else if (cameraStatus() === 'denied') {
                  <p class="text-sm font-semibold">Camera permission is blocked</p>
                  <p class="mt-1 max-w-md text-xs text-slate-300">
                    Enable camera access in your browser site settings and retry, or upload photos
                    directly from your gallery or files.
                  </p>
                } @else if (cameraStatus() === 'unavailable') {
                  <p class="text-sm font-semibold">Camera unavailable on this device</p>
                  <p class="mt-1 max-w-md text-xs text-slate-300">
                    No camera stream was detected (or the page is not on HTTPS/localhost). Upload
                    document photos from your files instead.
                  </p>
                } @else {
                  <p class="text-sm font-semibold">Allow Camera Access to Scan Documents</p>
                  <p class="mt-1 max-w-md text-xs text-slate-300">
                    Camera video stays 100% in your browser memory — nothing is ever uploaded.
                  </p>
                }

                <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
                  @if (cameraStatus() !== 'requesting') {
                    <button
                      type="button"
                      (click)="startCamera()"
                      class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-500"
                    >
                      <svg lucideCamera [size]="15"></svg>
                      <span>
                        {{ cameraStatus() === 'denied' ? 'Retry Camera Access' : 'Allow Camera Access' }}
                      </span>
                    </button>
                  }

                  <label
                    class="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700"
                  >
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      multiple
                      class="sr-only"
                      (change)="onGalleryFilesSelected($event)"
                    />
                    <svg lucideUpload [size]="15"></svg>
                    <span>Upload from gallery/files</span>
                  </label>
                </div>
              </div>
            }
          </div>
        } @else {
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p class="text-xs text-slate-600">
              Camera paused to keep your workspace tidy. Ready to capture more pages?
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <label
                class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
              >
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  multiple
                  class="sr-only"
                  (change)="onGalleryFilesSelected($event)"
                />
                <svg lucideUpload [size]="14"></svg>
                <span>Upload files</span>
              </label>
              <button
                type="button"
                (click)="openCameraForNewPage()"
                class="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <svg lucidePlus [size]="14"></svg>
                <span>Add Page</span>
              </button>
            </div>
          </div>
        }
      </section>

      <!-- Step 2: Captured Pages Gallery / Preview Panel -->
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
                Pages Scanned ({{ pages().length }})
              </h2>
            </div>

            <div class="flex items-center gap-3">
              <button
                type="button"
                (click)="openCameraForNewPage()"
                [disabled]="isGenerating()"
                class="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
              >
                <svg lucidePlus [size]="14"></svg>
                <span>+ Add Page</span>
              </button>

              <button
                type="button"
                (click)="clearAllPages()"
                [disabled]="isGenerating()"
                class="text-xs font-medium text-slate-500 transition-colors hover:text-red-600"
              >
                Clear all
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            @for (page of pages(); track page.id; let idx = $index; let last = $last) {
              <div
                draggable="true"
                (dragstart)="onDragStart(idx)"
                (dragover)="onDragOver($event, idx)"
                (drop)="onDrop($event, idx)"
                (dragend)="onDragEnd()"
                class="flex flex-col rounded-xl border bg-slate-50 p-3 transition-colors"
                [class]="
                  dragOverIndex() === idx
                    ? 'border-indigo-600 bg-indigo-50/50'
                    : 'border-slate-200'
                "
              >
                <div
                  class="relative flex h-48 items-center justify-center overflow-hidden rounded-lg bg-white p-2 ring-1 ring-slate-200/80"
                >
                  <img
                    [src]="page.previewUrl"
                    [alt]="'Scanned Page ' + (idx + 1)"
                    class="max-h-full max-w-full rounded object-contain"
                  />
                  @if (page.isEnhancing) {
                    <div
                      class="absolute inset-0 flex items-center justify-center bg-white/75 text-xs font-medium text-slate-700"
                    >
                      <svg lucideLoaderCircle [size]="18" class="animate-spin text-indigo-600"></svg>
                    </div>
                  }
                </div>

                <div class="mt-2.5 flex items-center justify-between text-xs">
                  <span class="font-semibold text-slate-900">Page {{ idx + 1 }}</span>
                  <span class="text-[11px] text-slate-500">
                    {{ page.width }}×{{ page.height }} · {{ formatSize(page.processedBlob.size) }}
                  </span>
                </div>

                <!-- Enhance & Crop Controls -->
                <div class="mt-2.5 flex flex-wrap items-center gap-1">
                  @for (f of filterOptions; track f.id) {
                    <button
                      type="button"
                      (click)="setPageFilter(page.id, f.id)"
                      [disabled]="page.isEnhancing || isGenerating()"
                      class="rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
                      [class]="
                        page.filter === f.id
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      "
                    >
                      {{ f.label }}
                    </button>
                  }

                  <button
                    type="button"
                    (click)="togglePageCrop(page.id)"
                    [disabled]="page.isEnhancing || isGenerating()"
                    class="ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
                    [class]="
                      page.cropTight
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    "
                    title="Trim outer edges around scanned document"
                  >
                    <svg lucideCrop [size]="12"></svg>
                    <span>{{ page.cropTight ? 'Trimmed' : 'Crop' }}</span>
                  </button>
                </div>

                <!-- Actions Row: Retake, Rotate, Move, Delete -->
                <div
                  class="mt-2.5 flex items-center justify-between gap-1 border-t border-slate-200 pt-2"
                >
                  <div class="flex items-center gap-1">
                    <button
                      type="button"
                      (click)="retakePage(page.id)"
                      [disabled]="isGenerating()"
                      class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-white hover:text-indigo-600"
                    >
                      <svg lucideRefreshCw [size]="12"></svg>
                      <span>Retake</span>
                    </button>
                    <button
                      type="button"
                      (click)="rotatePage(page.id)"
                      [disabled]="page.isEnhancing || isGenerating()"
                      class="rounded-md p-1 text-slate-600 transition-colors hover:bg-white hover:text-indigo-600"
                      [attr.aria-label]="'Rotate page ' + (idx + 1) + ' 90 degrees'"
                      title="Rotate 90°"
                    >
                      <svg lucideRotateCw [size]="14"></svg>
                    </button>
                  </div>

                  <div class="flex items-center gap-0.5">
                    <button
                      type="button"
                      (click)="movePage(idx, idx - 1)"
                      [disabled]="idx === 0 || isGenerating()"
                      class="rounded-md p-1 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-30"
                      [attr.aria-label]="'Move page ' + (idx + 1) + ' earlier'"
                    >
                      <svg lucideArrowLeft [size]="14"></svg>
                    </button>
                    <button
                      type="button"
                      (click)="movePage(idx, idx + 1)"
                      [disabled]="last || isGenerating()"
                      class="rounded-md p-1 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-30"
                      [attr.aria-label]="'Move page ' + (idx + 1) + ' later'"
                    >
                      <svg lucideArrowRight [size]="14"></svg>
                    </button>
                    <button
                      type="button"
                      (click)="deletePage(page.id)"
                      [disabled]="isGenerating()"
                      class="rounded-md p-1 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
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

        <!-- Step 3: Document Layout Settings -->
        <section class="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex items-center gap-2.5">
            <span
              class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
            >
              3
            </span>
            <h2 class="text-sm font-semibold text-slate-900">Document layout settings</h2>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <p class="text-xs font-semibold text-slate-700">Page size</p>
              <div class="mt-2 grid grid-cols-3 gap-1.5">
                @for (sz of pageSizeOptions; track sz.value) {
                  <button
                    type="button"
                    (click)="pageSize.set(sz.value); result.set(null)"
                    class="rounded-lg border px-2 py-2 text-xs font-medium transition-colors"
                    [class]="
                      pageSize() === sz.value
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    "
                  >
                    {{ sz.label }}
                  </button>
                }
              </div>
            </div>

            <div>
              <p class="text-xs font-semibold text-slate-700">Orientation</p>
              <div class="mt-2 grid grid-cols-3 gap-1.5">
                @for (ori of orientationOptions; track ori.value) {
                  <button
                    type="button"
                    (click)="orientation.set(ori.value); result.set(null)"
                    [disabled]="pageSize() === 'fit'"
                    class="rounded-lg border px-2 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                    [class]="
                      orientation() === ori.value && pageSize() !== 'fit'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    "
                  >
                    {{ ori.label }}
                  </button>
                }
              </div>
            </div>

            <div>
              <p class="text-xs font-semibold text-slate-700">Margin</p>
              <div class="mt-2 grid grid-cols-3 gap-1.5">
                @for (m of marginOptions; track m.value) {
                  <button
                    type="button"
                    (click)="margin.set(m.value); result.set(null)"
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

          <div>
            <label for="scan-doc-name" class="block text-xs font-semibold text-slate-700">
              Document name
            </label>
            <input
              id="scan-doc-name"
              type="text"
              [ngModel]="documentName()"
              (ngModelChange)="documentName.set($event); result.set(null)"
              placeholder="Scanned_Document.pdf"
              class="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
            />
          </div>
        </section>

        <!-- Step 4: Generate & Download -->
        <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                4
              </span>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">Generate &amp; download PDF</h2>
                <p class="text-xs text-slate-500">
                  Combines {{ pages().length }} scanned
                  {{ pages().length === 1 ? 'page' : 'pages' }} in browser memory.
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="generatePdf()"
              [disabled]="isGenerating() || pages().length === 0"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isGenerating()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>Generating...</span>
              } @else {
                <svg lucideScanLine [size]="16"></svg>
                <span>
                  Generate PDF ({{ pages().length }}
                  {{ pages().length === 1 ? 'page' : 'pages' }})
                </span>
              }
            </button>
          </div>

          @if (isGenerating()) {
            <div class="mt-4 space-y-1.5">
              <progress
                class="localpdf-progress"
                [value]="generateProgress()"
                max="100"
                aria-label="Generating PDF"
              ></progress>
              <p class="text-right text-xs text-slate-500">{{ generateProgress() }}%</p>
            </div>
          }
        </section>
      }

      @if (result(); as generated) {
        <section class="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-sm font-semibold text-slate-900">Your scanned PDF is ready</h2>
                  <span
                    class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200"
                  >
                    {{ formatSize(generated.outputSize) }}
                  </span>
                </div>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ generated.filename }} · {{ generated.pageCount }}
                  {{ generated.pageCount === 1 ? 'page' : 'pages' }}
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
export class CameraToPdfComponent implements OnInit {
  private readonly pdfTools = inject(PdfToolsService);
  private readonly imageTools = inject(ImageToolsService);
  private readonly destroyRef = inject(DestroyRef);

  private videoElement: HTMLVideoElement | null = null;
  @ViewChild('videoPreview')
  set videoPreviewRef(ref: ElementRef<HTMLVideoElement> | undefined) {
    this.videoElement = ref?.nativeElement ?? null;
    if (this.videoElement && this.activeStream) {
      this.videoElement.srcObject = this.activeStream;
      void this.videoElement.play().catch(() => undefined);
    }
  }

  protected readonly formatSize = formatBytes;
  protected readonly filterOptions: readonly { id: ScanEnhanceFilter; label: string }[] = [
    { id: 'color', label: 'Color' },
    { id: 'grayscale', label: 'Gray' },
    { id: 'bw', label: 'B&W' },
  ];
  protected readonly pageSizeOptions: readonly { value: PdfPageSizeOption; label: string }[] = [
    { value: 'a4', label: 'A4' },
    { value: 'letter', label: 'Letter' },
    { value: 'fit', label: 'Fit' },
  ];
  protected readonly orientationOptions: readonly {
    value: PdfOrientationOption;
    label: string;
  }[] = [
    { value: 'auto', label: 'Auto' },
    { value: 'portrait', label: 'Portrait' },
    { value: 'landscape', label: 'Landscape' },
  ];
  protected readonly marginOptions: readonly { value: PdfMarginOption; label: string }[] = [
    { value: 'none', label: 'None' },
    { value: 'small', label: 'Small' },
    { value: 'normal', label: 'Normal' },
  ];

  protected readonly isCameraOpen = signal(true);
  protected readonly cameraStatus = signal<'idle' | 'requesting' | 'active' | 'denied' | 'unavailable'>(
    'idle',
  );
  protected readonly facingMode = signal<'environment' | 'user'>('environment');
  protected readonly hasMultipleCameras = signal(false);
  protected readonly flashActive = signal(false);
  protected readonly isCameraActive = computed(() => this.cameraStatus() === 'active');

  protected readonly pages = signal<ScannedPageItem[]>([]);
  protected readonly retakingPageId = signal<string | null>(null);
  protected readonly retakingPageNumber = computed(() => {
    const id = this.retakingPageId();
    if (!id) return null;
    const idx = this.pages().findIndex((p) => p.id === id);
    return idx >= 0 ? idx + 1 : null;
  });

  protected readonly pageSize = signal<PdfPageSizeOption>('a4');
  protected readonly orientation = signal<PdfOrientationOption>('auto');
  protected readonly margin = signal<PdfMarginOption>('small');
  protected readonly documentName = signal(`Scanned_Document_${formatTodayYyyymmdd()}.pdf`);

  protected readonly isGenerating = signal(false);
  protected readonly generateProgress = signal(0);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<ProcessedFileResult | null>(null);
  protected readonly dragOverIndex = signal<number | null>(null);

  private activeStream: MediaStream | null = null;
  private videoDevices: MediaDeviceInfo[] = [];
  private activeDeviceIndex = -1;
  private draggedIndex: number | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopStream();
      for (const page of this.pages()) {
        URL.revokeObjectURL(page.previewUrl);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.cameraStatus.set('unavailable');
      return;
    }

    if (navigator.permissions?.query) {
      try {
        const perm = await navigator.permissions.query({ name: 'camera' as PermissionName });
        if (perm.state === 'granted') {
          await this.startCamera();
        } else if (perm.state === 'denied') {
          this.cameraStatus.set('denied');
        }
      } catch {
        // Ignore if browser does not support querying camera permission state.
      }
    }
  }

  async startCamera(deviceId?: string): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.cameraStatus.set('unavailable');
      return;
    }

    this.stopStream();
    this.errorMessage.set(null);
    this.cameraStatus.set('requesting');

    try {
      const videoConstraints: MediaTrackConstraints = deviceId
        ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1440 } }
        : {
            facingMode: { ideal: this.facingMode() },
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          };

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });

      this.activeStream = stream;
      this.cameraStatus.set('active');
      this.isCameraOpen.set(true);

      if (this.videoElement) {
        this.videoElement.srcObject = stream;
        await this.videoElement.play().catch(() => undefined);
      }

      await this.refreshCameraDevices(stream);
    } catch (error) {
      this.stopStream();
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.cameraStatus.set('denied');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.cameraStatus.set('unavailable');
      } else {
        this.cameraStatus.set('unavailable');
        this.errorMessage.set(
          'Unable to start camera. Check if another app is using it, or upload images instead.',
        );
      }
    }
  }

  async switchCamera(): Promise<void> {
    if (this.videoDevices.length > 1) {
      this.activeDeviceIndex = (this.activeDeviceIndex + 1) % this.videoDevices.length;
      const nextDevice = this.videoDevices[this.activeDeviceIndex];
      await this.startCamera(nextDevice.deviceId);
      return;
    }

    this.facingMode.update((mode) => (mode === 'environment' ? 'user' : 'environment'));
    await this.startCamera();
  }

  closeCameraView(): void {
    this.stopStream();
    this.cameraStatus.set('idle');
    this.isCameraOpen.set(false);
    this.retakingPageId.set(null);
  }

  async openCameraForNewPage(): Promise<void> {
    this.retakingPageId.set(null);
    this.isCameraOpen.set(true);
    if (this.cameraStatus() !== 'active') {
      await this.startCamera();
    }
  }

  async captureFrame(): Promise<void> {
    const video = this.videoElement;
    if (!video || video.videoWidth < 2 || video.videoHeight < 2) {
      this.errorMessage.set('Camera frame is not ready yet. Please wait a moment.');
      return;
    }

    this.triggerFlashAndSound();

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const rawBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92),
    );
    canvas.width = 0;
    canvas.height = 0;

    if (!rawBlob) {
      this.errorMessage.set('Failed to capture camera image.');
      return;
    }

    await this.addOrReplaceCapturedBlob(rawBlob);
  }

  async onGalleryFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length === 0) return;

    this.errorMessage.set(null);
    for (const file of files) {
      if (file.size === 0 || !isSupportedImageFile(file)) {
        this.errorMessage.set('Please select valid JPG, PNG, or WebP images.');
        continue;
      }
      await this.addOrReplaceCapturedBlob(file);
    }
  }

  async retakePage(id: string): Promise<void> {
    this.retakingPageId.set(id);
    this.isCameraOpen.set(true);
    if (this.cameraStatus() !== 'active') {
      await this.startCamera();
    }
  }

  cancelRetake(): void {
    this.retakingPageId.set(null);
  }

  async rotatePage(id: string): Promise<void> {
    const target = this.pages().find((p) => p.id === id);
    if (!target) return;
    await this.reprocessPage(id, { rotationDeg: target.rotationDeg + 90 });
  }

  async setPageFilter(id: string, filter: ScanEnhanceFilter): Promise<void> {
    await this.reprocessPage(id, { filter });
  }

  async togglePageCrop(id: string): Promise<void> {
    const target = this.pages().find((p) => p.id === id);
    if (!target) return;
    await this.reprocessPage(id, { cropTight: !target.cropTight });
  }

  movePage(fromIndex: number, toIndex: number): void {
    this.pages.update((list) => reorderList(list, fromIndex, toIndex));
    this.result.set(null);
  }

  deletePage(id: string): void {
    const target = this.pages().find((p) => p.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    this.pages.update((list) => list.filter((p) => p.id !== id));
    if (this.retakingPageId() === id) {
      this.retakingPageId.set(null);
    }
    this.result.set(null);
  }

  clearAllPages(): void {
    for (const page of this.pages()) {
      URL.revokeObjectURL(page.previewUrl);
    }
    this.pages.set([]);
    this.retakingPageId.set(null);
    this.result.set(null);
    this.errorMessage.set(null);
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

  async generatePdf(): Promise<void> {
    const scannedPages = this.pages();
    if (scannedPages.length === 0) {
      this.errorMessage.set('Scan or upload at least one page before generating a PDF.');
      return;
    }

    this.errorMessage.set(null);
    this.result.set(null);
    this.isGenerating.set(true);
    this.generateProgress.set(0);

    try {
      const files = scannedPages.map(
        (page, idx) =>
          new File([page.processedBlob], `scan-page-${idx + 1}.jpg`, { type: 'image/jpeg' }),
      );
      const output = await this.pdfTools.imagesToPdf(
        files,
        {
          pageSize: this.pageSize(),
          orientation: this.orientation(),
          margin: this.margin(),
          filename: this.documentName() || `Scanned_Document_${formatTodayYyyymmdd()}.pdf`,
        },
        (pct) => this.generateProgress.set(pct),
      );
      this.result.set(output);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to generate PDF from scanned pages.',
      );
    } finally {
      this.isGenerating.set(false);
    }
  }

  downloadResult(): void {
    const res = this.result();
    if (res) {
      downloadBlob(res.blob, res.filename);
    }
  }

  private async addOrReplaceCapturedBlob(rawBlob: Blob): Promise<void> {
    this.result.set(null);
    const retakeId = this.retakingPageId();

    try {
      const processed = await this.imageTools.processScannedImage(rawBlob, {
        rotationDeg: 0,
        filter: 'color',
        cropInsetRatio: 0,
      });
      const previewUrl = URL.createObjectURL(processed.blob);

      if (retakeId) {
        this.pages.update((list) =>
          list.map((page) => {
            if (page.id !== retakeId) return page;
            URL.revokeObjectURL(page.previewUrl);
            return {
              ...page,
              rawBlob,
              processedBlob: processed.blob,
              previewUrl,
              rotationDeg: 0,
              filter: 'color',
              cropTight: false,
              width: processed.width,
              height: processed.height,
              isEnhancing: false,
            };
          }),
        );
        this.retakingPageId.set(null);
      } else {
        this.pages.update((list) => [
          ...list,
          {
            id: `scan-${++nextScannedPageId}`,
            rawBlob,
            processedBlob: processed.blob,
            previewUrl,
            rotationDeg: 0,
            filter: 'color',
            cropTight: false,
            width: processed.width,
            height: processed.height,
            isEnhancing: false,
          },
        ]);
      }
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to process the captured image.',
      );
    }
  }

  private async reprocessPage(
    id: string,
    patch: Partial<Pick<ScannedPageItem, 'rotationDeg' | 'filter' | 'cropTight'>>,
  ): Promise<void> {
    const current = this.pages().find((p) => p.id === id);
    if (!current) return;

    const nextRotation = patch.rotationDeg ?? current.rotationDeg;
    const nextFilter = patch.filter ?? current.filter;
    const nextCrop = patch.cropTight ?? current.cropTight;

    this.result.set(null);
    this.pages.update((list) =>
      list.map((p) =>
        p.id === id
          ? {
              ...p,
              rotationDeg: nextRotation,
              filter: nextFilter,
              cropTight: nextCrop,
              isEnhancing: true,
            }
          : p,
      ),
    );

    try {
      const processed = await this.imageTools.processScannedImage(current.rawBlob, {
        rotationDeg: nextRotation,
        filter: nextFilter,
        cropInsetRatio: nextCrop ? 0.07 : 0,
      });
      const nextUrl = URL.createObjectURL(processed.blob);

      this.pages.update((list) =>
        list.map((p) => {
          if (p.id !== id) return p;
          URL.revokeObjectURL(p.previewUrl);
          return {
            ...p,
            processedBlob: processed.blob,
            previewUrl: nextUrl,
            width: processed.width,
            height: processed.height,
            isEnhancing: false,
          };
        }),
      );
    } catch (error) {
      this.pages.update((list) =>
        list.map((p) => (p.id === id ? { ...p, isEnhancing: false } : p)),
      );
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to update scanned page.',
      );
    }
  }

  private async refreshCameraDevices(stream: MediaStream): Promise<void> {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.videoDevices = devices.filter((d) => d.kind === 'videoinput');
      this.hasMultipleCameras.set(this.videoDevices.length > 1);

      const currentDeviceId = stream.getVideoTracks()[0]?.getSettings().deviceId;
      if (currentDeviceId) {
        const idx = this.videoDevices.findIndex((d) => d.deviceId === currentDeviceId);
        if (idx >= 0) this.activeDeviceIndex = idx;
      }
    } catch {
      // Ignore device enumeration errors.
    }
  }

  private stopStream(): void {
    if (this.activeStream) {
      for (const track of this.activeStream.getTracks()) {
        track.stop();
      }
      this.activeStream = null;
    }
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
  }

  private triggerFlashAndSound(): void {
    this.flashActive.set(true);
    setTimeout(() => this.flashActive.set(false), 150);

    try {
      const AudioCtx = window.AudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(240, ctx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.065);
      osc.onended = () => {
        void ctx.close().catch(() => undefined);
      };
    } catch {
      // Audio feedback is optional.
    }
  }
}
