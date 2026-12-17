import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  COLUMNS,
  ImportError,
  ValidationError,
  addCard,
  calculateProgress,
  countByColumn,
  createBoard,
  createCard,
  exportBoard,
  filterCards,
  getColumnCards,
  importBoard,
  moveCard,
  moveCardBefore,
  removeCard,
  shiftCard,
  updateCard,
} from '../js/board.js';

const NOW = '2026-12-17T12:00:00.000Z';
const LATER = '2026-12-18T12:00:00.000Z';

function card(id, column, tag = 'python') {
  return createCard({ title: `Card ${id}`, tag }, { id, column, now: NOW });
}

function ids(board, column) {
  return getColumnCards(board, column).map((c) => c.id);
}

describe('createCard', () => {
  it('cria um card limpo na primeira coluna por padrão', () => {
    const c = createCard(
      { title: '  CS50  ', tag: 'Python', url: ' https://cs50.harvard.edu/python/ ', notes: '' },
      { id: 'a', now: NOW },
    );
    assert.deepEqual(c, {
      id: 'a',
      title: 'CS50',
      tag: 'python',
      url: 'https://cs50.harvard.edu/python/',
      notes: '',
      column: 'quero',
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  it('exige título e tecnologia conhecida', () => {
    assert.throws(() => createCard({ title: '  ', tag: 'python' }), ValidationError);
    assert.throws(() => createCard({ title: 'Rust', tag: 'rust' }), /Escolha uma tecnologia/);
  });

  it('informa qual campo está inválido', () => {
    const fieldOf = (input) => {
      try {
        createCard(input);
      } catch (error) {
        return error.field;
      }
      return null;
    };
    assert.equal(fieldOf({ title: '', tag: 'ia' }), 'title');
    assert.equal(fieldOf({ title: 'X', tag: '' }), 'tag');
    assert.equal(fieldOf({ title: 'X', tag: 'ia', url: 'ftp://x' }), 'url');
    assert.equal(fieldOf({ title: 'X', tag: 'ia', notes: 'a'.repeat(2001) }), 'notes');
  });

  it('recusa links que não são http(s)', () => {
    assert.throws(() => createCard({ title: 'X', tag: 'ia', url: 'javascript:alert(1)' }), /http/);
    assert.throws(() => createCard({ title: 'X', tag: 'ia', url: 'curso.com' }), /http/);
  });

  it('aceita a tag pelo nome com acento', () => {
    assert.equal(createCard({ title: 'X', tag: 'inglês' }).tag, 'ingles');
  });
});

describe('editar e excluir', () => {
  it('atualiza só os campos enviados e mantém a coluna', () => {
    const board = createBoard([card('a', 'estudando')]);
    const next = updateCard(board, 'a', { title: 'Novo', notes: 'nota' }, { now: LATER });
    assert.equal(next.cards[0].title, 'Novo');
    assert.equal(next.cards[0].notes, 'nota');
    assert.equal(next.cards[0].column, 'estudando');
    assert.equal(next.cards[0].updatedAt, LATER);
    assert.equal(board.cards[0].title, 'Card a', 'o quadro original não muda');
  });

  it('valida a edição', () => {
    const board = createBoard([card('a', 'quero')]);
    assert.throws(() => updateCard(board, 'a', { title: '' }), ValidationError);
  });

  it('remove o card e falha para id desconhecido', () => {
    const board = createBoard([card('a', 'quero'), card('b', 'quero')]);
    assert.deepEqual(removeCard(board, 'a').cards.map((c) => c.id), ['b']);
    assert.throws(() => removeCard(board, 'zzz'), /não encontrado/);
  });

  it('não aceita id duplicado', () => {
    const board = createBoard([card('a', 'quero')]);
    assert.throws(() => addCard(board, card('a', 'dominei')), ValidationError);
  });
});

describe('moveCard', () => {
  const board = createBoard([card('a', 'quero'), card('b', 'quero'), card('c', 'estudando'), card('d', 'estudando')]);

  it('move para o fim da coluna de destino', () => {
    const next = moveCard(board, 'a', 'estudando', undefined, { now: LATER });
    assert.deepEqual(ids(next, 'quero'), ['b']);
    assert.deepEqual(ids(next, 'estudando'), ['c', 'd', 'a']);
    assert.equal(next.cards.find((c) => c.id === 'a').updatedAt, LATER);
  });

  it('move para uma posição específica', () => {
    const next = moveCard(board, 'a', 'estudando', 1);
    assert.deepEqual(ids(next, 'estudando'), ['c', 'a', 'd']);
  });

  it('reordena dentro da mesma coluna', () => {
    const next = moveCard(board, 'b', 'quero', 0);
    assert.deepEqual(ids(next, 'quero'), ['b', 'a']);
  });

  it('move para uma coluna vazia', () => {
    const next = moveCard(board, 'c', 'dominei');
    assert.deepEqual(ids(next, 'dominei'), ['c']);
    assert.equal(next.cards.length, board.cards.length);
  });

  it('recusa coluna ou card desconhecidos', () => {
    assert.throws(() => moveCard(board, 'a', 'feito'), /Coluna desconhecida/);
    assert.throws(() => moveCard(board, 'zzz', 'dominei'), /não encontrado/);
  });
});

describe('moveCardBefore (arrastar e soltar)', () => {
  const board = createBoard([
    card('a', 'quero', 'python'),
    card('b', 'quero', 'sql'),
    card('c', 'estudando', 'python'),
    card('d', 'estudando', 'sql'),
    card('e', 'estudando', 'python'),
  ]);

  it('solta antes de um card de outra coluna', () => {
    const next = moveCardBefore(board, 'a', 'estudando', 'd');
    assert.deepEqual(ids(next, 'estudando'), ['c', 'a', 'd', 'e']);
    assert.deepEqual(ids(next, 'quero'), ['b']);
  });

  it('sem vizinho, solta no fim da coluna', () => {
    assert.deepEqual(ids(moveCardBefore(board, 'a', 'estudando', null), 'estudando'), ['c', 'd', 'e', 'a']);
  });

  it('reordena na mesma coluna', () => {
    assert.deepEqual(ids(moveCardBefore(board, 'e', 'estudando', 'c'), 'estudando'), ['e', 'c', 'd']);
  });

  it('com filtro, a posição segue o card visível apontado', () => {
    // Filtro em Python: na coluna "estudando" aparecem só c e e. Soltar
    // antes de "e" deve cair entre d (escondido) e e.
    const next = moveCardBefore(board, 'a', 'estudando', 'e');
    assert.deepEqual(ids(next, 'estudando'), ['c', 'd', 'a', 'e']);
  });

  it('soltar no mesmo lugar devolve o mesmo quadro', () => {
    assert.equal(moveCardBefore(board, 'c', 'estudando', 'd'), board);
    assert.equal(moveCardBefore(board, 'e', 'estudando', null), board);
  });

  it('recusa vizinho que não está na coluna de destino', () => {
    assert.throws(() => moveCardBefore(board, 'a', 'estudando', 'b'), /referência/);
  });
});

describe('shiftCard (botões de teclado)', () => {
  const board = createBoard([card('a', 'quero'), card('b', 'dominei')]);

  it('avança e volta uma coluna', () => {
    assert.equal(shiftCard(board, 'a', 1).cards.find((c) => c.id === 'a').column, 'estudando');
    assert.equal(shiftCard(board, 'b', -1).cards.find((c) => c.id === 'b').column, 'estudando');
  });

  it('não sai do quadro nas pontas', () => {
    assert.equal(shiftCard(board, 'a', -1), board);
    assert.equal(shiftCard(board, 'b', 1), board);
  });
});

describe('filtro por tag e contadores', () => {
  const board = createBoard([
    card('a', 'quero', 'python'),
    card('b', 'quero', 'sql'),
    card('c', 'estudando', 'python'),
    card('d', 'dominei', 'aws'),
  ]);

  it('sem tag devolve todos os cards', () => {
    assert.equal(filterCards(board.cards, null).length, 4);
  });

  it('filtra por tag', () => {
    assert.deepEqual(filterCards(board.cards, 'python').map((c) => c.id), ['a', 'c']);
    assert.deepEqual(getColumnCards(board, 'quero', 'sql').map((c) => c.id), ['b']);
  });

  it('conta cards por coluna, com e sem filtro', () => {
    assert.deepEqual(countByColumn(board), { quero: 2, estudando: 1, dominei: 1 });
    assert.deepEqual(countByColumn(board, 'python'), { quero: 1, estudando: 1, dominei: 0 });
  });
});

describe('calculateProgress', () => {
  it('é 0% com o quadro vazio, sem dividir por zero', () => {
    assert.deepEqual(calculateProgress(createBoard()), { done: 0, total: 0, percent: 0 });
  });

  it('calcula a porcentagem em "Dominei", arredondada', () => {
    const board = createBoard([card('a', 'dominei'), card('b', 'quero'), card('c', 'estudando')]);
    assert.deepEqual(calculateProgress(board), { done: 1, total: 3, percent: 33 });
    const twoThirds = moveCard(board, 'b', 'dominei');
    assert.deepEqual(calculateProgress(twoThirds), { done: 2, total: 3, percent: 67 });
  });

  it('chega a 100% com tudo dominado', () => {
    const board = createBoard([card('a', 'dominei'), card('b', 'dominei')]);
    assert.equal(calculateProgress(board).percent, 100);
  });

  it('respeita o filtro de tag', () => {
    const board = createBoard([card('a', 'dominei', 'sql'), card('b', 'quero', 'python')]);
    assert.equal(calculateProgress(board, 'sql').percent, 100);
  });
});

describe('exportar e importar', () => {
  const board = createBoard([card('a', 'quero', 'ia'), card('b', 'dominei', 'ingles')]);

  it('ida e volta preserva o quadro', () => {
    const json = exportBoard(board, { now: NOW });
    const data = JSON.parse(json);
    assert.equal(data.app, 'kanban-estudos');
    assert.equal(data.version, 1);
    assert.equal(data.exportedAt, NOW);
    assert.deepEqual(importBoard(json), board);
  });

  it('completa id e datas ausentes e descarta campos desconhecidos', () => {
    const json = JSON.stringify({ cards: [{ title: 'SQL', tag: 'SQL', column: 'estudando', extra: 'x' }] });
    const imported = importBoard(json, { now: NOW, makeId: () => 'novo' });
    assert.deepEqual(imported.cards, [
      {
        id: 'novo',
        title: 'SQL',
        tag: 'sql',
        url: '',
        notes: '',
        column: 'estudando',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ]);
  });

  const invalid = [
    ['arquivo vazio', '   ', /vazio/],
    ['JSON quebrado', '{"cards": [', /não é um JSON válido/],
    ['sem lista de cards', '{"itens": []}', /lista "cards"/],
    ['lista no lugar de objeto', '[]', /lista "cards"/],
    ['versão mais nova', '{"version": 2, "cards": []}', /versão mais nova/],
    ['tag desconhecida', '{"cards": [{"title": "Java", "tag": "java"}]}', /Card 1: Escolha uma tecnologia/],
    ['coluna desconhecida', '{"cards": [{"title": "X", "tag": "ia", "column": "feito"}]}', /coluna "feito"/],
    ['link perigoso', '{"cards": [{"title": "X", "tag": "ia", "url": "javascript:alert(1)"}]}', /http/],
    [
      'id repetido',
      '{"cards": [{"id": "x", "title": "A", "tag": "ia"}, {"id": "x", "title": "B", "tag": "ia"}]}',
      /Card 2: id "x" repetido/,
    ],
  ];

  for (const [name, text, message] of invalid) {
    it(`recusa ${name} com mensagem clara`, () => {
      assert.throws(() => importBoard(text), (error) => {
        assert.ok(error instanceof ImportError);
        assert.match(error.message, message);
        return true;
      });
    });
  }

  it('recusa arquivo grande demais antes de converter', () => {
    const huge = `{"cards": [], "x": "${'a'.repeat(1_000_001)}"}`;
    assert.throws(() => importBoard(huge), /grande demais/);
  });

  it('lista todos os problemas encontrados', () => {
    const text = JSON.stringify({ cards: [{ title: '', tag: 'ia' }, { title: 'X', tag: 'go' }, 'texto'] });
    assert.throws(() => importBoard(text), (error) => {
      assert.equal(error.details.length, 3);
      assert.match(error.message, /e mais 2 problemas/);
      return true;
    });
  });

  it('aceita todas as colunas definidas', () => {
    const cards = COLUMNS.map((c, i) => ({ id: String(i), title: c.title, tag: 'apis', column: c.id }));
    assert.equal(importBoard(JSON.stringify({ cards })).cards.length, COLUMNS.length);
  });
});
