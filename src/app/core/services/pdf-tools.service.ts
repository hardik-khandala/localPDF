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
export type PdfPageSizeOption = 'a4' | 'letter' | 'fit';
export type PdfOrientationOption = 'auto' | 'portrait' | 'landscape';
export type PdfMarginOption = 'none' | 'small' | 'normal';
export type PdfImageFormatOption = 'png' | 'jpeg';

export interface ImageToPdfOptions {
  pageSize: PdfPageSizeOption;
  orientation: PdfOrientationOption;
  margin: PdfMarginOption;
  filename?: string;
}

export interface RenderedPdfPageImage {
  pageNumber: number;
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  size: number;
}

export interface PdfThumbnailItem {
  pageNumber: number;
  blob: Blob;
  width: number;
  height: number;
}

export interface OrganizePageInstruction {
  sourcePageIndex: number; // 0-based
  rotationDelta: number; // multiples of 90
}

export interface PdfPagePreview {
  blob: Blob;
  width: number;
  height: number;
  pageCount: number;
}

export interface SignaturePlacement {
  pageIndex: number; // 0-based
  signatureImageFileOrBytes: ArrayBuffer;
  signatureMime: 'image/png' | 'image/jpeg';
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
}

export type PageNumberPosition = 'bottom-center' | 'bottom-right' | 'top-right';
export type PageNumberFormat = 'number' | 'page-n' | 'n-of-total';

export interface WatermarkAndNumbersOptions {
  watermark?: {
    text: string;
    opacity: number; // 0.05 - 1
    fontSize: number;
    angle: number; // degrees, e.g. 0 or -45
    colorHex: string;
  };
  pageNumbers?: {
    position: PageNumberPosition;
    format: PageNumberFormat;
    fontSize: number;
    colorHex: string;
  };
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

      if (options.pageSize === 'a4' || options.pageSize === 'letter') {
        const shortSide = options.pageSize === 'letter' ? 612 : 595.28;
        const longSide = options.pageSize === 'letter' ? 792 : 841.89;
        const resolvedOrientation =
          options.orientation === 'auto'
            ? imgWidth > imgHeight
              ? 'landscape'
              : 'portrait'
            : options.orientation;

        if (resolvedOrientation === 'portrait') {
          pageWidth = shortSide;
          pageHeight = longSide;
        } else {
          pageWidth = longSide;
          pageHeight = shortSide;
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

    const requestedName = options.filename?.trim();
    const safeFilename = requestedName
      ? requestedName.toLowerCase().endsWith('.pdf')
        ? requestedName
        : `${requestedName}.pdf`
      : 'images-converted.pdf';

    return {
      blob,
      filename: safeFilename,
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

  async renderPdfThumbnails(
    file: File,
    scale = 0.45,
    onProgress?: (percent: number) => void,
  ): Promise<PdfThumbnailItem[]> {
    if (file.size === 0) {
      throw new Error(`"${file.name}" is empty (0 bytes).`);
    }

    const buffer = await readFileAsArrayBuffer(file);
    const opened = await this.pdfWorker.openDocument(new Uint8Array(buffer));
    const pdfDoc = opened.doc;
    const items: PdfThumbnailItem[] = [];

    try {
      const numPages = pdfDoc.numPages;
      for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        await page.render({ canvas, viewport, background: '#ffffff' }).promise;
        const blob = await this.canvasToBlob(canvas, 'image/jpeg', 0.8);

        items.push({
          pageNumber: pageNum,
          blob,
          width: canvas.width,
          height: canvas.height,
        });

        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
        onProgress?.(Math.round((pageNum / numPages) * 100));
      }
      return items;
    } finally {
      await opened.destroy();
    }
  }

  async organizePdf(
    file: File,
    instructions: readonly OrganizePageInstruction[],
  ): Promise<ProcessedFileResult> {
    if (instructions.length === 0) {
      throw new Error('Keep at least one page in the PDF before saving.');
    }

    const { PDFDocument, degrees } = await import('pdf-lib');
    const buffer = await readFileAsArrayBuffer(file);

    let sourcePdf;
    try {
      sourcePdf = await PDFDocument.load(buffer);
    } catch (error) {
      throw this.pdfWorker.toFriendlyPdfError(error);
    }

    const totalPages = sourcePdf.getPageCount();
    const outPdf = await PDFDocument.create();
    const indices = instructions.map((item) => {
      if (item.sourcePageIndex < 0 || item.sourcePageIndex >= totalPages) {
        throw new Error(`Invalid page index ${item.sourcePageIndex + 1}.`);
      }
      return item.sourcePageIndex;
    });

    const copiedPages = await outPdf.copyPages(sourcePdf, indices);
    for (let i = 0; i < copiedPages.length; i++) {
      const page = copiedPages[i];
      const delta = instructions[i].rotationDelta;
      if (delta !== 0) {
        const currentAngle = page.getRotation().angle;
        const nextAngle = (((currentAngle + delta) % 360) + 360) % 360;
        page.setRotation(degrees(nextAngle));
      }
      outPdf.addPage(page);
    }

    const bytes = await outPdf.save();
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
    return {
      blob,
      filename: `${stripExtension(file.name)}-organized.pdf`,
      originalSize: file.size,
      outputSize: blob.size,
      pageCount: outPdf.getPageCount(),
    };
  }

  async renderPdfPagePreview(
    file: File,
    pageNumber: number,
    scale = 1.5,
  ): Promise<PdfPagePreview> {
    if (file.size === 0) {
      throw new Error(`"${file.name}" is empty (0 bytes).`);
    }

    const buffer = await readFileAsArrayBuffer(file);
    const opened = await this.pdfWorker.openDocument(new Uint8Array(buffer));
    const pdfDoc = opened.doc;

    try {
      const total = pdfDoc.numPages;
      if (pageNumber < 1 || pageNumber > total) {
        throw new Error(`Page ${pageNumber} is out of bounds (1–${total}).`);
      }
      const page = await pdfDoc.getPage(pageNumber);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      await page.render({ canvas, viewport, background: '#ffffff' }).promise;
      const blob = await this.canvasToBlob(canvas, 'image/png', 1);

      const width = canvas.width;
      const height = canvas.height;
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      return { blob, width, height, pageCount: total };
    } finally {
      await opened.destroy();
    }
  }

  async signPdf(file: File, placement: SignaturePlacement): Promise<ProcessedFileResult> {
    const { PDFDocument, degrees } = await import('pdf-lib');
    const buffer = await readFileAsArrayBuffer(file);

    let pdfDoc;
    try {
      pdfDoc = await PDFDocument.load(buffer);
    } catch (error) {
      throw this.pdfWorker.toFriendlyPdfError(error);
    }

    const pages = pdfDoc.getPages();
    if (placement.pageIndex < 0 || placement.pageIndex >= pages.length) {
      throw new Error('Selected page is out of bounds.');
    }

    const embedded =
      placement.signatureMime === 'image/jpeg'
        ? await pdfDoc.embedJpg(placement.signatureImageFileOrBytes)
        : await pdfDoc.embedPng(placement.signatureImageFileOrBytes);

    const page = pages[placement.pageIndex];
    const { width: rawW, height: rawH } = page.getSize();
    const rot = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;

    if (rot === 90) {
      const w = placement.heightRatio * rawW;
      const h = placement.widthRatio * rawH;
      const x = placement.yRatio * rawW;
      const y = placement.xRatio * rawH;
      page.drawImage(embedded, { x: x + w, y, width: h, height: w, rotate: degrees(90) });
    } else if (rot === 180) {
      const w = placement.widthRatio * rawW;
      const h = placement.heightRatio * rawH;
      const x = rawW - placement.xRatio * rawW;
      const y = (placement.yRatio + placement.heightRatio) * rawH;
      page.drawImage(embedded, { x, y, width: w, height: h, rotate: degrees(180) });
    } else if (rot === 270) {
      const w = placement.heightRatio * rawW;
      const h = placement.widthRatio * rawH;
      const x = rawW - (placement.yRatio + placement.heightRatio) * rawW;
      const y = rawH - placement.xRatio * rawH;
      page.drawImage(embedded, { x, y, width: h, height: w, rotate: degrees(270) });
    } else {
      const drawW = placement.widthRatio * rawW;
      const drawH = placement.heightRatio * rawH;
      const x = placement.xRatio * rawW;
      const y = rawH - (placement.yRatio + placement.heightRatio) * rawH;
      page.drawImage(embedded, { x, y, width: drawW, height: drawH });
    }

    const bytes = await pdfDoc.save();
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
    return {
      blob,
      filename: `${stripExtension(file.name)}-signed.pdf`,
      originalSize: file.size,
      outputSize: blob.size,
      pageCount: pages.length,
    };
  }

  async protectPdf(
    file: File,
    userPassword: string,
    ownerPassword?: string,
  ): Promise<ProcessedFileResult> {
    if (!userPassword.trim()) {
      throw new Error('Enter a password to protect this PDF.');
    }
    if (file.size === 0) {
      throw new Error(`"${file.name}" is empty (0 bytes).`);
    }

    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const buffer = await readFileAsArrayBuffer(file);

    let pdfDoc;
    try {
      pdfDoc = await PDFDocument.load(buffer);
    } catch (error) {
      throw this.pdfWorker.toFriendlyPdfError(error);
    }

    pdfDoc.encrypt({
      userPassword,
      ownerPassword: ownerPassword?.trim() || userPassword,
      permissions: {
        printing: 'highResolution',
        modifying: false,
        copying: false,
        annotating: false,
        fillingForms: false,
        contentAccessibility: true,
        documentAssembly: false,
      },
    });

    const bytes = await pdfDoc.save();
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
    return {
      blob,
      filename: `${stripExtension(file.name)}-protected.pdf`,
      originalSize: file.size,
      outputSize: blob.size,
      pageCount: pdfDoc.getPageCount(),
    };
  }

  async unlockPdf(file: File, password: string): Promise<ProcessedFileResult> {
    if (file.size === 0) {
      throw new Error(`"${file.name}" is empty (0 bytes).`);
    }

    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const buffer = await readFileAsArrayBuffer(file);

    // Check if the file is already unlocked before attempting password decryption.
    try {
      const probe = await PDFDocument.load(buffer);
      if (!probe.isEncrypted) {
        throw new Error('This PDF is not password-protected.');
      }
    } catch (probeErr) {
      if (probeErr instanceof Error && probeErr.message === 'This PDF is not password-protected.') {
        throw probeErr;
      }
      // Encrypted PDFs throw without a password; proceed to decrypt with user-provided password.
    }

    if (!password) {
      throw new Error('Enter the password for this PDF.');
    }

    let sourceDoc;
    try {
      sourceDoc = await PDFDocument.load(buffer, { password });
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (
        msg.includes('password') ||
        msg.includes('decrypt') ||
        msg.includes('encrypted') ||
        msg.includes('incorrect')
      ) {
        throw new Error('Incorrect password. Please verify the password and try again.');
      }
      throw this.pdfWorker.toFriendlyPdfError(error);
    }

    const unlockedDoc = await PDFDocument.create();
    const copiedPages = await unlockedDoc.copyPages(sourceDoc, sourceDoc.getPageIndices());
    for (const page of copiedPages) {
      unlockedDoc.addPage(page);
    }

    const bytes = await unlockedDoc.save();
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
    return {
      blob,
      filename: `${stripExtension(file.name)}-unlocked.pdf`,
      originalSize: file.size,
      outputSize: blob.size,
      pageCount: unlockedDoc.getPageCount(),
    };
  }

  async watermarkAndNumberPdf(
    file: File,
    options: WatermarkAndNumbersOptions,
  ): Promise<ProcessedFileResult> {
    if (!options.watermark && !options.pageNumbers) {
      throw new Error('Enable at least a watermark or page numbers before applying.');
    }
    if (options.watermark && !options.watermark.text.trim()) {
      throw new Error('Enter watermark text or disable the watermark option.');
    }

    const { PDFDocument, StandardFonts, degrees, rgb } = await import('pdf-lib');
    const buffer = await readFileAsArrayBuffer(file);

    let pdfDoc;
    try {
      pdfDoc = await PDFDocument.load(buffer);
    } catch (error) {
      throw this.pdfWorker.toFriendlyPdfError(error);
    }

    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const pages = pdfDoc.getPages();
    const total = pages.length;

    for (let i = 0; i < total; i++) {
      const page = pages[i];
      const { width, height } = page.getSize();

      if (options.watermark) {
        const wm = options.watermark;
        const text = wm.text.trim();
        const textWidth = boldFont.widthOfTextAtSize(text, wm.fontSize);
        const textHeight = boldFont.heightAtSize(wm.fontSize);
        const rad = (wm.angle * Math.PI) / 180;
        const x = width / 2 - (textWidth / 2) * Math.cos(rad) + (textHeight / 3) * Math.sin(rad);
        const y = height / 2 - (textWidth / 2) * Math.sin(rad) - (textHeight / 3) * Math.cos(rad);
        const [r, g, b] = this.parseHexColor(wm.colorHex);

        page.drawText(text, {
          x,
          y,
          size: wm.fontSize,
          font: boldFont,
          color: rgb(r, g, b),
          opacity: Math.min(1, Math.max(0.05, wm.opacity)),
          rotate: degrees(wm.angle),
        });
      }

      if (options.pageNumbers) {
        const pn = options.pageNumbers;
        const pageNum = i + 1;
        let label = String(pageNum);
        if (pn.format === 'page-n') {
          label = `Page ${pageNum}`;
        } else if (pn.format === 'n-of-total') {
          label = `${pageNum} / ${total}`;
        }

        const labelWidth = regularFont.widthOfTextAtSize(label, pn.fontSize);
        const margin = 28;
        let x = (width - labelWidth) / 2;
        let y = margin;

        if (pn.position === 'bottom-right') {
          x = Math.max(margin, width - margin - labelWidth);
          y = margin;
        } else if (pn.position === 'top-right') {
          x = Math.max(margin, width - margin - labelWidth);
          y = Math.max(margin, height - margin - pn.fontSize);
        }

        const [r, g, b] = this.parseHexColor(pn.colorHex);
        page.drawText(label, {
          x,
          y,
          size: pn.fontSize,
          font: regularFont,
          color: rgb(r, g, b),
          opacity: 0.9,
        });
      }
    }

    const bytes = await pdfDoc.save();
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
    return {
      blob,
      filename: `${stripExtension(file.name)}-stamped.pdf`,
      originalSize: file.size,
      outputSize: blob.size,
      pageCount: total,
    };
  }

  private parseHexColor(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
      return [0.28, 0.33, 0.41];
    }
    const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
    const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
    const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
    return [r, g, b];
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
