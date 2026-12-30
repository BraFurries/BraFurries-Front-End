import { AsyncPipe } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserService } from '../../../app/core/services/user.service';

/** Describes the studio to artists who do not know it. Images are cut from the real screens, with invented orders. */
@Component({
  selector: 'creators-landing',
  standalone: true,
  imports: [RouterLink, AsyncPipe],
  templateUrl: './landing.component.html'
})
export class CreatorsLandingComponent {
  readonly steps: { title: string; image: string; narrow?: string; width: number; height: number; text: string; alt: string }[] = [
    { title: 'Registre o pedido', image: 'novo', width: 872, height: 446,
      text: 'Basta dizer o que é e de quem. Se a pessoa já encomendou antes, o sistema reconhece e mostra o que você anotou sobre ela. Prazo, descrição e referências podem vir depois.',
      alt: 'Novo pedido em que o cliente é reconhecido, com a anotação sobre ele' },
    { title: 'Planeje os dias', image: 'calendario', narrow: 'calendario-celular', width: 1164, height: 464,
      text: 'Arraste cada etapa para o dia em que pretende trabalhar nela. As entregas combinadas aparecem no mesmo calendário, então dá para ver cedo quando a semana ficou apertada.',
      alt: 'Duas semanas do calendário com etapas planejadas e prazos de entrega' },
    { title: 'Avance etapa por etapa', image: 'etapas', width: 786, height: 600,
      text: 'Cada tipo de arte segue o processo que você montar. Ao concluir uma etapa, o pedido passa para a próxima e você sempre sabe onde parou.',
      alt: 'Etapas de um pedido: rascunho e lineart prontos, cores base em andamento' },
    { title: 'Entregue e aprenda com o histórico', image: 'ritmo', width: 984, height: 304,
      text: 'Os pedidos entregues mostram quanto tempo cada arte costuma levar, quais têm mais procura e se os prazos estão sendo cumpridos. Ajuda a combinar a próxima data.',
      alt: 'Tempo mais comum por tipo de arte: ref sheet 12 dias, badge 3 dias' }
  ];

  readonly features = [
    { name: 'Página do dia', text: 'O que está em produção, o próximo da fila e as entregas mais próximas.' },
    { name: 'Quadro de pedidos', text: 'Por situação, por etapa ou em lista, incluindo os já entregues.' },
    { name: 'Processos por tipo de arte', text: 'Uma sequência para ref sheet, outra para ícone. Há modelos prontos para começar.' },
    { name: 'Referências', text: 'Os links de todos os pedidos reunidos e fáceis de filtrar.' },
    { name: 'Busca', text: 'Encontra um pedido ou cliente a partir de qualquer página.' },
    { name: 'Exportação', text: 'Pedidos, etapas, referências e anotações em um arquivo, quando quiser.' }
  ];

  readonly questions = [
    { question: 'Quem pode usar?', answer: 'O Creators está em piloto, com um grupo pequeno de artistas. Os convites saem pela equipe da BraFurries.' },
    { question: 'Meus clientes precisam de conta?', answer: 'Não. O estúdio é a sua organização interna, e o cliente não acessa nada nele.' },
    { question: 'Quem vê meus pedidos?', answer: 'Sua fila e suas anotações não aparecem para outros artistas nem para os clientes.' },
    { question: 'Ele recebe pagamentos?', answer: 'Não. Venda, cobrança e negociação continuam onde você já faz hoje.' },
    { question: 'Funciona no celular?', answer: 'Sim, direto no navegador. Não há aplicativo para instalar.' }
  ];

  constructor(readonly users: UserService) {}
}
