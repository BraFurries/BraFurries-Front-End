import { FormQuestion, GuildFormRequest } from '../../../core/services/guild-forms.service';

export interface FormTemplate {
  id: string;
  label: string;
  icon: string;
  form: Pick<GuildFormRequest, 'title' | 'description' | 'buttonLabel' | 'review' | 'questions'>;
}

export function emptyQuestion(values: Partial<FormQuestion> = {}): FormQuestion {
  return { id: null, type: 'SHORT', label: '', hint: null, required: true, options: null, maxChoices: null, ...values };
}

/** Starting points people edit before publishing. */
export const FORM_TEMPLATES: readonly FormTemplate[] = [
  { id: 'blank', label: 'Em branco', icon: '📝',
    form: { title: '', description: null, buttonLabel: 'Responder', review: false, questions: [emptyQuestion()] } },
  { id: 'event', label: 'Inscrição para evento', icon: '🎟️',
    form: { title: 'Inscrição para o evento', description: null, buttonLabel: 'Quero participar', review: true, questions: [
      emptyQuestion({ label: 'Como podemos chamar você?' }),
      emptyQuestion({ label: 'Em quais dias você vai?', type: 'CHOICE', options: ['Sábado', 'Domingo'], maxChoices: 2 }),
      emptyQuestion({ label: 'Algo que a equipe precisa saber?', type: 'LONG', required: false })
    ] } },
  { id: 'partnership', label: 'Pedido de parceria', icon: '🤝',
    form: { title: 'Pedido de parceria', description: null, buttonLabel: 'Pedir parceria', review: true, questions: [
      emptyQuestion({ label: 'Nome do servidor ou projeto' }),
      emptyQuestion({ label: 'Link de convite ou site' }),
      emptyQuestion({ label: 'Como é a sua comunidade?', type: 'LONG' })
    ] } },
  { id: 'report', label: 'Denúncia', icon: '🛡️',
    form: { title: 'Denúncia', description: 'Só a equipe vê o que você enviar, junto com o seu nome.', buttonLabel: 'Denunciar', review: false, questions: [
      emptyQuestion({ label: 'Quem está envolvido?' }),
      emptyQuestion({ label: 'O que aconteceu?', type: 'LONG' }),
      emptyQuestion({ label: 'Links das mensagens', type: 'LONG', required: false })
    ] } },
  { id: 'suggestion', label: 'Sugestão', icon: '💡',
    form: { title: 'Sugestão', description: null, buttonLabel: 'Enviar sugestão', review: false, questions: [
      emptyQuestion({ label: 'Qual é a sua ideia?', type: 'LONG' })
    ] } }
];
