import {
  calculateSavingsPercent,
  formatBytes,
  isPdfFile,
  isSupportedImageFile,
  parsePageRanges,
  reorderList,
} from './file.utils';

describe('file.utils', () => {
  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.5 MB');
  });

  it('calculates savings percentages accurately', () => {
    expect(calculateSavingsPercent(1000, 250)).toBe(75);
    expect(calculateSavingsPercent(1000, 1000)).toBe(0);
    expect(calculateSavingsPercent(0, 100)).toBe(0);
  });

  it('validates PDF and image file types by MIME or extension', () => {
    const pdf = new File(['%PDF-1.4'], 'doc.pdf', { type: 'application/pdf' });
    const pdfNoMime = new File(['%PDF-1.4'], 'scan.PDF', { type: '' });
    const txt = new File(['hello'], 'notes.txt', { type: 'text/plain' });

    expect(isPdfFile(pdf)).toBe(true);
    expect(isPdfFile(pdfNoMime)).toBe(true);
    expect(isPdfFile(txt)).toBe(false);

    const jpg = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
    const png = new File(['x'], 'shot.png', { type: 'image/png' });
    const webp = new File(['x'], 'img.webp', { type: 'image/webp' });
    expect(isSupportedImageFile(jpg)).toBe(true);
    expect(isSupportedImageFile(png)).toBe(true);
    expect(isSupportedImageFile(webp)).toBe(true);
    expect(isSupportedImageFile(pdf)).toBe(false);
  });

  it('parses page ranges and rejects invalid inputs', () => {
    expect(parsePageRanges('1-3, 5', 6)).toEqual([1, 2, 3, 5]);
    expect(parsePageRanges('2, 2, 1-2', 4)).toEqual([2, 1]);

    expect(() => parsePageRanges('', 5)).toThrow();
    expect(() => parsePageRanges('3-1', 5)).toThrow();
    expect(() => parsePageRanges('1-7', 5)).toThrow();
    expect(() => parsePageRanges('0', 5)).toThrow();
    expect(() => parsePageRanges('abc', 5)).toThrow();
  });

  it('reorders arrays immutably', () => {
    const original = ['a', 'b', 'c'];
    expect(reorderList(original, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(reorderList(original, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(original).toEqual(['a', 'b', 'c']);
  });
});
