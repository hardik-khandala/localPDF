import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { LucideFileText, LucideShieldCheck } from '@lucide/angular';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, LucideFileText, LucideShieldCheck],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {}
