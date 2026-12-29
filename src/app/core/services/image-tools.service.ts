import { Injectable } from '@angular/core';
import { getFileExtension, stripExtension } from '../utils/file.utils';

export type ImageOutputFormat = 'auto' | 'jpeg' | 'webp' | 'png';

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface CompressImageOptions {
  quality: number; // 0.1 - 1.0
  maxWidth: number | null;
  outputFormat: ImageOutputFormat;
}

export interface CompressedImageResult {
  blob: Blob;
  filename: string;
  originalSize: number;
  outputSize: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  mimeType: string;
}

export interface TargetKbResizeOptions {
  targetKb: number;
  maxWidth: number | null;
  maxHeight: number | null;
  format: 'jpeg' | 'webp';
}

export interface TargetKbResizeResult extends CompressedImageResult {
  targetKb: number;
  finalQuality: number;
  hitTarget: boolean;
}

export type ScanEnhanceFilter = 'color' | 'grayscale' | 'bw';

export interface ScanEnhanceOptions {
  rotationDeg: number;
  filter: ScanEnhanceFilter;
  cropInsetRatio?: number; // 0 to 0.15
}

export interface ConvertedImageItem extends CompressedImageResult {
  sourceName: string;
}

@Injectable({ providedIn: 'root' })
export class ImageToolsService {
  async readImageDimensions(file: File): Promise<ImageDimensions> {
    const loaded = await this.decodeImage(file);
    try {
      return { width: loaded.width, height: loaded.height };
    } finally {
      loaded.cleanup();
    }
  }

  async convertToPngBlob(file: File): Promise<Blob> {
    const loaded = await this.decodeImage(file);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = loaded.width;
      canvas.height = loaded.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not initialize 2D canvas context.');
      }
      ctx.drawImage(loaded.source, 0, 0);
      const blob = await this.canvasToBlob(canvas, 'image/png', 1);
      canvas.width = 0;
      canvas.height = 0;
      return blob;
    } finally {
      loaded.cleanup();
    }
  }

  async compressImage(
    file: File,
    options: CompressImageOptions,
  ): Promise<CompressedImageResult> {
    if (file.size === 0) {
      throw new Error(`"${file.name}" is empty (0 bytes).`);
    }

    const loaded = await this.decodeImage(file);
    try {
      const originalWidth = loaded.width;
      const originalHeight = loaded.height;
      let targetWidth = originalWidth;
      let targetHeight = originalHeight;

      if (options.maxWidth !== null && options.maxWidth > 0 && originalWidth > options.maxWidth) {
        const ratio = options.maxWidth / originalWidth;
        targetWidth = Math.max(1, Math.round(options.maxWidth));
        targetHeight = Math.max(1, Math.round(originalHeight * ratio));
      }

      const targetMime = this.resolveOutputMime(file, options.outputFormat);
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not initialize 2D canvas context.');
      }

      if (targetMime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(loaded.source, 0, 0, targetWidth, targetHeight);

      const clampedQuality = Math.min(1, Math.max(0.1, options.quality));
      const blob = await this.canvasToBlob(canvas, targetMime, clampedQuality);

      canvas.width = 0;
      canvas.height = 0;

      const ext = this.mimeToExtension(targetMime);
      return {
        blob,
        filename: `${stripExtension(file.name)}-compressed.${ext}`,
        originalSize: file.size,
        outputSize: blob.size,
        originalWidth,
        originalHeight,
        width: targetWidth,
        height: targetHeight,
        mimeType: targetMime,
      };
    } finally {
      loaded.cleanup();
    }
  }

  async resizeImageToTargetKb(
    file: File,
    options: TargetKbResizeOptions,
  ): Promise<TargetKbResizeResult> {
    if (file.size === 0) {
      throw new Error(`"${file.name}" is empty (0 bytes).`);
    }
    if (!Number.isFinite(options.targetKb) || options.targetKb < 5) {
      throw new Error('Target size must be at least 5 KB.');
    }

    const targetBytes = Math.round(options.targetKb * 1024);
    const targetMime = options.format === 'webp' ? 'image/webp' : 'image/jpeg';
    const loaded = await this.decodeImage(file);

    try {
      const originalWidth = loaded.width;
      const originalHeight = loaded.height;

      let scale = 1;
      if (options.maxWidth && options.maxWidth > 0 && originalWidth > options.maxWidth) {
        scale = Math.min(scale, options.maxWidth / originalWidth);
      }
      if (options.maxHeight && options.maxHeight > 0 && originalHeight > options.maxHeight) {
        scale = Math.min(scale, options.maxHeight / originalHeight);
      }

      let width = Math.max(1, Math.round(originalWidth * scale));
      let height = Math.max(1, Math.round(originalHeight * scale));

      let bestBlob: Blob | null = null;
      let bestQuality = 0.85;
      let bestWidth = width;
      let bestHeight = height;

      for (let dimAttempt = 0; dimAttempt < 7; dimAttempt++) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Could not initialize 2D canvas context.');
        }

        if (targetMime === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(loaded.source, 0, 0, width, height);

        // Check max quality first; if already <= targetBytes, no need to degrade quality.
        const maxBlob = await this.canvasToBlob(canvas, targetMime, 0.94);
        if (maxBlob.size <= targetBytes) {
          bestBlob = maxBlob;
          bestQuality = 0.94;
          bestWidth = width;
          bestHeight = height;
          canvas.width = 0;
          canvas.height = 0;
          break;
        }

        let low = 0.1;
        let high = 0.94;
        let candidateUnderTarget: { blob: Blob; quality: number } | null = null;
        let smallestBlob = maxBlob;
        let smallestQuality = 0.94;

        for (let iter = 0; iter < 8; iter++) {
          const mid = (low + high) / 2;
          const probe = await this.canvasToBlob(canvas, targetMime, mid);
          if (probe.size < smallestBlob.size) {
            smallestBlob = probe;
            smallestQuality = mid;
          }
          if (probe.size <= targetBytes) {
            candidateUnderTarget = { blob: probe, quality: mid };
            low = mid;
          } else {
            high = mid;
          }
        }

        canvas.width = 0;
        canvas.height = 0;

        if (candidateUnderTarget) {
          bestBlob = candidateUnderTarget.blob;
          bestQuality = candidateUnderTarget.quality;
          bestWidth = width;
          bestHeight = height;
          break;
        }

        bestBlob = smallestBlob;
        bestQuality = smallestQuality;
        bestWidth = width;
        bestHeight = height;

        // If dimensions are still large and target wasn't reached at min quality, downscale 80%.
        if (width <= 64 || height <= 64) {
          break;
        }
        width = Math.max(48, Math.round(width * 0.8));
        height = Math.max(48, Math.round(height * 0.8));
      }

      if (!bestBlob) {
        throw new Error('Failed to generate resized image.');
      }

      const ext = this.mimeToExtension(targetMime);
      return {
        blob: bestBlob,
        filename: `${stripExtension(file.name)}-${Math.round(options.targetKb)}kb.${ext}`,
        originalSize: file.size,
        outputSize: bestBlob.size,
        originalWidth,
        originalHeight,
        width: bestWidth,
        height: bestHeight,
        mimeType: targetMime,
        targetKb: options.targetKb,
        finalQuality: Math.round(bestQuality * 100),
        hitTarget: bestBlob.size <= targetBytes,
      };
    } finally {
      loaded.cleanup();
    }
  }

  async convertImageFormat(
    file: File,
    format: 'jpeg' | 'png' | 'webp',
    quality: number,
  ): Promise<ConvertedImageItem> {
    const compressed = await this.compressImage(file, {
      quality,
      maxWidth: null,
      outputFormat: format,
    });
    const ext = this.mimeToExtension(compressed.mimeType);
    return {
      ...compressed,
      sourceName: file.name,
      filename: `${stripExtension(file.name)}.${ext}`,
    };
  }

  async createConvertedZip(items: readonly ConvertedImageItem[]): Promise<Blob> {
    const JSZipModule = await import('jszip');
    const JSZip = JSZipModule.default;
    const zip = new JSZip();

    const usedNames = new Set<string>();
    for (const item of items) {
      let name = item.filename;
      if (usedNames.has(name)) {
        const dotIdx = name.lastIndexOf('.');
        const base = dotIdx > 0 ? name.slice(0, dotIdx) : name;
        const ext = dotIdx > 0 ? name.slice(dotIdx) : '';
        let suffix = 2;
        while (usedNames.has(`${base}-${suffix}${ext}`)) {
          suffix++;
        }
        name = `${base}-${suffix}${ext}`;
      }
      usedNames.add(name);
      zip.file(name, item.blob);
    }

    return zip.generateAsync({ type: 'blob' });
  }

  async processScannedImage(
    source: Blob,
    options: ScanEnhanceOptions,
  ): Promise<{ blob: Blob; width: number; height: number }> {
    const loaded = await this.decodeImage(source);
    try {
      const inset = Math.min(0.2, Math.max(0, options.cropInsetRatio ?? 0));
      const sx = Math.round(loaded.width * inset);
      const sy = Math.round(loaded.height * inset);
      const sw = Math.max(1, Math.round(loaded.width * (1 - inset * 2)));
      const sh = Math.max(1, Math.round(loaded.height * (1 - inset * 2)));

      const normalizedRot = ((options.rotationDeg % 360) + 360) % 360;
      const swapAxes = normalizedRot === 90 || normalizedRot === 270;
      const outW = swapAxes ? sh : sw;
      const outH = swapAxes ? sw : sh;

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not initialize 2D canvas context.');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);

      ctx.save();
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate((normalizedRot * Math.PI) / 180);
      ctx.drawImage(loaded.source, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();

      if (options.filter !== 'color') {
        const imageData = ctx.getImageData(0, 0, outW, outH);
        const data = imageData.data;

        if (options.filter === 'grayscale') {
          for (let i = 0; i < data.length; i += 4) {
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            const boosted = Math.min(255, Math.max(0, (lum - 128) * 1.24 + 134));
            data[i] = boosted;
            data[i + 1] = boosted;
            data[i + 2] = boosted;
          }
        } else if (options.filter === 'bw') {
          let lumSum = 0;
          const pixelCount = data.length / 4;
          for (let i = 0; i < data.length; i += 4) {
            lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          }
          const meanLum = lumSum / Math.max(1, pixelCount);
          const threshold = Math.min(210, Math.max(95, meanLum * 0.86));

          for (let i = 0; i < data.length; i += 4) {
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            const shifted = ((lum - threshold) / 28) * 128 + 128;
            const bw = Math.min(255, Math.max(0, shifted));
            data[i] = bw;
            data[i + 1] = bw;
            data[i + 2] = bw;
          }
        }

        ctx.putImageData(imageData, 0, 0);
      }

      const blob = await this.canvasToBlob(canvas, 'image/jpeg', 0.9);
      canvas.width = 0;
      canvas.height = 0;
      return { blob, width: outW, height: outH };
    } finally {
      loaded.cleanup();
    }
  }

  private resolveOutputMime(file: File, outputFormat: ImageOutputFormat): string {
    if (outputFormat === 'jpeg') return 'image/jpeg';
    if (outputFormat === 'webp') return 'image/webp';
    if (outputFormat === 'png') return 'image/png';

    const ext = getFileExtension(file.name);
    if (file.type === 'image/png' || ext === 'png') return 'image/png';
    if (file.type === 'image/webp' || ext === 'webp') return 'image/webp';
    return 'image/jpeg';
  }

  private mimeToExtension(mimeType: string): string {
    if (mimeType === 'image/png') return 'png';
    if (mimeType === 'image/webp') return 'webp';
    return 'jpg';
  }

  private async decodeImage(
    file: Blob,
  ): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close(),
        };
      } catch {
        // Fallback to HTMLImageElement if createImageBitmap rejects a particular file.
      }
    }

    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () =>
          reject(new Error('Unable to decode the selected file as a valid image.'));
        element.src = url;
      });
      return {
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        cleanup: () => URL.revokeObjectURL(url),
      };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }

  private canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to encode image using browser Canvas.'));
            return;
          }
          resolve(blob);
        },
        mimeType,
        quality,
      );
    });
  }
}
