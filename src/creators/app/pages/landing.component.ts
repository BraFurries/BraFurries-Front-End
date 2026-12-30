import { AsyncPipe } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserService } from '../../../app/core/services/user.service';

/** Shows the studio itself: the images are captures of the real screens with invented orders. */
@Component({
  selector: 'creators-landing',
  standalone: true,
  imports: [RouterLink, AsyncPipe],
  templateUrl: './landing.component.html'
})
export class CreatorsLandingComponent {
  readonly screens = [
    { image: 'pedidos', height: 874, title: 'Cada encomenda na situação certa',
      text: 'Veja o que está na fila, em produção ou esperando resposta do cliente. As etapas seguem o processo que você definir para cada tipo de arte.',
      alt: 'Quadro de pedidos com as colunas Na fila, Em produção, Esperando o cliente e Em pausa' },
    { image: 'calendario', height: 933, title: 'Produção planejada por dia',
      text: 'Arraste as etapas para os dias em que vai trabalhar nelas. Os prazos de entrega combinados aparecem no mesmo calendário.',
      alt: 'Calendário do mês com etapas planejadas, prazos de entrega e a lista do que falta planejar' },
    { image: 'cliente', height: 685, title: 'Histórico de cada cliente',
      text: 'Consulte tudo o que a pessoa já encomendou e as suas anotações sobre ela, que também aparecem ao abrir um pedido novo.',
      alt: 'Página de um cliente com os pedidos anteriores e um campo de anotações' },
    { image: 'ritmo', height: 816, title: 'Prazos baseados no seu histórico',
      text: 'Saiba quanto tempo cada tipo de arte costuma levar, quais têm mais procura e quantas entregas saíram no prazo.',
      alt: 'Página Meu ritmo com pedidos recebidos, entregues, artes mais pedidas e tempo por arte' }
  ];

  readonly questions = [
    { question: 'Quem pode usar?', answer: 'O estúdio está em piloto, com um grupo pequeno de artistas. Os convites saem pela equipe da BraFurries.' },
    { question: 'Preciso criar outra conta?', answer: 'Não. Você entra com a conta da BraFurries ou com o Discord.' },
    { question: 'Quem vê meus pedidos?', answer: 'Sua fila e suas anotações não aparecem para outros artistas nem para os clientes.' },
    { question: 'Posso levar meus dados?', answer: 'Sim. Você exporta pedidos, etapas, referências e anotações quando quiser.' },
    { question: 'Funciona no celular?', answer: 'Sim, direto no navegador. Não há aplicativo para instalar.' }
  ];

  constructor(readonly users: UserService) {}
}
