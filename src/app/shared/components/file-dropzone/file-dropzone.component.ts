import { Component, computed, input, output, signal } from '@angular/core';
import { LucideUpload } from '@lucide/angular';

let nextDropzoneId = 0;

@Component({
  selector: 'app-file-dropzone',
  standalone: true,
  imports: [LucideUpload],
  template: `
    <label
      [for]="inputId"
      (dragenter)="onDragEnter($event)"
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
      class="group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors cursor-pointer focus-within:ring-2 focus-within:ring-indigo-600 focus-within:ring-offset-2"
      [class]="
        isDragging()
          ? 'border-indigo-600 bg-indigo-50/70'
          : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50/80'
      "
    >
      <input
        [id]="inputId"
        type="file"
        class="sr-only"
        [accept]="accept()"
        [multiple]="multiple()"
        [disabled]="disabled()"
        (change)="onFileInputChange($event)"
      />

      <div
        class="mb-3 flex h-12 w-12 items-center justify-center rounded-xl transition-colors"
        [class]="
          isDragging()
            ? 'bg-indigo-600 text-white'
            : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100'
        "
      >
        <svg lucideUpload [size]="22"></svg>
      </div>

      <p class="text-sm font-medium text-slate-900">
        {{ title() }}
      </p>
      <p class="mt-1 text-xs text-slate-500">
        {{ subtitle() }}
      </p>

      <span
        class="mt-4 inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-700"
      >
        {{ buttonLabel() }}
      </span>
    </label>
  `,
})
export class FileDropzoneComponent {
  readonly accept = input.required<string>();
  readonly multiple = input(false);
  readonly disabled = input(false);
  readonly title = input('Drop files here, or click to browse');
  readonly subtitle = input('Processed locally on your device');
  readonly buttonLabel = input('Choose file');
  readonly validator = input<(file: File) => boolean>(() => true);
  readonly invalidTypeMessage = input('Unsupported file type selected.');

  readonly filesSelected = output<File[]>();
  readonly errorOccurred = output<string>();

  protected readonly inputId = `localpdf-dropzone-${++nextDropzoneId}`;
  protected readonly isDragging = signal(false);
  private dragDepth = 0;

  protected readonly modeLabel = computed(() =>
    this.multiple() ? 'Select one or more files' : 'Select a file',
  );

  onDragEnter(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.disabled()) return;
    this.dragDepth++;
    this.isDragging.set(true);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.disabled()) return;
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) {
      this.isDragging.set(false);
    }
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragDepth = 0;
    this.isDragging.set(false);
    if (this.disabled()) return;

    const droppedFiles = Array.from(event.dataTransfer?.files ?? []);
    this.handleIncomingFiles(droppedFiles);
  }

  onFileInputChange(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const selected = Array.from(inputEl.files ?? []);
    // Reset input value so selecting the same file again still triggers change.
    inputEl.value = '';
    this.handleIncomingFiles(selected);
  }

  private handleIncomingFiles(incoming: File[]): void {
    if (incoming.length === 0) return;

    const validate = this.validator();
    const validFiles: File[] = [];
    const invalidNames: string[] = [];

    for (const file of incoming) {
      if (file.size === 0) {
        invalidNames.push(`${file.name} (empty file)`);
        continue;
      }
      if (!validate(file)) {
        invalidNames.push(file.name);
        continue;
      }
      validFiles.push(file);
    }

    if (invalidNames.length > 0 && validFiles.length === 0) {
      this.errorOccurred.emit(this.invalidTypeMessage());
      return;
    }

    if (invalidNames.length > 0) {
      this.errorOccurred.emit(
        `Skipped unsupported or empty file(s): ${invalidNames.join(', ')}.`,
      );
    }

    const emitted = this.multiple() ? validFiles : [validFiles[0]];
    this.filesSelected.emit(emitted);
  }
}
