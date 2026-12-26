import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { LIMITS, TAGS, createBoard, createCard, getCard, isValidUrl, moveCard, removeCard, updateCard } from '../js/board.js';
import { MIGRATIONS, createSeedBoard } from '../js/seed.js';
import {
  BACKUP_KEY,
  MIGRATIONS_KEY,
  PRE_MIGRATION_KEY,
  STORAGE_KEY,
  loadBoard,
  loadInitialBoard,
  saveBoard,
} from '../js/storage.js';

// Imita a API do localStorage em memória.
function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    data,
  };
}

function fullStorage() {
  return {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
}

describe('seed', () => {
  const board = createSeedBoard();

  it('tem os 14 cursos iniciais, todos em "Quero aprender"', () => {
    assert.equal(board.cards.length, 14);
    assert.ok(board.cards.every((c) => c.column === 'quero'));
  });

  it('usa só tags e links válidos', () => {
    const tagIds = TAGS.map((t) => t.id);
    for (const c of board.cards) {
      assert.ok(tagIds.includes(c.tag), `${c.title} tem tag válida`);
      assert.ok(c.url === '' || isValidUrl(c.url), `${c.title} tem link válido`);
    }
  });

  it('o card de inglês não tem link', () => {
    assert.equal(board.cards.find((c) => c.tag === 'ingles').url, '');
  });
});

describe('storage', () => {
  it('salva e carrega o mesmo quadro', () => {
    const storage = memoryStorage();
    const board = createBoard([createCard({ title: 'A', tag: 'sql' }, { id: 'a' })]);
    assert.equal(saveBoard(board, storage), true);
    assert.deepEqual(loadBoard(storage), { board, status: 'ok' });
  });

  it('sinaliza primeiro acesso', () => {
    assert.deepEqual(loadBoard(memoryStorage()), { board: null, status: 'empty' });
  });

  it('guarda uma cópia dos dados corrompidos', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{quebrado' });
    assert.equal(loadBoard(storage).status, 'corrupted');
    assert.equal(storage.getItem(BACKUP_KEY), '{quebrado');
  });

  it('devolve false quando não consegue salvar', () => {
    assert.equal(saveBoard(createBoard(), fullStorage()), false);
    assert.equal(saveBoard(createBoard(), null), false);
  });

  it('informa storage indisponível', () => {
    assert.equal(loadBoard(null).status, 'unavailable');
  });
});

describe('loadInitialBoard', () => {
  it('carrega o seed só no primeiro acesso', () => {
    const storage = memoryStorage();
    const first = loadInitialBoard(createSeedBoard, storage);
    assert.equal(first.status, 'seeded');
    assert.equal(first.board.cards.length, 14);

    // Usuário apaga um card; ao recarregar, o seed não volta.
    saveBoard(removeCard(first.board, 'seed-cs50-python'), storage);
    const second = loadInitialBoard(createSeedBoard, storage);
    assert.equal(second.status, 'ok');
    assert.equal(second.board.cards.length, 13);
  });

  it('um quadro vazio salvo continua vazio', () => {
    const storage = memoryStorage();
    saveBoard(createBoard(), storage);
    assert.equal(loadInitialBoard(createSeedBoard, storage).board.cards.length, 0);
  });

  it('com dados corrompidos, recomeça pelo seed e avisa', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: 'lixo' });
    const result = loadInitialBoard(createSeedBoard, storage);
    assert.equal(result.status, 'corrupted');
    assert.equal(result.board.cards.length, 14);
    assert.equal(storage.getItem(BACKUP_KEY), 'lixo');
  });
});

describe('migração de quadros já salvos', () => {
  const NEW_IDS = [
    'seed-hf-agentic-rag',
    'seed-fastapi-tutorial',
    'seed-avaliar-agente',
    'seed-kaggle-intro-ml',
    'seed-docker-deploy',
  ];
  const NOTE = 'Opcional: usa Node.js';
  const open = (storage) => loadInitialBoard(createSeedBoard, storage, MIGRATIONS).board;
  const without = (board, id) => board.cards.filter((c) => c.id !== id);

  // Quadro como a versão anterior deixava: 9 cards, sem a nota.
  function oldBoard() {
    const seed = createSeedBoard({ now: '2026-12-17T12:00:00.000Z' });
    const cards = seed.cards.filter((c) => !NEW_IDS.includes(c.id));
    return updateCard(createBoard(cards), 'seed-fcc-apis', { notes: '' });
  }

  function storageWith(board) {
    const storage = memoryStorage();
    saveBoard(board, storage);
    return storage;
  }

  it('acrescenta os 5 cards e mantém os outros como estavam', () => {
    let before = moveCard(oldBoard(), 'seed-cs50-python', 'dominei');
    before = removeCard(before, 'seed-kaggle-sql');
    before = updateCard(before, 'seed-cs50-ai', { title: 'Meu título', notes: 'minha nota' });
    before = createBoard([...before.cards, createCard({ title: 'Meu card', tag: 'sql' }, { id: 'meu', column: 'estudando' })]);
    const storage = storageWith(before);
    const raw = storage.getItem(STORAGE_KEY);

    const after = open(storage);
    const n = before.cards.length;
    assert.deepEqual(without(createBoard(after.cards.slice(0, n)), 'seed-fcc-apis'), without(before, 'seed-fcc-apis'));
    assert.deepEqual(after.cards.slice(0, n).map((c) => c.id), before.cards.map((c) => c.id));
    assert.deepEqual(after.cards.slice(n).map((c) => c.id), NEW_IDS);
    assert.ok(after.cards.slice(n).every((c) => c.column === 'quero'));
    assert.equal(getCard(after, 'seed-fcc-apis').notes, NOTE);
    assert.equal(storage.getItem(PRE_MIGRATION_KEY), raw);
    assert.deepEqual(loadBoard(storage).board, after);
  });

  it('roda uma única vez: card apagado depois não volta', () => {
    const storage = storageWith(oldBoard());
    const first = open(storage);
    assert.deepEqual(open(storage), first);
    saveBoard(removeCard(first, 'seed-docker-deploy'), storage);
    assert.equal(open(storage).cards.length, 13);
  });

  it('não duplica se a marca se perder nem se já houver card com o mesmo título', () => {
    const own = createCard({ title: ' docker e deploy do AGENTE ', tag: 'apis' }, { id: 'meu' });
    const storage = storageWith(createBoard([...oldBoard().cards, own]));
    const first = open(storage);
    assert.equal(first.cards.length, 14);
    storage.removeItem(MIGRATIONS_KEY);
    assert.deepEqual(open(storage), first);
  });

  it('acrescenta a nota sem apagar a do usuário e sem mover o card', () => {
    let board = updateCard(oldBoard(), 'seed-fcc-apis', { notes: 'minha nota' });
    board = moveCard(board, 'seed-fcc-apis', 'estudando');
    const card = getCard(open(storageWith(board)), 'seed-fcc-apis');
    assert.equal(card.notes, `minha nota\n${NOTE}`);
    assert.equal(card.column, 'estudando');
  });

  it('não recria o card do freeCodeCamp apagado', () => {
    const after = open(storageWith(removeCard(oldBoard(), 'seed-fcc-apis')));
    assert.equal(getCard(after, 'seed-fcc-apis'), null);
  });

  it('nota cheia fica como está', () => {
    const notes = 'a'.repeat(LIMITS.notes);
    const after = open(storageWith(updateCard(oldBoard(), 'seed-fcc-apis', { notes })));
    assert.equal(getCard(after, 'seed-fcc-apis').notes, notes);
    assert.equal(after.cards.length, 14);
  });

  for (const key of [PRE_MIGRATION_KEY, STORAGE_KEY]) {
    it(`falha ao gravar ${key}: mantém o quadro e tenta de novo depois`, () => {
      const storage = storageWith(oldBoard());
      const raw = storage.getItem(STORAGE_KEY);
      const { setItem } = storage;
      storage.setItem = (k, v) => {
        if (k === key) throw new Error('QuotaExceededError');
        setItem(k, v);
      };
      assert.equal(open(storage).cards.length, 9);
      assert.equal(storage.getItem(STORAGE_KEY), raw);
      assert.equal(storage.getItem(MIGRATIONS_KEY), null);

      storage.setItem = setItem;
      assert.equal(open(storage).cards.length, 14);
    });
  }

  it('não passa do limite de cards, o que deixaria o quadro ilegível', () => {
    const cards = Array.from({ length: LIMITS.cards }, (_, i) => createCard({ title: `C${i}`, tag: 'ia' }, { id: `c${i}` }));
    const storage = storageWith(createBoard(cards));
    const raw = storage.getItem(STORAGE_KEY);
    assert.equal(open(storage).cards.length, LIMITS.cards);
    assert.equal(storage.getItem(STORAGE_KEY), raw);
  });

  it('primeiro acesso já nasce com tudo e com a marca gravada', () => {
    const storage = memoryStorage();
    const first = open(storage);
    assert.equal(first.cards.length, 14);
    assert.equal(getCard(first, 'seed-fcc-apis').notes, NOTE);
    saveBoard(removeCard(first, 'seed-docker-deploy'), storage);
    assert.equal(open(storage).cards.length, 13);
  });
});
