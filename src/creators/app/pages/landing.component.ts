import { AsyncPipe } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserService } from '../../../app/core/services/user.service';

@Component({
  selector: 'creators-landing',
  standalone: true,
  imports: [RouterLink, AsyncPipe],
  templateUrl: './landing.component.html'
})
export class CreatorsLandingComponent {
  /** Illustration only: invented orders. */
  readonly example = [
    { title: 'Ref sheet do Pingo', stage: 'Cores', done: 2, total: 4 },
    { title: 'Badge para convenção', stage: 'Lineart', done: 1, total: 3 },
    { title: 'Pacote de figurinhas', stage: 'Na fila', done: 0, total: 5 }
  ];

  constructor(readonly users: UserService) {}

  steps(total: number): number[] { return Array.from({ length: total }, (_, index) => index); }
}
