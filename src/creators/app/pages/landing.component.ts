import { AsyncPipe } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserService } from '../../../app/core/services/user.service';
import { DemoOrderComponent } from './demo-order.component';

@Component({
  selector: 'creators-landing',
  standalone: true,
  imports: [RouterLink, AsyncPipe, DemoOrderComponent],
  templateUrl: './landing.component.html'
})
export class CreatorsLandingComponent {
  // Illustrations only: invented orders and people.
  readonly week = [
    { day: 'Seg', items: [{ text: 'Lineart, Pingo', color: 'bg-[#f3e2f6] text-[#5a1e62]' }] },
    { day: 'Ter', items: [] },
    { day: 'Qua', items: [{ text: 'Cores, Pingo', color: 'bg-[#f3e2f6] text-[#5a1e62]' }, { text: 'Rascunho, badge', color: 'bg-[#dcf1fb] text-[#0c4a66]' }] },
    { day: 'Qui', items: [{ text: 'Lineart, badge', color: 'bg-[#dcf1fb] text-[#0c4a66]' }] },
    { day: 'Sex', items: [{ text: 'Entrega do Pingo', color: 'bg-[#fff1c9] text-[#5c4300]' }] }
  ];
  readonly pace = [{ name: 'Ref sheet', days: '12 dias', width: 100 }, { name: 'Badge', days: '4 dias', width: 33 }, { name: 'Ícone', days: '2 dias', width: 17 }];

  constructor(readonly users: UserService) {}
}
