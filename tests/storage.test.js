import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { TAGS, createBoard, createCard, isValidUrl, removeCard } from '../js/board.js';
import { createSeedBoard } from '../js/seed.js';
import { BACKUP_KEY, STORAGE_KEY, loadBoard, loadInitialBoard, saveBoard } from '../js/storage.js';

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

  it('tem os 9 cursos iniciais, todos em "Quero aprender"', () => {
    assert.equal(board.cards.length, 9);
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
    assert.equal(first.board.cards.length, 9);

    // Usuário apaga um card; ao recarregar, o seed não volta.
    saveBoard(removeCard(first.board, 'seed-cs50-python'), storage);
    const second = loadInitialBoard(createSeedBoard, storage);
    assert.equal(second.status, 'ok');
    assert.equal(second.board.cards.length, 8);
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
    assert.equal(result.board.cards.length, 9);
    assert.equal(storage.getItem(BACKUP_KEY), 'lixo');
  });
});
