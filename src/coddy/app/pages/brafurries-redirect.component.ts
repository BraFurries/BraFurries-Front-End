import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';

/** Dashboard links shared with the BraFurries site (e.g. partner admin) open there. */
@Component({
  selector: 'coddy-brafurries-redirect',
  standalone: true,
  template: `<p class="px-6 py-24 text-center text-gray-600" role="status">Abrindo na BraFurries…</p>`
})
export class CoddyBraFurriesRedirectComponent implements OnInit {
  constructor(private readonly router: Router) {}

  ngOnInit(): void {
    window.location.replace(`${environment.brafurriesSiteUrl}${this.router.url}`);
  }
}
