export type ToolId =
  | 'merge-pdf'
  | 'split-pdf'
  | 'compress-pdf'
  | 'organize-pdf'
  | 'sign-pdf'
  | 'protect-unlock-pdf'
  | 'watermark-pdf'
  | 'pdf-to-image'
  | 'image-to-pdf'
  | 'compress-image'
  | 'resize-image-kb'
  | 'convert-image'
  | 'camera-to-pdf';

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
    id: 'organize-pdf',
    route: '/organize-pdf',
    title: 'Organize PDF',
    shortDescription: 'Rotate, delete, and reorder PDF pages visually with thumbnails.',
    category: 'PDF',
    badge: 'Rotate · Reorder',
  },
  {
    id: 'sign-pdf',
    route: '/sign-pdf',
    title: 'Sign PDF',
    shortDescription: 'Draw or upload a signature and place it anywhere on a PDF page.',
    category: 'PDF',
    badge: 'Draw or Image',
  },
  {
    id: 'protect-unlock-pdf',
    route: '/protect-unlock-pdf',
    title: 'Protect & Unlock PDF',
    shortDescription: 'Encrypt PDFs with a password or unlock protected PDFs locally.',
    category: 'PDF',
    badge: 'AES-256 Lock',
  },
  {
    id: 'watermark-pdf',
    route: '/watermark-pdf',
    title: 'Watermark & Page Numbers',
    shortDescription: 'Add custom text watermarks and formatted page numbers to PDFs.',
    category: 'PDF',
    badge: 'Stamp & Number',
  },
  {
    id: 'camera-to-pdf',
    route: '/camera-to-pdf',
    title: 'Camera to PDF',
    shortDescription: 'Scan documents using your device camera and convert to PDF',
    category: 'PDF',
    badge: 'Doc Scanner',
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
    id: 'image-to-pdf',
    route: '/image-to-pdf',
    title: 'Image to PDF',
    shortDescription: 'Turn JPG, PNG, or WebP images into a clean PDF with layout control.',
    category: 'Image',
    badge: 'JPG · PNG · WebP',
  },
  {
    id: 'compress-image',
    route: '/compress-image',
    title: 'Compress Image',
    shortDescription: 'Optimize JPG, PNG, or WebP images with live quality and width controls.',
    category: 'Image',
    badge: 'Live Preview',
  },
  {
    id: 'resize-image-kb',
    route: '/resize-image-kb',
    title: 'Target-KB Image Resizer',
    shortDescription: 'Shrink JPG or WebP photos under an exact KB target for forms & portals.',
    category: 'Image',
    badge: 'Exact KB Limit',
  },
  {
    id: 'convert-image',
    route: '/convert-image',
    title: 'Image Format Converter',
    shortDescription: 'Batch convert JPG, PNG, and WebP images and save individually or as ZIP.',
    category: 'Image',
    badge: 'Batch · ZIP',
  },
] as const;

export interface ProcessedFileResult {
  blob: Blob;
  filename: string;
  originalSize: number;
  outputSize: number;
  pageCount?: number;
}
