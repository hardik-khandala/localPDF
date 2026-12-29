import { TestBed } from '@angular/core/testing';
import { PDFDocument } from 'pdf-lib';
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

  it('rejects empty or invalid PDF files with friendly error messages', async () => {
    const emptyFile = new File([], 'empty.pdf', { type: 'application/pdf' });
    await expect(service.inspectPdf(emptyFile)).rejects.toThrow(/empty/i);

    const invalidFile = new File(['not a pdf'], 'bad.pdf', { type: 'application/pdf' });
    await expect(service.inspectPdf(invalidFile)).rejects.toThrow(/valid or readable PDF/i);
  });
});
