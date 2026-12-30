import { AsyncPipe } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserService } from '../../../app/core/services/user.service';

interface Step { title: string; text: string; image: string; narrow?: string; width: number; height: number; alt: string; }

/** Describes the studio to artists who do not know it. Images are cut from the real screens, with invented orders. */
@Component({
  selector: 'creators-landing',
  standalone: true,
  imports: [RouterLink, AsyncPipe],
  templateUrl: './landing.component.html'
})
export class CreatorsLandingComponent {
  readonly steps: Step[] = [
    { title: 'Registre o pedido', image: 'novo', width: 872, height: 446,
      text: 'Diga o que é e de quem. Prazo, descrição e referências podem vir depois. Se a pessoa já encomendou antes, suas anotações sobre ela aparecem.',
      alt: 'Novo pedido em que o cliente é reconhecido, com a anotação sobre ele' },
    { title: 'Planeje os dias', image: 'calendario', narrow: 'calendario-celular', width: 1164, height: 464,
      text: 'Arraste cada etapa para o dia em que vai trabalhar nela. Os prazos de entrega ficam no mesmo calendário.',
      alt: 'Duas semanas do calendário com etapas planejadas e prazos de entrega' },
    { title: 'Avance as etapas', image: 'etapas', width: 786, height: 490,
      text: 'Cada tipo de arte segue as etapas que você definir. Conclua uma e o pedido passa para a próxima.',
      alt: 'Etapas de um pedido: rascunho e lineart prontos, cores base em andamento' },
    { title: 'Entregue e acompanhe', image: 'ritmo', width: 984, height: 304,
      text: 'Com o tempo, você vê quanto cada arte costuma levar e quais saem mais. Isso ajuda a combinar o próximo prazo.',
      alt: 'Tempo mais comum por tipo de arte: ref sheet 12 dias, badge 3 dias' }
  ];

  readonly texts = [
    { id: 'recursos', title: 'Recursos', items: [
      { name: 'Página do dia', text: 'O que está em produção, o próximo da fila e as entregas mais próximas.' },
      { name: 'Quadro de pedidos', text: 'Todos os pedidos por situação, por etapa ou em lista.' },
      { name: 'Clientes', text: 'O histórico de cada pessoa, suas anotações e quem volta com mais frequência.' },
      { name: 'Processos por tipo de arte', text: 'Uma sequência para ref sheet, outra para ícone. Há modelos prontos.' },
      { name: 'Referências', text: 'Os links de todos os pedidos reunidos em um só lugar.' },
      { name: 'Busca', text: 'Encontre um pedido ou cliente a partir de qualquer página.' }
    ] },
    { id: 'duvidas', title: 'Dúvidas', items: [
      { name: 'Quem pode usar?', text: 'Artistas convidados. O Creators está em piloto, e os convites saem pela equipe da BraFurries.' },
      { name: 'Meu cliente precisa de conta?', text: 'Não. Você manda um link privado e ele vê o andamento, em português ou inglês. Se quiser, também acompanha pela conta da BraFurries.' },
      { name: 'Quem vê meus pedidos?', text: 'Só você. O cliente vê o andamento do próprio pedido, se você mandar o link ou confirmar a conta dele. Suas anotações nunca aparecem.' },
      { name: 'Ele recebe pagamentos?', text: 'Não. Venda, cobrança e conversa continuam onde você já faz hoje.' },
      { name: 'Funciona no celular?', text: 'Sim, direto no navegador. Não há aplicativo para instalar.' },
      { name: 'Posso levar meus dados?', text: 'Sim. Pedidos, etapas, referências e anotações saem em um arquivo quando você quiser.' }
    ] }
  ];

  constructor(readonly users: UserService) {}
}
