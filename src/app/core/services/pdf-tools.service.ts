import { Injectable, inject } from '@angular/core';
import { ProcessedFileResult } from '../models/tool.models';
import {
  getFileExtension,
  parsePageRanges,
  readFileAsArrayBuffer,
  stripExtension,
} from '../utils/file.utils';
import { ImageToolsService } from './image-tools.service';
import { PdfWorkerService } from './pdf-worker.service';

export type CompressionPreset = 'light' | 'medium' | 'strong';
export type PdfPageSizeOption = 'a4' | 'fit';
export type PdfOrientationOption = 'portrait' | 'landscape';
export type PdfMarginOption = 'none' | 'small' | 'normal';
export type PdfImageFormatOption = 'png' | 'jpeg';

export interface ImageToPdfOptions {
  pageSize: PdfPageSizeOption;
  orientation: PdfOrientationOption;
  margin: PdfMarginOption;
}

export interface RenderedPdfPageImage {
  pageNumber: number;
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  size: number;
}

const COMPRESSION_PRESET_CONFIG: Record<
  CompressionPreset,
  { scale: number; quality: number; label: string }
> = {
  light: { scale: 1.5, quality: 0.82, label: 'Light' },
  medium: { scale: 1.2, quality: 0.65, label: 'Medium' },
  strong: { scale: 0.9, quality: 0.45, label: 'Strong' },
};

const MARGIN_POINTS: Record<PdfMarginOption, number> = {
  none: 0,
  small: 20,
  normal: 40,
};

@Injectable({ providedIn: 'root' })
export class PdfToolsService {
  private readonly pdfWorker = inject(PdfWorkerService);
  private readonly imageTools = inject(ImageToolsService);

  async inspectPdf(file: File): Promise<{ pageCount: number }> {
    if (file.size === 0) {
      throw new Error(`"${file.name}" is empty (0 bytes).`);
    }

    const { PDFDocument } = await import('pdf-lib');
    const buffer = await readFileAsArrayBuffer(file);
    try {
      const doc = await PDFDocument.load(buffer);
      const pageCount = doc.getPageCount();
      if (pageCount < 1) {
        throw new Error(`"${file.name}" does not contain any pages.`);
      }
      return { pageCount };
    } catch (error) {
      throw this.pdfWorker.toFriendlyPdfError(error);
    }
  }

  async mergePdfs(
    files: readonly File[],
    onProgress?: (percent: number) => void,
  ): Promise<ProcessedFileResult> {
    if (files.length < 2) {
      throw new Error('Add at least 2 PDF files to merge.');
    }

    const { PDFDocument } = await import('pdf-lib');
    const mergedPdf = await PDFDocument.create();
    let totalOriginalSize = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      totalOriginalSize += file.size;
      const buffer = await readFileAsArrayBuffer(file);
      try {
        const sourcePdf = await PDFDocument.load(buffer);
        const copiedPages = await mergedPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());
        for (const page of copiedPages) {
          mergedPdf.addPage(page);
        }
      } catch (error) {
        const friendly = this.pdfWorker.toFriendlyPdfError(error);
        throw new Error(`${file.name}: ${friendly.message}`);
      }
      onProgress?.(Math.round(((i + 1) / files.length) * 100));
    }

    const mergedBytes = await mergedPdf.save();
    const blob = new Blob([new Uint8Array(mergedBytes)], { type: 'application/pdf' });

    return {
      blob,
      filename: 'merged-document.pdf',
      originalSize: totalOriginalSize,
      outputSize: blob.size,
      pageCount: mergedPdf.getPageCount(),
    };
  }

  async splitPdfByRanges(file: File, rangeInput: string): Promise<ProcessedFileResult> {
    const { PDFDocument } = await import('pdf-lib');
    const buffer = await readFileAsArrayBuffer(file);

    let sourcePdf;
    try {
      sourcePdf = await PDFDocument.load(buffer);
    } catch (error) {
      throw this.pdfWorker.toFriendlyPdfError(error);
    }

    const totalPages = sourcePdf.getPageCount();
    const selectedPages = parsePageRanges(rangeInput, totalPages);
    const outPdf = await PDFDocument.create();
    const indices = selectedPages.map((page) => page - 1);
    const copiedPages = await outPdf.copyPages(sourcePdf, indices);

    for (const page of copiedPages) {
      outPdf.addPage(page);
    }

    const bytes = await outPdf.save();
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });

    return {
      blob,
      filename: `${stripExtension(file.name)}-pages.pdf`,
      originalSize: file.size,
      outputSize: blob.size,
      pageCount: outPdf.getPageCount(),
    };
  }

  async splitPdfAllPagesZip(
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<ProcessedFileResult> {
    const [{ PDFDocument }, JSZipModule] = await Promise.all([import('pdf-lib'), import('jszip')]);
    const JSZip = JSZipModule.default;

    const buffer = await readFileAsArrayBuffer(file);
    let sourcePdf;
    try {
      sourcePdf = await PDFDocument.load(buffer);
    } catch (error) {
      throw this.pdfWorker.toFriendlyPdfError(error);
    }

    const totalPages = sourcePdf.getPageCount();
    const padLength = String(totalPages).length;
    const baseName = stripExtension(file.name);
    const zip = new JSZip();

    for (let i = 0; i < totalPages; i++) {
      const singlePagePdf = await PDFDocument.create();
      const [copied] = await singlePagePdf.copyPages(sourcePdf, [i]);
      singlePagePdf.addPage(copied);
      const bytes = await singlePagePdf.save();
      const pageLabel = String(i + 1).padStart(padLength, '0');
      zip.file(`${baseName}-page-${pageLabel}.pdf`, bytes);
      onProgress?.(Math.round(((i + 1) / totalPages) * 100));
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    return {
      blob: zipBlob,
      filename: `${baseName}-split-pages.zip`,
      originalSize: file.size,
      outputSize: zipBlob.size,
      pageCount: totalPages,
    };
  }

  async compressPdf(
    file: File,
    preset: CompressionPreset,
    onProgress?: (percent: number) => void,
  ): Promise<ProcessedFileResult> {
    const [{ PDFDocument }, buffer] = await Promise.all([
      import('pdf-lib'),
      readFileAsArrayBuffer(file),
    ]);
    const config = COMPRESSION_PRESET_CONFIG[preset];
    const opened = await this.pdfWorker.openDocument(new Uint8Array(buffer));
    const pdfDoc = opened.doc;

    try {
      const numPages = pdfDoc.numPages;
      const outPdf = await PDFDocument.create();

      for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const origViewport = page.getViewport({ scale: 1 });
        const renderViewport = page.getViewport({ scale: config.scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));

        await page.render({
          canvas,
          viewport: renderViewport,
          background: '#ffffff',
        }).promise;

        const jpegBlob = await this.canvasToBlob(canvas, 'image/jpeg', config.quality);
        const jpegBytes = await jpegBlob.arrayBuffer();
        const embeddedImage = await outPdf.embedJpg(jpegBytes);

        const outPage = outPdf.addPage([origViewport.width, origViewport.height]);
        outPage.drawImage(embeddedImage, {
          x: 0,
          y: 0,
          width: origViewport.width,
          height: origViewport.height,
        });

        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
        onProgress?.(Math.round((pageNum / numPages) * 100));
      }

      const compressedBytes = await outPdf.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(compressedBytes)], { type: 'application/pdf' });

      return {
        blob,
        filename: `${stripExtension(file.name)}-compressed.pdf`,
        originalSize: file.size,
        outputSize: blob.size,
        pageCount: numPages,
      };
    } finally {
      await opened.destroy();
    }
  }

  async imagesToPdf(
    files: readonly File[],
    options: ImageToPdfOptions,
    onProgress?: (percent: number) => void,
  ): Promise<ProcessedFileResult> {
    if (files.length === 0) {
      throw new Error('Add at least one image (JPG, PNG, or WebP) to create a PDF.');
    }

    const { PDFDocument } = await import('pdf-lib');
    const pdfDoc = await PDFDocument.create();
    const margin = MARGIN_POINTS[options.margin];
    let totalOriginalSize = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      totalOriginalSize += file.size;

      const embedded = await this.embedImageFile(pdfDoc, file);
      const imgWidth = embedded.width;
      const imgHeight = embedded.height;

      let pageWidth: number;
      let pageHeight: number;

      if (options.pageSize === 'a4') {
        const a4Short = 595.28;
        const a4Long = 841.89;
        if (options.orientation === 'portrait') {
          pageWidth = a4Short;
          pageHeight = a4Long;
        } else {
          pageWidth = a4Long;
          pageHeight = a4Short;
        }
      } else {
        pageWidth = imgWidth + margin * 2;
        pageHeight = imgHeight + margin * 2;
      }

      const page = pdfDoc.addPage([pageWidth, pageHeight]);
      const printableWidth = Math.max(1, pageWidth - margin * 2);
      const printableHeight = Math.max(1, pageHeight - margin * 2);
      const scale = Math.min(printableWidth / imgWidth, printableHeight / imgHeight);
      const drawWidth = imgWidth * scale;
      const drawHeight = imgHeight * scale;
      const x = (pageWidth - drawWidth) / 2;
      const y = (pageHeight - drawHeight) / 2;

      page.drawImage(embedded, {
        x,
        y,
        width: drawWidth,
        height: drawHeight,
      });

      onProgress?.(Math.round(((i + 1) / files.length) * 100));
    }

    const pdfBytes = await pdfDoc.save();
    const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });

    return {
      blob,
      filename: 'images-converted.pdf',
      originalSize: totalOriginalSize,
      outputSize: blob.size,
      pageCount: pdfDoc.getPageCount(),
    };
  }

  async pdfToImages(
    file: File,
    format: PdfImageFormatOption,
    scale: number,
    quality = 0.92,
    onProgress?: (percent: number) => void,
  ): Promise<RenderedPdfPageImage[]> {
    const buffer = await readFileAsArrayBuffer(file);
    const opened = await this.pdfWorker.openDocument(new Uint8Array(buffer));
    const pdfDoc = opened.doc;
    const baseName = stripExtension(file.name);
    const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
    const ext = format === 'png' ? 'png' : 'jpg';
    const results: RenderedPdfPageImage[] = [];

    try {
      const numPages = pdfDoc.numPages;
      const padLength = String(numPages).length;

      for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        await page.render({
          canvas,
          viewport,
          background: '#ffffff',
        }).promise;

        const blob = await this.canvasToBlob(canvas, mimeType, quality);
        const pageLabel = String(pageNum).padStart(padLength, '0');
        results.push({
          pageNumber: pageNum,
          blob,
          filename: `${baseName}-page-${pageLabel}.${ext}`,
          width: canvas.width,
          height: canvas.height,
          size: blob.size,
        });

        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
        onProgress?.(Math.round((pageNum / numPages) * 100));
      }

      return results;
    } finally {
      await opened.destroy();
    }
  }

  async createImagesZip(
    images: readonly RenderedPdfPageImage[],
    baseFilename: string,
  ): Promise<ProcessedFileResult> {
    const JSZipModule = await import('jszip');
    const JSZip = JSZipModule.default;
    const zip = new JSZip();

    let totalSize = 0;
    for (const img of images) {
      totalSize += img.size;
      zip.file(img.filename, img.blob);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    return {
      blob: zipBlob,
      filename: `${stripExtension(baseFilename)}-images.zip`,
      originalSize: totalSize,
      outputSize: zipBlob.size,
      pageCount: images.length,
    };
  }

  private async embedImageFile(
    pdfDoc: Awaited<ReturnType<typeof import('pdf-lib')['PDFDocument']['create']>>,
    file: File,
  ) {
    const ext = getFileExtension(file.name);
    if (file.type === 'image/png' || ext === 'png') {
      const bytes = await readFileAsArrayBuffer(file);
      return pdfDoc.embedPng(bytes);
    }
    if (file.type === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg') {
      const bytes = await readFileAsArrayBuffer(file);
      return pdfDoc.embedJpg(bytes);
    }
    // WebP or other browser-decodable formats are converted cleanly to PNG via canvas.
    const pngBlob = await this.imageTools.convertToPngBlob(file);
    const pngBytes = await pngBlob.arrayBuffer();
    return pdfDoc.embedPng(pngBytes);
  }

  private canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to render image in browser canvas.'));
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
