import { Injectable } from '@angular/core';
import type { PDFDocumentProxy } from 'pdfjs-dist';

type PdfJsModule = typeof import('pdfjs-dist');

export interface OpenedPdfDocument {
  doc: PDFDocumentProxy;
  destroy: () => Promise<void>;
}

@Injectable({ providedIn: 'root' })
export class PdfWorkerService {
  private pdfjsPromise: Promise<PdfJsModule> | null = null;

  async getPdfJs(): Promise<PdfJsModule> {
    if (!this.pdfjsPromise) {
      this.pdfjsPromise = import('pdfjs-dist').then((pdfjsLib) => {
        const workerUrl =
          typeof document !== 'undefined'
            ? new URL('pdf.worker.min.mjs', document.baseURI).toString()
            : '/pdf.worker.min.mjs';
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
        return pdfjsLib;
      });
    }
    return this.pdfjsPromise;
  }

  async openDocument(bytes: Uint8Array): Promise<OpenedPdfDocument> {
    const pdfjsLib = await this.getPdfJs();
    // Pass a copy so worker transfer does not detach the caller's buffer.
    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(),
      useWorkerFetch: false,
    });

    try {
      const doc = await loadingTask.promise;
      return {
        doc,
        destroy: async () => {
          await doc.cleanup().catch(() => undefined);
          await loadingTask.destroy().catch(() => undefined);
        },
      };
    } catch (error) {
      await loadingTask.destroy().catch(() => undefined);
      throw this.toFriendlyPdfError(error);
    }
  }

  toFriendlyPdfError(error: unknown): Error {
    if (error instanceof Error) {
      const name = error.name ?? '';
      const message = error.message ?? '';
      const lower = `${name} ${message}`.toLowerCase();

      if (lower.includes('password')) {
        return new Error(
          'This PDF is password-protected. Please remove the password before processing it locally.',
        );
      }
      if (lower.includes('encrypted')) {
        return new Error(
          'This PDF is encrypted or password-protected and cannot be modified in the browser.',
        );
      }
      if (
        lower.includes('invalid pdf') ||
        lower.includes('no pdf header') ||
        lower.includes('expected') ||
        lower.includes('corrupt')
      ) {
        return new Error('This file does not appear to be a valid or readable PDF.');
      }
      return error;
    }
    return new Error('Unable to read the PDF file. Please verify it is not corrupted.');
  }
}
