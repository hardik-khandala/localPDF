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
    path: '**',
    redirectTo: '',
  },
];
