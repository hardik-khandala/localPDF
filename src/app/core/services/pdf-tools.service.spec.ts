import { TestBed } from '@angular/core/testing';
import { PDFDocument } from 'pdf-lib';
import { PDFDocument as EncryptedPDFDocument } from '@cantoo/pdf-lib';
import JSZip from 'jszip';
import { PdfToolsService } from './pdf-tools.service';

async function createSamplePdfFile(name: string, pageCount: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    doc.addPage([200, 300]);
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

// Minimal 1x1 transparent PNG
const TINY_PNG_BYTES = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  ),
  (c) => c.charCodeAt(0),
);

describe('PdfToolsService', () => {
  let service: PdfToolsService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PdfToolsService);
  });

  it('merges multiple PDFs preserving total page count', async () => {
    const fileA = await createSamplePdfFile('a.pdf', 2);
    const fileB = await createSamplePdfFile('b.pdf', 3);

    const result = await service.mergePdfs([fileA, fileB]);
    expect(result.filename).toBe('merged-document.pdf');
    expect(result.pageCount).toBe(5);

    const mergedDoc = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(mergedDoc.getPageCount()).toBe(5);
  });

  it('splits specific page ranges into a new PDF', async () => {
    const file = await createSamplePdfFile('book.pdf', 5);
    const result = await service.splitPdfByRanges(file, '1-2, 5');

    expect(result.filename).toBe('book-pages.pdf');
    expect(result.pageCount).toBe(3);

    const splitDoc = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(splitDoc.getPageCount()).toBe(3);
  });

  it('splits every page into individual PDFs inside a ZIP', async () => {
    const file = await createSamplePdfFile('slides.pdf', 3);
    const result = await service.splitPdfAllPagesZip(file);

    expect(result.filename).toBe('slides-split-pages.zip');
    expect(result.pageCount).toBe(3);

    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    const entries = Object.keys(zip.files).sort();
    expect(entries).toEqual([
      'slides-page-1.pdf',
      'slides-page-2.pdf',
      'slides-page-3.pdf',
    ]);
  });

  it('organizes PDF pages by reordering, deleting, and rotating', async () => {
    const file = await createSamplePdfFile('deck.pdf', 3);
    const result = await service.organizePdf(file, [
      { sourcePageIndex: 2, rotationDelta: 90 },
      { sourcePageIndex: 0, rotationDelta: 180 },
    ]);

    expect(result.filename).toBe('deck-organized.pdf');
    expect(result.pageCount).toBe(2);

    const outDoc = await PDFDocument.load(await result.blob.arrayBuffer());
    expect(outDoc.getPageCount()).toBe(2);
    expect(outDoc.getPage(0).getRotation().angle).toBe(90);
    expect(outDoc.getPage(1).getRotation().angle).toBe(180);
  });

  it('signs a PDF page with a PNG signature', async () => {
    const file = await createSamplePdfFile('contract.pdf', 2);
    const result = await service.signPdf(file, {
      pageIndex: 1,
      signatureImageFileOrBytes: TINY_PNG_BYTES.slice().buffer,
      signatureMime: 'image/png',
      xRatio: 0.5,
      yRatio: 0.7,
      widthRatio: 0.25,
      heightRatio: 0.1,
    });

    expect(result.filename).toBe('contract-signed.pdf');
    expect(result.pageCount).toBe(2);
  });

  it('protects a PDF with a password, rejects wrong passwords, and unlocks with the right password', async () => {
    const file = await createSamplePdfFile('secret.pdf', 2);
    const protectedRes = await service.protectPdf(file, 'my-secret-pass');
    expect(protectedRes.filename).toBe('secret-protected.pdf');

    const protectedFile = new File([protectedRes.blob], protectedRes.filename, {
      type: 'application/pdf',
    });

    // Cannot be opened without password
    await expect(
      EncryptedPDFDocument.load(await protectedFile.arrayBuffer()),
    ).rejects.toThrow();

    await expect(service.unlockPdf(protectedFile, 'wrong-pass')).rejects.toThrow(/Incorrect password/i);

    const unlockedRes = await service.unlockPdf(protectedFile, 'my-secret-pass');
    expect(unlockedRes.filename).toBe('secret-protected-unlocked.pdf');
    expect(unlockedRes.pageCount).toBe(2);

    const unlockedDoc = await EncryptedPDFDocument.load(await unlockedRes.blob.arrayBuffer());
    expect(unlockedDoc.isEncrypted).toBe(false);
    expect(unlockedDoc.getPageCount()).toBe(2);
  });

  it('stamps watermark and page numbers onto a PDF', async () => {
    const file = await createSamplePdfFile('report.pdf', 2);
    const result = await service.watermarkAndNumberPdf(file, {
      watermark: {
        text: 'CONFIDENTIAL',
        opacity: 0.3,
        fontSize: 42,
        angle: 45,
        colorHex: '#475569',
      },
      pageNumbers: {
        position: 'bottom-center',
        format: 'n-of-total',
        fontSize: 11,
        colorHex: '#475569',
      },
    });

    expect(result.filename).toBe('report-stamped.pdf');
    expect(result.pageCount).toBe(2);
  });

  it('builds a PDF from scanned images with Letter size, Auto orientation, and custom name', async () => {
    const imgFile = new File([TINY_PNG_BYTES], 'scan-1.png', { type: 'image/png' });
    const result = await service.imagesToPdf([imgFile], {
      pageSize: 'letter',
      orientation: 'auto',
      margin: 'small',
      filename: 'Scanned_Document_20261229',
    });

    expect(result.filename).toBe('Scanned_Document_20261229.pdf');
    expect(result.pageCount).toBe(1);
  });

  it('rejects empty or invalid PDF files with friendly error messages', async () => {
    const emptyFile = new File([], 'empty.pdf', { type: 'application/pdf' });
    await expect(service.inspectPdf(emptyFile)).rejects.toThrow(/empty/i);

    const invalidFile = new File(['not a pdf'], 'bad.pdf', { type: 'application/pdf' });
    await expect(service.inspectPdf(invalidFile)).rejects.toThrow(/valid or readable PDF/i);
  });
});
