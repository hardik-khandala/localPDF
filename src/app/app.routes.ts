import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/home/home.component').then((m) => m.HomeComponent),
    title: 'LocalPDF — Fast, Private PDF & Image Tools',
  },
  {
    path: 'merge-pdf',
    loadComponent: () =>
      import('./pages/merge-pdf/merge-pdf.component').then((m) => m.MergePdfComponent),
    title: 'Merge PDF — LocalPDF',
  },
  {
    path: 'split-pdf',
    loadComponent: () =>
      import('./pages/split-pdf/split-pdf.component').then((m) => m.SplitPdfComponent),
    title: 'Split PDF — LocalPDF',
  },
  {
    path: 'compress-pdf',
    loadComponent: () =>
      import('./pages/compress-pdf/compress-pdf.component').then((m) => m.CompressPdfComponent),
    title: 'Compress PDF — LocalPDF',
  },
  {
    path: 'organize-pdf',
    loadComponent: () =>
      import('./pages/organize-pdf/organize-pdf.component').then((m) => m.OrganizePdfComponent),
    title: 'Organize PDF — LocalPDF',
  },
  {
    path: 'sign-pdf',
    loadComponent: () =>
      import('./pages/sign-pdf/sign-pdf.component').then((m) => m.SignPdfComponent),
    title: 'Sign PDF — LocalPDF',
  },
  {
    path: 'protect-unlock-pdf',
    loadComponent: () =>
      import('./pages/protect-unlock-pdf/protect-unlock-pdf.component').then(
        (m) => m.ProtectUnlockPdfComponent,
      ),
    title: 'Protect & Unlock PDF — LocalPDF',
  },
  {
    path: 'watermark-pdf',
    loadComponent: () =>
      import('./pages/watermark-pdf/watermark-pdf.component').then((m) => m.WatermarkPdfComponent),
    title: 'Watermark & Page Numbers — LocalPDF',
  },
  {
    path: 'camera-to-pdf',
    loadComponent: () =>
      import('./pages/camera-to-pdf/camera-to-pdf.component').then(
        (m) => m.CameraToPdfComponent,
      ),
    title: 'Camera to PDF — LocalPDF',
  },
  {
    path: 'image-to-pdf',
    loadComponent: () =>
      import('./pages/image-to-pdf/image-to-pdf.component').then((m) => m.ImageToPdfComponent),
    title: 'Image to PDF — LocalPDF',
  },
  {
    path: 'pdf-to-image',
    loadComponent: () =>
      import('./pages/pdf-to-image/pdf-to-image.component').then((m) => m.PdfToImageComponent),
    title: 'PDF to Image — LocalPDF',
  },
  {
    path: 'compress-image',
    loadComponent: () =>
      import('./pages/compress-image/compress-image.component').then(
        (m) => m.CompressImageComponent,
      ),
    title: 'Compress Image — LocalPDF',
  },
  {
    path: 'resize-image-kb',
    loadComponent: () =>
      import('./pages/resize-image-kb/resize-image-kb.component').then(
        (m) => m.ResizeImageKbComponent,
      ),
    title: 'Target-KB Image Resizer — LocalPDF',
  },
  {
    path: 'convert-image',
    loadComponent: () =>
      import('./pages/convert-image/convert-image.component').then(
        (m) => m.ConvertImageComponent,
      ),
    title: 'Image Format Converter — LocalPDF',
  },
  {
    path: '**',
    redirectTo: '',
  },
];
