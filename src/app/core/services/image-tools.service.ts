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
    file: File,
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
          reject(new Error(`Unable to decode "${file.name}" as a valid image.`));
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
