import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta } from '@angular/platform-browser';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { LucideShieldCheck } from '@lucide/angular';
import { TOOLS_METADATA } from './core/models/tool.models';

const DEFAULT_DESCRIPTION =
  '100% client-side PDF and image tools. Merge, split, compress PDFs and convert or compress images privately right in your browser without uploads.';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, LucideShieldCheck],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly router = inject(Router);
  private readonly meta = inject(Meta);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        const path = event.urlAfterRedirects.split('?')[0];
        const tool = TOOLS_METADATA.find((t) => t.route === path);
        const description = tool
          ? `${tool.title} — ${tool.shortDescription} 100% local in your browser.`
          : DEFAULT_DESCRIPTION;

        this.meta.updateTag({ name: 'description', content: description });
        this.meta.updateTag({ property: 'og:description', content: description });
        this.meta.updateTag({
          property: 'og:title',
          content: tool ? `${tool.title} — LocalPDF` : 'LocalPDF — Fast, Private PDF & Image Tools',
        });
      });
  }
}
