export type ToolId =
  | 'merge-pdf'
  | 'split-pdf'
  | 'compress-pdf'
  | 'image-to-pdf'
  | 'pdf-to-image'
  | 'compress-image';

export interface ToolDefinition {
  id: ToolId;
  route: string;
  title: string;
  shortDescription: string;
  category: 'PDF' | 'Image';
  badge: string;
}

export const TOOLS_METADATA: readonly ToolDefinition[] = [
  {
    id: 'merge-pdf',
    route: '/merge-pdf',
    title: 'Merge PDF',
    shortDescription: 'Combine multiple PDFs into a single document in your exact order.',
    category: 'PDF',
    badge: 'Reorder & Combine',
  },
  {
    id: 'split-pdf',
    route: '/split-pdf',
    title: 'Split PDF',
    shortDescription: 'Extract specific page ranges or export every page into a ZIP.',
    category: 'PDF',
    badge: 'Ranges or ZIP',
  },
  {
    id: 'compress-pdf',
    route: '/compress-pdf',
    title: 'Compress PDF',
    shortDescription: 'Shrink PDF file size locally with Light, Medium, or Strong presets.',
    category: 'PDF',
    badge: 'Reduce Size',
  },
  {
    id: 'image-to-pdf',
    route: '/image-to-pdf',
    title: 'Image to PDF',
    shortDescription: 'Turn JPG, PNG, or WebP images into a clean PDF with layout control.',
    category: 'Image',
    badge: 'JPG · PNG · WebP',
  },
  {
    id: 'pdf-to-image',
    route: '/pdf-to-image',
    title: 'PDF to Image',
    shortDescription: 'Render PDF pages as crisp PNG or JPG images individually or as a ZIP.',
    category: 'PDF',
    badge: 'PNG · JPG',
  },
  {
    id: 'compress-image',
    route: '/compress-image',
    title: 'Compress Image',
    shortDescription: 'Optimize JPG, PNG, or WebP images with live quality and width controls.',
    category: 'Image',
    badge: 'Live Preview',
  },
] as const;

export interface ProcessedFileResult {
  blob: Blob;
  filename: string;
  originalSize: number;
  outputSize: number;
  pageCount?: number;
}
