// Regras do quadro. Funções puras: recebem um quadro e devolvem um quadro novo,
// sem tocar em DOM nem em localStorage. Assim o mesmo código roda no navegador
// e nos testes do Node.

export const BOARD_VERSION = 1;

export const COLUMNS = Object.freeze([
  Object.freeze({ id: 'quero', title: 'Quero aprender' }),
  Object.freeze({ id: 'estudando', title: 'Estudando' }),
  Object.freeze({ id: 'dominei', title: 'Dominei' }),
]);

// Cores escolhidas para ter contraste de pelo menos 4.5:1 sobre branco,
// então servem tanto para a borda do card quanto para o texto da tag.
export const TAGS = Object.freeze([
  Object.freeze({ id: 'python', label: 'Python', color: '#1D4ED8' }),
  Object.freeze({ id: 'sql', label: 'SQL', color: '#0F766E' }),
  Object.freeze({ id: 'aws', label: 'AWS', color: '#B33A0A' }),
  Object.freeze({ id: 'ia', label: 'IA', color: '#7C3AED' }),
  Object.freeze({ id: 'apis', label: 'APIs', color: '#166534' }),
  Object.freeze({ id: 'ingles', label: 'Inglês', color: '#BE123C' }),
  Object.freeze({ id: 'deploy', label: 'Deploy', color: '#A21CAF' }),
]);

// importBytes: um quadro com 1000 cards cheios fica bem abaixo de 1 MB; o
// limite só barra arquivos que claramente não são um backup deste app.
export const LIMITS = Object.freeze({ title: 120, notes: 2000, url: 2048, cards: 1000, importBytes: 1_000_000 });

const DONE_COLUMN = 'dominei';
const FIRST_COLUMN = COLUMNS[0].id;

// `field` diz qual campo do formulário causou o erro, para a interface
// marcar e focar o campo certo.
export class ValidationError extends Error {
  constructor(message, field = null) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

export class ImportError extends Error {
  constructor(message, details = []) {
    super(message);
    this.name = 'ImportError';
    this.details = details;
  }
}

export function generateId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function findColumn(columnId) {
  return COLUMNS.find((column) => column.id === columnId) ?? null;
}

export function findTag(tagId) {
  return TAGS.find((tag) => tag.id === tagId) ?? null;
}

// Aceita o id ("ingles") ou o nome ("Inglês", "inglês"), para facilitar
// arquivos de importação editados à mão.
export function resolveTag(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLocaleLowerCase('pt-BR');
  return TAGS.find((tag) => tag.id === key || tag.label.toLocaleLowerCase('pt-BR') === key) ?? null;
}

export function isValidUrl(value) {
  if (typeof value !== 'string' || value.length > LIMITS.url) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function createBoard(cards = []) {
  return { version: BOARD_VERSION, cards: [...cards] };
}

// Valida e limpa os campos editáveis de um card. Lança ValidationError com uma
// mensagem pronta para mostrar ao usuário.
export function normalizeCardInput(input = {}) {
  const title = String(input.title ?? '').trim();
  const url = String(input.url ?? '').trim();
  const notes = String(input.notes ?? '').trim();
  const tag = resolveTag(input.tag);

  if (!title) throw new ValidationError('Informe um título para o card.', 'title');
  if (title.length > LIMITS.title) {
    throw new ValidationError(`O título pode ter no máximo ${LIMITS.title} caracteres.`, 'title');
  }
  if (!tag) {
    throw new ValidationError(`Escolha uma tecnologia: ${TAGS.map((t) => t.label).join(', ')}.`, 'tag');
  }
  if (url && !isValidUrl(url)) {
    throw new ValidationError('O link do curso precisa começar com http:// ou https://.', 'url');
  }
  if (notes.length > LIMITS.notes) {
    throw new ValidationError(`As notas podem ter no máximo ${LIMITS.notes} caracteres.`, 'notes');
  }

  return { title, tag: tag.id, url, notes };
}

export function createCard(input, { id = generateId(), column = FIRST_COLUMN, now = new Date().toISOString() } = {}) {
  if (!findColumn(column)) throw new ValidationError(`Coluna desconhecida: ${column}.`);
  return { id, ...normalizeCardInput(input), column, createdAt: now, updatedAt: now };
}

function indexOfCard(board, id) {
  const index = board.cards.findIndex((card) => card.id === id);
  if (index === -1) throw new ValidationError('Card não encontrado.');
  return index;
}

export function getCard(board, id) {
  return board.cards.find((card) => card.id === id) ?? null;
}

export function addCard(board, card) {
  if (getCard(board, card.id)) throw new ValidationError('Já existe um card com esse id.');
  return { ...board, cards: [...board.cards, card] };
}

export function updateCard(board, id, changes, { now = new Date().toISOString() } = {}) {
  const index = indexOfCard(board, id);
  const current = board.cards[index];
  const fields = normalizeCardInput({ ...current, ...changes });
  const cards = [...board.cards];
  cards[index] = { ...current, ...fields, updatedAt: now };
  return { ...board, cards };
}

export function removeCard(board, id) {
  indexOfCard(board, id);
  return { ...board, cards: board.cards.filter((card) => card.id !== id) };
}

// Move o card para outra coluna (ou reordena na mesma). `toIndex` é a posição
// dentro da coluna de destino; sem ele, o card vai para o fim da coluna.
export function moveCard(board, id, toColumn, toIndex, { now = new Date().toISOString() } = {}) {
  if (!findColumn(toColumn)) throw new ValidationError(`Coluna desconhecida: ${toColumn}.`);
  const card = board.cards[indexOfCard(board, id)];
  const rest = board.cards.filter((c) => c.id !== id);
  const targetCards = rest.filter((c) => c.column === toColumn);
  const moved = card.column === toColumn ? card : { ...card, column: toColumn, updatedAt: now };

  let insertAt;
  if (Number.isInteger(toIndex) && toIndex >= 0 && toIndex < targetCards.length) {
    insertAt = rest.indexOf(targetCards[toIndex]);
  } else if (targetCards.length > 0) {
    insertAt = rest.indexOf(targetCards[targetCards.length - 1]) + 1;
  } else {
    insertAt = rest.length;
  }

  const cards = [...rest.slice(0, insertAt), moved, ...rest.slice(insertAt)];
  return { ...board, cards };
}

// Move o card para logo antes de `beforeId` na coluna de destino (null = fim
// da coluna). É o que o arrastar e soltar usa: apontar o vizinho pelo id, e
// não por índice, mantém a posição certa mesmo com o filtro de tag
// escondendo parte dos cards. Se nada muda, devolve o mesmo quadro.
export function moveCardBefore(board, id, toColumn, beforeId = null, options) {
  if (!findColumn(toColumn)) throw new ValidationError(`Coluna desconhecida: ${toColumn}.`);
  indexOfCard(board, id);

  let toIndex;
  if (beforeId !== null) {
    const target = board.cards.filter((c) => c.column === toColumn && c.id !== id);
    toIndex = target.findIndex((c) => c.id === beforeId);
    if (toIndex === -1) throw new ValidationError('O card de referência não está na coluna de destino.');
  }

  const next = moveCard(board, id, toColumn, toIndex, options);
  const unchanged = next.cards.every((c, i) => c.id === board.cards[i].id && c.column === board.cards[i].column);
  return unchanged ? board : next;
}

export function getAdjacentColumn(columnId, direction) {
  const index = COLUMNS.findIndex((column) => column.id === columnId);
  if (index === -1) return null;
  return COLUMNS[index + direction] ?? null;
}

// Usado pelos botões "mover para a próxima/anterior": +1 avança, -1 volta.
// Nas pontas do quadro devolve o mesmo quadro, sem erro.
export function shiftCard(board, id, direction, options) {
  const card = board.cards[indexOfCard(board, id)];
  const target = getAdjacentColumn(card.column, direction);
  if (!target) return board;
  return moveCard(board, id, target.id, undefined, options);
}

export function filterCards(cards, tagId) {
  if (!tagId) return cards;
  return cards.filter((card) => card.tag === tagId);
}

export function getColumnCards(board, columnId, tagId = null) {
  return filterCards(
    board.cards.filter((card) => card.column === columnId),
    tagId,
  );
}

export function countByColumn(board, tagId = null) {
  const counts = Object.fromEntries(COLUMNS.map((column) => [column.id, 0]));
  for (const card of filterCards(board.cards, tagId)) counts[card.column] += 1;
  return counts;
}

export function calculateProgress(board, tagId = null) {
  const cards = filterCards(board.cards, tagId);
  const total = cards.length;
  const done = cards.filter((card) => card.column === DONE_COLUMN).length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { done, total, percent };
}

export function exportBoard(board, { now = new Date().toISOString() } = {}) {
  const data = {
    app: 'kanban-estudos',
    version: BOARD_VERSION,
    exportedAt: now,
    cards: board.cards,
  };
  return JSON.stringify(data, null, 2);
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

// Valida um objeto já convertido de JSON e devolve um quadro limpo (campos
// desconhecidos são descartados). Junta todos os problemas encontrados para o
// usuário corrigir o arquivo de uma vez.
export function parseBoardData(data, { now = new Date().toISOString(), makeId = generateId } = {}) {
  if (!isPlainObject(data) || !Array.isArray(data.cards)) {
    throw new ImportError('Formato não reconhecido: o arquivo precisa ter uma lista "cards".');
  }
  if (data.version !== undefined && (!Number.isInteger(data.version) || data.version < 1)) {
    throw new ImportError('Formato não reconhecido: o campo "version" é inválido.');
  }
  if (data.version > BOARD_VERSION) {
    throw new ImportError('Este arquivo foi gerado por uma versão mais nova do app e não pode ser importado.');
  }
  if (data.cards.length > LIMITS.cards) {
    throw new ImportError(`O arquivo tem ${data.cards.length} cards; o limite é ${LIMITS.cards}.`);
  }

  const errors = [];
  const seenIds = new Set();
  const cards = [];

  data.cards.forEach((raw, i) => {
    const label = `Card ${i + 1}`;
    if (!isPlainObject(raw)) {
      errors.push(`${label}: não é um objeto.`);
      return;
    }

    let fields;
    try {
      fields = normalizeCardInput(raw);
    } catch (error) {
      errors.push(`${label}: ${error.message}`);
      return;
    }

    const column = raw.column ?? FIRST_COLUMN;
    if (!findColumn(column)) {
      errors.push(`${label}: coluna "${column}" não existe (use ${COLUMNS.map((c) => c.id).join(', ')}).`);
      return;
    }

    let id = raw.id ?? makeId();
    if (typeof id !== 'string' || !id.trim()) {
      errors.push(`${label}: o campo "id" precisa ser um texto.`);
      return;
    }
    id = id.trim();
    if (seenIds.has(id)) {
      errors.push(`${label}: id "${id}" repetido.`);
      return;
    }
    seenIds.add(id);

    const createdAt = isValidDate(raw.createdAt) ? raw.createdAt : now;
    const updatedAt = isValidDate(raw.updatedAt) ? raw.updatedAt : createdAt;
    cards.push({ id, ...fields, column, createdAt, updatedAt });
  });

  if (errors.length > 0) {
    const extra = errors.length > 1 ? ` (e mais ${errors.length - 1} problema${errors.length > 2 ? 's' : ''})` : '';
    throw new ImportError(`Arquivo inválido. ${errors[0]}${extra}`, errors);
  }

  return createBoard(cards);
}

export function importBoard(text, options) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new ImportError('O arquivo está vazio.');
  }
  if (text.length > LIMITS.importBytes) {
    throw new ImportError('O arquivo é grande demais para ser um backup deste quadro (máximo de 1 MB).');
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError('O arquivo não é um JSON válido.');
  }
  return parseBoardData(data, options);
}
