import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideEye,
  LucideEyeOff,
  LucideFileText,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
} from '@lucide/angular';
import { ProcessedFileResult } from '../../core/models/tool.models';
import { PdfToolsService } from '../../core/services/pdf-tools.service';
import { downloadBlob, formatBytes, isPdfFile } from '../../core/utils/file.utils';
import { FileDropzoneComponent } from '../../shared/components/file-dropzone/file-dropzone.component';
import { ToolShellComponent } from '../../shared/components/tool-shell/tool-shell.component';

type SecurityMode = 'protect' | 'unlock';

@Component({
  selector: 'app-protect-unlock-pdf',
  standalone: true,
  imports: [
    FormsModule,
    ToolShellComponent,
    FileDropzoneComponent,
    LucideFileText,
    LucideLock,
    LucideLockOpen,
    LucideEye,
    LucideEyeOff,
    LucideLoaderCircle,
    LucideCircleCheck,
    LucideDownload,
  ],
  template: `
    <app-tool-shell
      title="Protect & Unlock PDF"
      description="Encrypt a PDF with AES-256 password protection or remove a known password locally."
      badge="100% Client-Side"
      [errorMessage]="errorMessage()"
      (clearError)="errorMessage.set(null)"
    >
      <!-- Mode Toggle -->
      <div class="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5">
        <button
          type="button"
          (click)="setMode('protect')"
          class="flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors"
          [class]="
            mode() === 'protect'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          "
        >
          <svg lucideLock [size]="16"></svg>
          <span>Protect (Add Password)</span>
        </button>

        <button
          type="button"
          (click)="setMode('unlock')"
          class="flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors"
          [class]="
            mode() === 'unlock'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          "
        >
          <svg lucideLockOpen [size]="16"></svg>
          <span>Unlock (Remove Password)</span>
        </button>
      </div>

      <!-- Step 1: Upload -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div class="mb-4 flex items-center gap-2.5">
          <span
            class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
          >
            1
          </span>
          <h2 class="text-sm font-semibold text-slate-900">
            {{ mode() === 'protect' ? 'Upload PDF to protect' : 'Upload password-protected PDF' }}
          </h2>
        </div>

        <app-file-dropzone
          accept=".pdf,application/pdf"
          [multiple]="false"
          [disabled]="isProcessing()"
          [validator]="isPdf"
          invalidTypeMessage="Please select a valid PDF file (.pdf)."
          title="Drop a PDF file here, or click to select"
          subtitle="Encryption and decryption run locally using Web Crypto"
          buttonLabel="Select PDF file"
          (filesSelected)="onFileSelected($event)"
          (errorOccurred)="errorMessage.set($event)"
        />
      </section>

      <!-- Step 2: Password Settings -->
      @if (selectedFile(); as file) {
        <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600"
              >
                2
              </span>
              <h2 class="text-sm font-semibold text-slate-900">
                {{ mode() === 'protect' ? 'Set document password' : 'Enter current password' }}
              </h2>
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
            class="mb-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
          >
            <div
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600 ring-1 ring-slate-200"
            >
              <svg lucideFileText [size]="18"></svg>
            </div>
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-slate-900">{{ file.name }}</p>
              <p class="text-xs text-slate-500">{{ formatSize(file.size) }}</p>
            </div>
          </div>

          <div class="space-y-4">
            <div>
              <label for="pdf-password-input" class="block text-xs font-semibold text-slate-700">
                {{ mode() === 'protect' ? 'Password to open PDF' : 'Document password' }}
              </label>
              <div class="relative mt-1.5">
                <input
                  id="pdf-password-input"
                  [type]="showPassword() ? 'text' : 'password'"
                  [ngModel]="password()"
                  (ngModelChange)="onPasswordChange($event)"
                  [placeholder]="
                    mode() === 'protect' ? 'Enter a strong password' : 'Enter known PDF password'
                  "
                  autocomplete="off"
                  class="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
                />
                <button
                  type="button"
                  (click)="showPassword.set(!showPassword())"
                  class="absolute inset-y-0 right-2 flex items-center px-1.5 text-slate-400 hover:text-slate-700"
                  [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                >
                  @if (showPassword()) {
                    <svg lucideEyeOff [size]="16"></svg>
                  } @else {
                    <svg lucideEye [size]="16"></svg>
                  }
                </button>
              </div>
            </div>

            @if (mode() === 'protect') {
              <div>
                <label
                  for="pdf-confirm-password"
                  class="block text-xs font-semibold text-slate-700"
                >
                  Confirm password
                </label>
                <input
                  id="pdf-confirm-password"
                  [type]="showPassword() ? 'text' : 'password'"
                  [ngModel]="confirmPassword()"
                  (ngModelChange)="confirmPassword.set($event); result.set(null)"
                  placeholder="Re-enter password"
                  autocomplete="off"
                  class="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
                />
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
                <h2 class="text-sm font-semibold text-slate-900">
                  {{ mode() === 'protect' ? 'Encrypt PDF' : 'Unlock PDF' }}
                </h2>
                <p class="text-xs text-slate-500">
                  {{
                    mode() === 'protect'
                      ? 'Uses AES-256 encryption directly in your browser.'
                      : 'Decrypts the PDF locally and exports an unlocked copy.'
                  }}
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="process()"
              [disabled]="isProcessing() || !password().trim()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              @if (isProcessing()) {
                <svg lucideLoaderCircle [size]="16" class="animate-spin"></svg>
                <span>{{ mode() === 'protect' ? 'Encrypting...' : 'Unlocking...' }}</span>
              } @else if (mode() === 'protect') {
                <svg lucideLock [size]="16"></svg>
                <span>Protect PDF</span>
              } @else {
                <svg lucideLockOpen [size]="16"></svg>
                <span>Unlock PDF</span>
              }
            </button>
          </div>
        </section>
      }

      <!-- Step 4: Download -->
      @if (result(); as output) {
        <section class="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"
              >
                <svg lucideCircleCheck [size]="20"></svg>
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900">
                  {{ mode() === 'protect' ? 'Protected PDF ready' : 'Unlocked PDF ready' }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  {{ output.filename }} · {{ output.pageCount }} pages ·
                  {{ formatSize(output.outputSize) }}
                </p>
              </div>
            </div>

            <button
              type="button"
              (click)="downloadResult()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <svg lucideDownload [size]="16"></svg>
              <span>{{ mode() === 'protect' ? 'Download Protected PDF' : 'Download Unlocked PDF' }}</span>
            </button>
          </div>
        </section>
      }
    </app-tool-shell>
  `,
})
export class ProtectUnlockPdfComponent {
  private readonly pdfTools = inject(PdfToolsService);

  protected readonly isPdf = isPdfFile;
  protected readonly formatSize = formatBytes;

  protected readonly mode = signal<SecurityMode>('protect');
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly password = signal('');
  protected readonly confirmPassword = signal('');
  protected readonly showPassword = signal(false);
  protected readonly isProcessing = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<ProcessedFileResult | null>(null);

  setMode(nextMode: SecurityMode): void {
    this.mode.set(nextMode);
    this.errorMessage.set(null);
    this.result.set(null);
    this.password.set('');
    this.confirmPassword.set('');
  }

  onFileSelected(files: File[]): void {
    const file = files[0];
    if (!file) return;
    this.selectedFile.set(file);
    this.errorMessage.set(null);
    this.result.set(null);
  }

  onPasswordChange(value: string): void {
    this.password.set(value);
    this.result.set(null);
  }

  resetFile(): void {
    this.selectedFile.set(null);
    this.result.set(null);
    this.errorMessage.set(null);
  }

  async process(): Promise<void> {
    const file = this.selectedFile();
    if (!file) return;

    this.errorMessage.set(null);
    this.result.set(null);

    if (this.mode() === 'protect') {
      if (!this.password().trim()) {
        this.errorMessage.set('Enter a password to encrypt the PDF.');
        return;
      }
      if (this.password() !== this.confirmPassword()) {
        this.errorMessage.set('Passwords do not match.');
        return;
      }
    } else if (!this.password()) {
      this.errorMessage.set('Enter the PDF password to unlock it.');
      return;
    }

    this.isProcessing.set(true);
    try {
      const output =
        this.mode() === 'protect'
          ? await this.pdfTools.protectPdf(file, this.password())
          : await this.pdfTools.unlockPdf(file, this.password());
      this.result.set(output);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'Unable to process this PDF.',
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
