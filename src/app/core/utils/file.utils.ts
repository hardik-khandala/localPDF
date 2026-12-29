export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value >= 100 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

export function calculateSavingsPercent(originalBytes: number, outputBytes: number): number {
  if (originalBytes <= 0) {
    return 0;
  }
  return Math.round(((originalBytes - outputBytes) / originalBytes) * 100);
}

export function stripExtension(filename: string): string {
  const dotIndex = filename.lastIndexOf('.');
  return dotIndex > 0 ? filename.slice(0, dotIndex) : filename;
}

export function getFileExtension(filename: string): string {
  const dotIndex = filename.lastIndexOf('.');
  return dotIndex >= 0 ? filename.slice(dotIndex + 1).toLowerCase() : '';
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Defer revocation slightly so the browser finishes initiating the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return file.arrayBuffer();
}

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || getFileExtension(file.name) === 'pdf';
}

export function isSupportedImageFile(file: File): boolean {
  const supportedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const supportedExtensions = new Set(['jpg', 'jpeg', 'png', 'webp']);
  return supportedTypes.has(file.type) || supportedExtensions.has(getFileExtension(file.name));
}

export function parsePageRanges(input: string, maxPage: number): number[] {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Enter at least one page or range (for example, 1-3, 5).');
  }
  if (maxPage < 1) {
    throw new Error('The PDF does not contain any pages.');
  }

  const parts = trimmed.split(',').map((part) => part.trim());
  const selectedPages: number[] = [];
  const seen = new Set<number>();

  for (const part of parts) {
    if (!part) {
      throw new Error('Invalid page range: remove trailing or extra commas.');
    }

    if (part.includes('-')) {
      const bounds = part.split('-').map((value) => value.trim());
      if (bounds.length !== 2 || !/^\d+$/.test(bounds[0]) || !/^\d+$/.test(bounds[1])) {
        throw new Error(`Invalid range "${part}". Use whole numbers like 1-3.`);
      }
      const start = Number.parseInt(bounds[0], 10);
      const end = Number.parseInt(bounds[1], 10);
      if (start < 1 || end < 1 || start > maxPage || end > maxPage) {
        throw new Error(`Range "${part}" is out of bounds (document has ${maxPage} pages).`);
      }
      if (start > end) {
        throw new Error(`Range "${part}" is reversed. Start page must be ≤ end page.`);
      }
      for (let page = start; page <= end; page++) {
        if (!seen.has(page)) {
          seen.add(page);
          selectedPages.push(page);
        }
      }
    } else {
      if (!/^\d+$/.test(part)) {
        throw new Error(`Invalid page number "${part}". Use whole numbers like 1-3, 5.`);
      }
      const page = Number.parseInt(part, 10);
      if (page < 1 || page > maxPage) {
        throw new Error(`Page ${page} is out of bounds (document has ${maxPage} pages).`);
      }
      if (!seen.has(page)) {
        seen.add(page);
        selectedPages.push(page);
      }
    }
  }

  return selectedPages;
}

export function reorderList<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
