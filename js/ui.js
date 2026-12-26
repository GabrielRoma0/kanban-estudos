// Interface: lê o estado, desenha o quadro e liga os eventos. Toda regra de
// negócio fica em board.js; aqui só tem DOM. Texto vindo do usuário entra
// sempre por textContent (nunca innerHTML), e links já chegam validados
// como http(s) pelo board.js.

import {
  COLUMNS,
  ImportError,
  LIMITS,
  TAGS,
  ValidationError,
  addCard,
  calculateProgress,
  countByColumn,
  exportBoard,
  createCard,
  findColumn,
  findTag,
  getAdjacentColumn,
  getCard,
  getColumnCards,
  importBoard,
  moveCardBefore,
  removeCard,
  shiftCard,
  updateCard,
} from './board.js';
import { MIGRATIONS, createSeedBoard } from './seed.js';
import { getDefaultStorage, loadInitialBoard, saveBoard } from './storage.js';

const storage = getDefaultStorage();

const state = {
  board: null,
  tag: null, // filtro ativo (id da tag) ou null para todas
  editingId: null,
  onConfirm: null, // ação do botão de confirmar no diálogo de confirmação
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
  confirmTitle: $('#confirm-title'),
  confirmText: $('#confirm-text'),
  confirmOk: $('#confirm-ok'),
  messageDialog: $('#message-dialog'),
  messageTitle: $('#message-title'),
  messageText: $('#message-text'),
  messageDetails: $('#message-details'),
  exportButton: $('#export-board'),
  importButton: $('#import-board'),
  importFile: $('#import-file'),
  cardTemplate: $('#card-template'),
};

const columnEls = {};
const filterButtons = new Map();

init();

function init() {
  const { board, status } = loadInitialBoard(createSeedBoard, storage, MIGRATIONS);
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

// Diálogo de confirmação genérico: usado para excluir card e para importar.
function openConfirm({ title, text, confirmLabel, onConfirm }, opener) {
  els.confirmTitle.textContent = title;
  els.confirmText.textContent = text;
  els.confirmOk.textContent = confirmLabel;
  state.onConfirm = onConfirm;
  state.opener = opener;
  els.confirmDialog.showModal();
}

function openMessage({ title, text, details = [] }, opener) {
  els.messageTitle.textContent = title;
  els.messageText.textContent = text;
  els.messageDetails.replaceChildren(
    ...details.map((detail) => {
      const li = document.createElement('li');
      li.textContent = detail;
      return li;
    }),
  );
  state.opener = opener;
  els.messageDialog.showModal();
}

function openConfirmDelete(id, opener) {
  const card = getCard(state.board, id);
  if (!card) return;
  openConfirm(
    {
      title: 'Excluir card?',
      text: `"${card.title}" será removido do quadro. Essa ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      onConfirm: () => deleteCard(card.id),
    },
    opener,
  );
}

function deleteCard(id) {
  const card = getCard(state.board, id);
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
  state.onConfirm = null;
  if (state.opener?.isConnected) state.opener.focus();
  state.opener = null;
}

// ---------- Exportar e importar ----------

function localDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function exportToFile() {
  const blob = new Blob([exportBoard(state.board)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `kanban-estudos-${localDate()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  // Dá tempo do navegador iniciar o download antes de liberar a memória.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  const n = state.board.cards.length;
  announce(`Quadro exportado com ${n} ${n === 1 ? 'card' : 'cards'}.`);
}

function showImportError(error) {
  const details = error instanceof ImportError ? error.details : [];
  const many = details.length > 1;
  openMessage(
    {
      title: 'Não foi possível importar',
      text: `${many ? `O arquivo tem ${details.length} problemas.` : error.message} Nada foi alterado no seu quadro.`,
      details: many ? details : [],
    },
    els.importButton,
  );
}

async function importFromFile(file) {
  if (!file) return;

  // Checa o tamanho antes de ler, para não carregar um arquivo enorme.
  if (file.size > LIMITS.importBytes) {
    showImportError(new ImportError('O arquivo é grande demais para ser um backup deste quadro (máximo de 1 MB).'));
    return;
  }

  let imported;
  try {
    imported = importBoard(await file.text());
  } catch (error) {
    if (error instanceof ImportError) showImportError(error);
    else showImportError(new ImportError('Não foi possível ler o arquivo.'));
    return;
  }

  const current = state.board.cards.length;
  const next = imported.cards.length;
  openConfirm(
    {
      title: 'Substituir o quadro?',
      text:
        `Os ${current} ${current === 1 ? 'card atual' : 'cards atuais'} serão trocados pelos ` +
        `${next} ${next === 1 ? 'card' : 'cards'} de "${file.name}". ` +
        'Se quiser guardar o quadro atual, exporte antes.',
      confirmLabel: 'Substituir',
      onConfirm: () => {
        closeDialog(els.confirmDialog);
        commit(imported, { message: `Quadro importado com ${next} ${next === 1 ? 'card' : 'cards'}.` });
      },
    },
    els.importButton,
  );
}

function setFilter(tagId) {
  state.tag = tagId;
  render();
  const n = state.tag ? state.board.cards.filter((c) => c.tag === state.tag).length : state.board.cards.length;
  const label = state.tag ? findTag(state.tag).label : null;
  announce(label ? `Mostrando ${n} ${n === 1 ? 'card' : 'cards'} de ${label}.` : `Mostrando todos os ${n} cards.`);
}

// ---------- Arrastar e soltar ----------
//
// Dois caminhos levam ao mesmo resultado:
//   - mouse: drag and drop nativo do HTML5 (o card inteiro é draggable);
//   - toque/caneta: pointer events na alça do card, com um "fantasma" que
//     segue o dedo e rolagem automática perto das bordas da tela.
// Os dois calculam o destino com updateDropTarget e terminam em finishDrop.

const DRAG_TYPE = 'application/x-kanban-card';
const DRAG_THRESHOLD = 6; // px antes de considerar que o toque virou arrasto
const SCROLL_EDGE = 72; // px da borda da tela que disparam a rolagem automática

const drag = {
  id: null,
  mode: null, // 'native' | 'pointer'
  target: null, // { column, beforeId }
  pointer: null, // { id, startX, startY, article, handle }
  ghost: null,
  offsetX: 0,
  offsetY: 0,
  lastX: 0,
  lastY: 0,
  raf: 0,
};

const indicator = document.createElement('div');
indicator.className = 'drop-indicator';
indicator.setAttribute('aria-hidden', 'true');

function articleOf(id) {
  return els.board.querySelector(`[data-card-id="${CSS.escape(id)}"]`);
}

function beginDrag(id, mode) {
  drag.id = id;
  drag.mode = mode;
  document.body.classList.add('is-dragging');
  // No drag nativo, o navegador tira a "foto" do card logo depois do
  // dragstart; esperar um tique evita que a foto saia transparente.
  setTimeout(() => articleOf(id)?.classList.add('dragging'), 0);
}

// Descobre a coluna e o card antes do qual o card arrastado vai cair,
// comparando a posição vertical do ponteiro com o meio de cada card.
function updateDropTarget(section, clientY) {
  if (!section) {
    clearDropTarget();
    return;
  }
  const columnId = section.dataset.column;
  const col = columnEls[columnId];
  const items = [...col.list.children].filter((li) => li.querySelector('.card')?.dataset.cardId !== drag.id);

  let before = null;
  for (const li of items) {
    const rect = li.getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) {
      before = li;
      break;
    }
  }
  const beforeId = before ? before.querySelector('.card').dataset.cardId : null;

  drag.target = { column: columnId, beforeId };
  for (const c of Object.values(columnEls)) c.section.classList.toggle('drop-target', c === col);

  // O indicador é posicionado por cima do layout (absolute), para não
  // empurrar os cards e fazer o alvo "tremer" enquanto o ponteiro anda.
  const sectionTop = section.getBoundingClientRect().top;
  let y;
  if (before) y = before.getBoundingClientRect().top - 8;
  else if (items.length > 0) y = items[items.length - 1].getBoundingClientRect().bottom + 4;
  else y = col.empty.getBoundingClientRect().top - 2;
  indicator.style.top = `${Math.round(y - sectionTop)}px`;
  if (indicator.parentElement !== section) section.append(indicator);
}

function clearDropTarget() {
  drag.target = null;
  indicator.remove();
  for (const c of Object.values(columnEls)) c.section.classList.remove('drop-target');
}

function cleanupDrag() {
  clearDropTarget();
  cancelAnimationFrame(drag.raf);
  drag.ghost?.remove();
  if (drag.id) articleOf(drag.id)?.classList.remove('dragging');
  document.body.classList.remove('is-dragging');
  Object.assign(drag, { id: null, mode: null, target: null, pointer: null, ghost: null, raf: 0 });
}

function finishDrop() {
  const { id, target } = drag;
  cleanupDrag();
  if (!id || !target) return;

  const before = getCard(state.board, id);
  const next = moveCardBefore(state.board, id, target.column, target.beforeId);
  if (next === state.board) return;

  const columnTitle = findColumn(target.column).title;
  commit(next, {
    message:
      before.column === target.column
        ? `"${before.title}" reposicionado em ${columnTitle}.`
        : `"${before.title}" movido para ${columnTitle}.`,
  });
}

// --- Mouse: drag and drop nativo ---

function onDragStart(event) {
  // No Android, segurar a alça também pode disparar o drag nativo; quem
  // manda nesse caso é o arrasto por toque que já começou.
  if (drag.pointer) {
    event.preventDefault();
    return;
  }
  const article = event.target.closest?.('.card');
  if (!article) return;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(DRAG_TYPE, article.dataset.cardId);
  beginDrag(article.dataset.cardId, 'native');
}

function onDragOver(event) {
  // Ignora o que não é card deste quadro (arquivos, textos arrastados).
  if (drag.mode !== 'native') return;
  const section = event.target.closest('.column');
  if (!section) {
    clearDropTarget();
    return;
  }
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  updateDropTarget(section, event.clientY);
}

function onDragLeave(event) {
  if (drag.mode === 'native' && !els.board.contains(event.relatedTarget)) clearDropTarget();
}

function onDrop(event) {
  if (drag.mode !== 'native') return;
  event.preventDefault();
  finishDrop();
}

function onDragEnd() {
  // Solto fora de uma coluna, ou cancelado com Esc.
  if (drag.mode === 'native') cleanupDrag();
}

// --- Toque e caneta: pointer events ---

function onPointerDown(event) {
  if (event.pointerType === 'mouse' || !event.isPrimary || drag.mode) return;
  const handle = event.target.closest('.drag-handle');
  if (!handle) return;
  event.preventDefault();
  const article = handle.closest('.card');
  drag.pointer = { id: event.pointerId, startX: event.clientX, startY: event.clientY, article, handle };
  try {
    handle.setPointerCapture(event.pointerId);
  } catch {
    // Sem captura o arrasto ainda funciona enquanto o dedo estiver na tela.
  }
}

function onPointerMove(event) {
  const p = drag.pointer;
  if (!p || event.pointerId !== p.id) return;
  drag.lastX = event.clientX;
  drag.lastY = event.clientY;

  if (!drag.mode) {
    if (Math.hypot(event.clientX - p.startX, event.clientY - p.startY) < DRAG_THRESHOLD) return;
    beginDrag(p.article.dataset.cardId, 'pointer');
    createGhost(p.article, p.startX, p.startY);
    drag.raf = requestAnimationFrame(autoScroll);
  }
  event.preventDefault();
  moveGhost(event.clientX, event.clientY);
  hitTest(event.clientX, event.clientY);
}

function onPointerUp(event) {
  if (!drag.pointer || event.pointerId !== drag.pointer.id) return;
  if (drag.mode === 'pointer') finishDrop();
  else cleanupDrag();
}

function onPointerCancel(event) {
  if (drag.pointer && event.pointerId === drag.pointer.id) cleanupDrag();
}

function createGhost(article, startX, startY) {
  const rect = article.getBoundingClientRect();
  const ghost = article.cloneNode(true);
  ghost.classList.add('drag-ghost');
  ghost.removeAttribute('data-card-id');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.width = `${rect.width}px`;
  drag.offsetX = startX - rect.left;
  drag.offsetY = startY - rect.top;
  document.body.append(ghost);
  drag.ghost = ghost;
}

function moveGhost(x, y) {
  drag.ghost.style.transform = `translate(${x - drag.offsetX}px, ${y - drag.offsetY}px) rotate(2deg)`;
}

function hitTest(x, y) {
  const element = document.elementFromPoint(x, y);
  updateDropTarget(element?.closest('.column') ?? null, y);
}

// No celular as colunas ficam empilhadas: segurar o card perto da borda de
// baixo (ou de cima) rola a página para alcançar as outras colunas.
function autoScroll() {
  if (drag.mode !== 'pointer') return;
  let dy = 0;
  if (drag.lastY < SCROLL_EDGE) dy = -Math.ceil((SCROLL_EDGE - drag.lastY) / 4);
  else if (drag.lastY > window.innerHeight - SCROLL_EDGE) dy = Math.ceil((drag.lastY - (window.innerHeight - SCROLL_EDGE)) / 4);
  if (dy !== 0) {
    window.scrollBy(0, dy);
    hitTest(drag.lastX, drag.lastY);
  }
  drag.raf = requestAnimationFrame(autoScroll);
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

  els.board.addEventListener('dragstart', onDragStart);
  els.board.addEventListener('dragover', onDragOver);
  els.board.addEventListener('dragleave', onDragLeave);
  els.board.addEventListener('drop', onDrop);
  els.board.addEventListener('dragend', onDragEnd);

  els.board.addEventListener('pointerdown', onPointerDown);
  els.board.addEventListener('pointermove', onPointerMove);
  els.board.addEventListener('pointerup', onPointerUp);
  els.board.addEventListener('pointercancel', onPointerCancel);
  // Segurar a alça no Android abriria o menu de contexto.
  els.board.addEventListener('contextmenu', (event) => {
    if (event.target.closest('.drag-handle')) event.preventDefault();
  });

  els.filters.addEventListener('click', (event) => {
    const button = event.target.closest('.filter-btn');
    if (!button) return;
    setFilter(button.dataset.tag || null);
  });

  els.cardForm.addEventListener('submit', submitCardForm);
  els.confirmOk.addEventListener('click', () => state.onConfirm?.());

  els.exportButton.addEventListener('click', exportToFile);
  els.importButton.addEventListener('click', () => els.importFile.click());
  els.importFile.addEventListener('change', () => {
    const [file] = els.importFile.files;
    // Limpar o valor permite escolher o mesmo arquivo de novo depois.
    els.importFile.value = '';
    importFromFile(file);
  });

  for (const dialog of [els.cardDialog, els.confirmDialog, els.messageDialog]) {
    dialog.addEventListener('close', onDialogClose);
    for (const button of dialog.querySelectorAll('[data-close]')) {
      button.addEventListener('click', () => closeDialog(dialog));
    }
  }

  els.noticeClose.addEventListener('click', () => {
    els.notice.hidden = true;
  });
}
