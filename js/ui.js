// Interface: lê o estado, desenha o quadro e liga os eventos. Toda regra de
// negócio fica em board.js; aqui só tem DOM. Texto vindo do usuário entra
// sempre por textContent (nunca innerHTML), e links já chegam validados
// como http(s) pelo board.js.

import {
  COLUMNS,
  TAGS,
  ValidationError,
  addCard,
  calculateProgress,
  countByColumn,
  createCard,
  findColumn,
  findTag,
  getAdjacentColumn,
  getCard,
  getColumnCards,
  removeCard,
  shiftCard,
  updateCard,
} from './board.js';
import { createSeedBoard } from './seed.js';
import { getDefaultStorage, loadInitialBoard, saveBoard } from './storage.js';

const storage = getDefaultStorage();

const state = {
  board: null,
  tag: null, // filtro ativo (id da tag) ou null para todas
  editingId: null,
  deletingId: null,
  opener: null, // elemento que abriu o diálogo, para devolver o foco
};

const $ = (selector) => document.querySelector(selector);

const els = {
  board: $('#board'),
  filters: $('#filters'),
  progressBar: $('#progress-bar'),
  progressTitle: $('#progress-title'),
  progressText: $('#progress-text'),
  live: $('#live'),
  notice: $('#notice'),
  noticeText: $('#notice-text'),
  noticeClose: $('#notice-close'),
  newCard: $('#new-card'),
  cardDialog: $('#card-dialog'),
  cardDialogTitle: $('#card-dialog-title'),
  cardForm: $('#card-form'),
  formError: $('#form-error'),
  fields: {
    title: $('#f-title'),
    tag: $('#f-tag'),
    url: $('#f-url'),
    notes: $('#f-notes'),
  },
  confirmDialog: $('#confirm-dialog'),
  confirmText: $('#confirm-text'),
  confirmDelete: $('#confirm-delete'),
  cardTemplate: $('#card-template'),
};

const columnEls = {};
const filterButtons = new Map();

init();

function init() {
  const { board, status } = loadInitialBoard(createSeedBoard, storage);
  state.board = board;

  buildColumns();
  buildFilters();
  buildTagOptions();
  bindEvents();
  render();

  if (status === 'unavailable') {
    showNotice(
      'Este navegador não está deixando salvar dados (modo privado ou armazenamento bloqueado). ' +
        'O quadro funciona, mas as mudanças somem ao fechar a aba.',
    );
  } else if (status === 'corrupted') {
    showNotice(
      'Os dados salvos estavam danificados, então o quadro recomeçou com os cursos iniciais. ' +
        'Uma cópia dos dados antigos ficou guardada neste navegador.',
    );
  }

  document.documentElement.dataset.app = 'ready';
}

// ---------- Montagem inicial ----------

function buildColumns() {
  for (const column of COLUMNS) {
    const section = document.createElement('section');
    section.className = 'column';
    section.dataset.column = column.id;
    section.setAttribute('aria-labelledby', `col-${column.id}-title`);

    const head = document.createElement('div');
    head.className = 'column-head';

    const title = document.createElement('h2');
    title.id = `col-${column.id}-title`;
    title.tabIndex = -1;
    const titleText = document.createElement('span');
    titleText.textContent = column.title;
    const countLabel = document.createElement('span');
    countLabel.className = 'sr-only';
    title.append(titleText, countLabel);

    const count = document.createElement('span');
    count.className = 'count';
    count.setAttribute('aria-hidden', 'true');

    head.append(title, count);

    const list = document.createElement('ul');
    list.className = 'card-list';
    list.setAttribute('aria-labelledby', title.id);

    const empty = document.createElement('p');
    empty.className = 'empty';

    section.append(head, list, empty);
    els.board.append(section);
    columnEls[column.id] = { section, title, count, countLabel, list, empty };
  }
}

function buildFilters() {
  const options = [{ id: null, label: 'Todas', color: null }, ...TAGS];
  for (const tag of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'filter-btn';
    button.dataset.tag = tag.id ?? '';
    if (tag.color) {
      const dot = document.createElement('span');
      dot.className = 'filter-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.style.setProperty('--tag', tag.color);
      button.append(dot);
    }
    button.append(tag.label);
    els.filters.append(button);
    filterButtons.set(tag.id, button);
  }
}

function buildTagOptions() {
  for (const tag of TAGS) {
    const option = document.createElement('option');
    option.value = tag.id;
    option.textContent = tag.label;
    els.fields.tag.append(option);
  }
}

// ---------- Desenho ----------

function render({ focus } = {}) {
  const counts = countByColumn(state.board, state.tag);
  const tagLabel = state.tag ? findTag(state.tag).label : null;

  for (const column of COLUMNS) {
    const col = columnEls[column.id];
    const cards = getColumnCards(state.board, column.id, state.tag);
    const n = counts[column.id];

    col.count.textContent = String(n);
    col.countLabel.textContent = `, ${n} ${n === 1 ? 'card' : 'cards'}`;
    col.list.replaceChildren(...cards.map(renderCard));
    col.list.hidden = cards.length === 0;
    col.empty.hidden = cards.length > 0;
    col.empty.textContent = tagLabel ? `Nenhum card de ${tagLabel} aqui.` : 'Nenhum card aqui.';
  }

  for (const [tagId, button] of filterButtons) {
    button.setAttribute('aria-pressed', String(tagId === state.tag));
  }

  renderProgress(tagLabel);
  if (focus) restoreFocus(focus);
}

function renderCard(card) {
  const item = els.cardTemplate.content.firstElementChild.cloneNode(true);
  const article = item.querySelector('.card');
  const part = (role) => item.querySelector(`[data-role="${role}"]`);
  const tag = findTag(card.tag);

  article.dataset.cardId = card.id;
  article.style.setProperty('--tag', tag.color);
  part('tag').textContent = tag.label;
  part('title').textContent = card.title;

  if (card.notes) part('notes').textContent = card.notes;
  else part('notes').remove();

  if (card.url) {
    part('link').href = card.url;
    part('link-label').textContent = `: ${card.title} (abre em nova aba)`;
  } else {
    part('link').remove();
  }

  for (const [action, direction] of [['prev', -1], ['next', 1]]) {
    const button = item.querySelector(`[data-action="${action}"]`);
    const target = getAdjacentColumn(card.column, direction);
    if (target) button.setAttribute('aria-label', `Mover "${card.title}" para ${target.title}`);
    else button.remove();
  }
  item.querySelector('[data-action="edit"]').setAttribute('aria-label', `Editar "${card.title}"`);
  item.querySelector('[data-action="delete"]').setAttribute('aria-label', `Excluir "${card.title}"`);

  return item;
}

function renderProgress(tagLabel) {
  const { done, total, percent } = calculateProgress(state.board, state.tag);
  els.progressBar.value = percent;
  els.progressTitle.textContent = tagLabel ? `Progresso em ${tagLabel}` : 'Progresso geral';
  els.progressText.textContent = total === 0 ? 'Nenhum card ainda' : `${done} de ${total} dominados · ${percent}%`;
}

// Depois de redesenhar, o foco precisa voltar para um lugar que faça sentido;
// senão quem usa teclado ou leitor de tela volta para o topo da página.
function restoreFocus(focus) {
  if (focus.id) {
    const article = els.board.querySelector(`[data-card-id="${CSS.escape(focus.id)}"]`);
    if (article) {
      const fallbackOrder = [focus.action, 'next', 'prev', 'edit'];
      for (const action of fallbackOrder) {
        const button = article.querySelector(`[data-action="${action}"]`);
        if (button) {
          button.focus();
          return;
        }
      }
    }
  }
  if (focus.column) {
    columnEls[focus.column].title.focus();
    return;
  }
  els.board.focus();
}

// ---------- Estado ----------

function commit(board, { focus, message } = {}) {
  state.board = board;
  const saved = saveBoard(board, storage);
  render({ focus });
  if (message) announce(message);
  if (!saved && storage) {
    showNotice('Não foi possível salvar no navegador (espaço cheio?). As últimas mudanças podem se perder ao fechar a aba.');
  }
}

function announce(message) {
  els.live.textContent = '';
  // Esvaziar e preencher logo depois faz o leitor de tela repetir mensagens
  // iguais (ex.: mover dois cards seguidos para a mesma coluna). setTimeout em
  // vez de requestAnimationFrame, que fica pausado com a aba em segundo plano.
  setTimeout(() => {
    els.live.textContent = message;
  }, 50);
}

function showNotice(message) {
  els.noticeText.textContent = message;
  els.notice.hidden = false;
}

// Se o card salvo não aparece no filtro atual, tira o filtro para o
// usuário ver o que acabou de criar ou editar.
function revealCard(card) {
  if (state.tag && card.tag !== state.tag) {
    state.tag = null;
    return ' Filtro removido para mostrar o card.';
  }
  return '';
}

// ---------- Ações ----------

function moveBy(id, direction, action) {
  const next = shiftCard(state.board, id, direction);
  if (next === state.board) return;
  const card = getCard(next, id);
  commit(next, {
    focus: { id, action },
    message: `"${card.title}" movido para ${findColumn(card.column).title}.`,
  });
}

function openCardForm(id = null, opener = document.activeElement) {
  const card = id ? getCard(state.board, id) : null;
  state.editingId = card ? card.id : null;
  state.opener = opener;

  els.cardDialogTitle.textContent = card ? 'Editar card' : 'Novo card';
  els.fields.title.value = card?.title ?? '';
  els.fields.tag.value = card?.tag ?? state.tag ?? '';
  els.fields.url.value = card?.url ?? '';
  els.fields.notes.value = card?.notes ?? '';
  clearFormError();

  els.cardDialog.showModal();
  els.fields.title.focus();
}

function submitCardForm(event) {
  event.preventDefault();
  clearFormError();

  const input = {
    title: els.fields.title.value,
    tag: els.fields.tag.value,
    url: els.fields.url.value,
    notes: els.fields.notes.value,
  };

  try {
    let next;
    let card;
    let message;
    if (state.editingId) {
      next = updateCard(state.board, state.editingId, input);
      card = getCard(next, state.editingId);
      message = `"${card.title}" atualizado.`;
    } else {
      card = createCard(input);
      next = addCard(state.board, card);
      message = `"${card.title}" criado em ${findColumn(card.column).title}.`;
    }
    message += revealCard(card);

    closeDialog(els.cardDialog, { restoreFocus: false });
    commit(next, { focus: { id: card.id, action: 'edit' }, message });
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    showFormError(error);
  }
}

function showFormError(error) {
  els.formError.textContent = error.message;
  const field = els.fields[error.field];
  if (field) {
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', 'form-error');
    field.focus();
  }
}

function clearFormError() {
  els.formError.textContent = '';
  for (const field of Object.values(els.fields)) {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  }
}

function openConfirmDelete(id, opener) {
  const card = getCard(state.board, id);
  if (!card) return;
  state.deletingId = id;
  state.opener = opener;
  els.confirmText.textContent = `"${card.title}" será removido do quadro. Essa ação não pode ser desfeita.`;
  els.confirmDialog.showModal();
}

function confirmDelete() {
  const card = getCard(state.board, state.deletingId);
  if (!card) return;

  // Depois de excluir, o foco vai para o card vizinho da mesma coluna, ou
  // para o título da coluna se ela ficar vazia.
  const visible = getColumnCards(state.board, card.column, state.tag);
  const index = visible.findIndex((c) => c.id === card.id);
  const neighbor = visible[index + 1] ?? visible[index - 1];

  closeDialog(els.confirmDialog, { restoreFocus: false });
  commit(removeCard(state.board, card.id), {
    focus: neighbor ? { id: neighbor.id, action: 'edit' } : { column: card.column },
    message: `"${card.title}" excluído.`,
  });
}

function closeDialog(dialog, { restoreFocus = true } = {}) {
  if (!restoreFocus) state.opener = null;
  dialog.close();
}

function onDialogClose() {
  state.editingId = null;
  state.deletingId = null;
  if (state.opener?.isConnected) state.opener.focus();
  state.opener = null;
}

function setFilter(tagId) {
  state.tag = tagId;
  render();
  const n = state.tag ? state.board.cards.filter((c) => c.tag === state.tag).length : state.board.cards.length;
  const label = state.tag ? findTag(state.tag).label : null;
  announce(label ? `Mostrando ${n} ${n === 1 ? 'card' : 'cards'} de ${label}.` : `Mostrando todos os ${n} cards.`);
}

// ---------- Eventos ----------

function bindEvents() {
  els.newCard.addEventListener('click', (event) => openCardForm(null, event.currentTarget));

  els.board.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const id = button.closest('[data-card-id]')?.dataset.cardId;
    if (!id) return;

    switch (button.dataset.action) {
      case 'prev':
        moveBy(id, -1, 'prev');
        break;
      case 'next':
        moveBy(id, 1, 'next');
        break;
      case 'edit':
        openCardForm(id, button);
        break;
      case 'delete':
        openConfirmDelete(id, button);
        break;
    }
  });

  els.filters.addEventListener('click', (event) => {
    const button = event.target.closest('.filter-btn');
    if (!button) return;
    setFilter(button.dataset.tag || null);
  });

  els.cardForm.addEventListener('submit', submitCardForm);
  els.confirmDelete.addEventListener('click', confirmDelete);

  for (const dialog of [els.cardDialog, els.confirmDialog]) {
    dialog.addEventListener('close', onDialogClose);
    for (const button of dialog.querySelectorAll('[data-close]')) {
      button.addEventListener('click', () => closeDialog(dialog));
    }
  }

  els.noticeClose.addEventListener('click', () => {
    els.notice.hidden = true;
  });
}
