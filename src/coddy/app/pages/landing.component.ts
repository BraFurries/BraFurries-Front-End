import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Derived from the BraFurries /coddy page; links point to the Coddy site. */
@Component({
  selector: 'coddy-landing',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './landing.component.html'
})
export class CoddyLandingComponent { }
