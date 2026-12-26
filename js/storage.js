// Persistência em localStorage. O storage é injetável para que os testes usem
// um objeto em memória no lugar do navegador.

import { exportBoard, importBoard } from './board.js';

export const STORAGE_KEY = 'kanban-estudos:v1';
export const BACKUP_KEY = 'kanban-estudos:v1:corrompido';
export const MIGRATIONS_KEY = 'kanban-estudos:migracoes';
export const PRE_MIGRATION_KEY = 'kanban-estudos:v1:antes-da-migracao';

// Em modo privado ou com cookies bloqueados, só acessar `localStorage` já
// pode lançar erro.
export function getDefaultStorage() {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return null;
    const probe = '__kanban_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

// Devolve { board, status }:
//   'ok'          quadro salvo e válido
//   'empty'       nada salvo ainda (primeiro acesso)
//   'corrupted'   havia dados, mas inválidos (cópia guardada em BACKUP_KEY)
//   'unavailable' navegador sem localStorage utilizável
export function loadBoard(storage = getDefaultStorage()) {
  if (!storage) return { board: null, status: 'unavailable' };

  let raw;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { board: null, status: 'unavailable' };
  }
  if (raw === null) return { board: null, status: 'empty' };

  try {
    return { board: importBoard(raw), status: 'ok' };
  } catch {
    try {
      storage.setItem(BACKUP_KEY, raw);
    } catch {
      // Sem espaço para o backup: segue em frente, o importante é não travar o app.
    }
    return { board: null, status: 'corrupted' };
  }
}

// Devolve true se salvou. Falha (cota cheia, storage indisponível) vira false
// para a interface avisar o usuário em vez de quebrar.
export function saveBoard(board, storage = getDefaultStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, exportBoard(board));
    return true;
  } catch {
    return false;
  }
}

function readAppliedMigrations(storage) {
  try {
    const ids = JSON.parse(storage.getItem(MIGRATIONS_KEY));
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

function markMigrations(migrations, storage) {
  if (!storage || migrations.length === 0) return;
  try {
    const ids = new Set([...readAppliedMigrations(storage), ...migrations.map((m) => m.id)]);
    storage.setItem(MIGRATIONS_KEY, JSON.stringify([...ids]));
  } catch {
    // Sem a marca, a migração roda de novo na próxima visita; ela não duplica cards.
  }
}

// Aplica as migrações pendentes a um quadro já salvo. A marca só é gravada
// depois do quadro. Em qualquer falha devolve o quadro original, que continua
// intacto no storage, e tenta de novo na próxima visita.
function runMigrations(board, migrations, storage) {
  const applied = readAppliedMigrations(storage);
  const pending = migrations.filter((m) => !applied.includes(m.id));
  if (pending.length === 0) return board;

  let next = board;
  try {
    for (const migration of pending) next = migration.apply(next);
    if (next !== board) {
      importBoard(exportBoard(next)); // lança erro se o resultado não puder ser recarregado
      storage.setItem(PRE_MIGRATION_KEY, storage.getItem(STORAGE_KEY));
    }
  } catch {
    return board;
  }

  if (next !== board && !saveBoard(next, storage)) return board;
  markMigrations(pending, storage);
  return next;
}

// Primeiro acesso: cria o quadro com os dados iniciais e salva. Nos acessos
// seguintes devolve o que estiver salvo, mesmo que o usuário tenha apagado
// todos os cards (um quadro vazio salvo não é "primeiro acesso"), mais as
// migrações que ainda não rodaram. O seed já inclui o que elas acrescentam.
export function loadInitialBoard(createSeed, storage = getDefaultStorage(), migrations = []) {
  const { board, status } = loadBoard(storage);
  if (status === 'ok') return { board: runMigrations(board, migrations, storage), status };

  const seeded = createSeed();
  const saved = saveBoard(seeded, storage);
  if (saved) markMigrations(migrations, storage);
  return { board: seeded, status: status === 'empty' ? 'seeded' : status, saved };
}
