import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DiscordNoticesComponent } from './discord-notices.component';
import { PublicQueueComponent } from './public-queue.component';
import { StudioHeaderComponent } from './studio-header.component';

@Component({
  selector: 'studio-show-progress',
  standalone: true,
  imports: [DiscordNoticesComponent, PublicQueueComponent, RouterLink, StudioHeaderComponent],
  template: `
    <studio-header title="Mostrar meu andamento"></studio-header>
    <a routerLink="/estudio/producao" class="-mt-3 mb-4 inline-flex min-h-11 items-center font-bold text-braPurple lg:min-h-9">Voltar ao ateliê</a>
    <div class="grid items-start gap-5 xl:grid-cols-2">
      <studio-discord-notices class="block min-w-0"></studio-discord-notices>
      <div class="flex min-w-0 flex-col gap-5">
        <studio-public-queue class="block"></studio-public-queue>
        <section class="rounded-2xl bg-[#fff1c9] p-5 text-[#5c4300] sm:p-6">
          <h2 class="text-base font-bold">O que todo mundo vê</h2>
          <p class="mt-1">O nome do pedido e a etapa. Prazo, descrição, anotações, referências e o cliente cadastrado nunca aparecem. Para esconder quem pediu, abra o pedido e marque como anônimo.</p>
        </section>
      </div>
    </div>
  `
})
export class ShowProgressComponent { }
