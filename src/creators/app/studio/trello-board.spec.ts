import { NotABoardError, clientOf, readTrelloBoard } from './trello-board';

const id = (day: string, n: number) => Math.floor(Date.parse(`${day}T15:00:00Z`) / 1000).toString(16).padStart(8, '0') + String(n).padStart(16, '0');
const card = (n: number, idList: string, name: string, change = {}) => ({ id: id('2026-05-10', n), idList, name, pos: n, closed: false, desc: '', due: null, ...change });
const blank = '\u3164\u3164';

describe('Trello board', () => {
  const board = {
    name: 'Encomendas',
    lists: [
      { id: 'a', name: 'INFORMATION', pos: 1 }, { id: 'b', name: blank, pos: 2 }, { id: 'c', name: blank, pos: 3 },
      { id: 'd', name: blank, pos: 4 }, { id: 'e', name: blank, pos: 5 }, { id: 'f', name: 'Velha', pos: 6, closed: true }
    ],
    cards: [
      card(1, 'a', 'Bem-vindos'), card(2, 'a', 'https://example.test/'),
      card(3, 'b', '✍️ Currently working!'), card(4, 'b', 'Duda 2', { desc: ' Duas raposas ' }),
      card(5, 'c', '|🌎 Public Commissions'), card(7, 'c', 'Segundo'), card(6, 'c', 'Primeiro'), card(8, 'c', 'Arquivado', { closed: true }),
      card(9, 'd', '|🟠 Patreon Commissions'), card(10, 'd', 'Lia (Ícone)'),
      card(11, 'e', '✅Finished Work'), card(12, 'e', 'Teo'), card(13, 'f', 'Outro')
    ],
    checklists: [{ id: 'k', idCard: card(4, 'b', '').id, pos: 1, checkItems: [{ name: 'Lineart', state: 'incomplete', pos: 2 }, { name: 'Sketch', state: 'complete', pos: 1 }] }]
  };

  it('finds titles written on cards, suggests where each list goes and keeps the order', () => {
    const { lists } = readTrelloBoard(JSON.stringify(board), []);
    expect(lists.map((list) => [list.name, list.destination, list.queue, list.cards.map((item) => item.title)])).toEqual([
      ['INFORMATION', 'SKIP', '', ['Bem-vindos']],
      ['Currently working!', 'IN_PROGRESS', '', ['Duda 2']],
      ['Public Commissions', 'QUEUED', '', ['Primeiro', 'Segundo']],
      ['Patreon Commissions', 'QUEUED', 'Patreon', ['Lia (Ícone)']],
      ['Finished Work', 'SKIP', '', ['Teo']]
    ]);
    const work = lists[1].cards[0];
    expect(work.clientName).toBe('Duda');
    expect(work.description).toBe('Duas raposas');
    expect(work.requestedOn).toBe('2026-05-10');
    expect(work.steps).toEqual([{ name: 'Sketch', done: true }, { name: 'Lineart', done: false }]);
  });

  it('uses a queue the artist already has', () => {
    expect(readTrelloBoard(JSON.stringify(board), ['PATREON']).lists[3].queue).toBe('PATREON');
  });

  it('guesses the client without losing unusual names', () => {
    expect(['Duda 2 (2 Fullbodies)', 'Lia - Stickers', '~Rafa', '@Nina_Dragon', 'Teo', '2'].map(clientOf)).toEqual(['Duda', 'Lia', '~Rafa', '@Nina_Dragon', 'Teo', '2']);
  });

  it('refuses anything that is not a board', () => {
    for (const source of ['oi', '[]', 'null', '{"lists":1}']) expect(() => readTrelloBoard(source, [])).toThrowError(NotABoardError);
  });
});
