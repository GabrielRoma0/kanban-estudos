// Dados iniciais: carregados só no primeiro acesso (ver loadInitialBoard em
// storage.js). Quem já tinha um quadro recebe os cards novos por MIGRATIONS.
// Os ids são fixos: a migração usa o id para não duplicar cards.

import { LIMITS, addCard, createBoard, createCard, getCard, updateCard } from './board.js';

const FCC_ID = 'seed-fcc-apis';
const FCC_NOTE = 'Opcional: usa Node.js';

const AGENT_PATH_CARDS = Object.freeze([
  {
    id: 'seed-hf-agentic-rag',
    title: 'RAG com agentes, unidade 3',
    tag: 'ia',
    url: 'https://huggingface.co/learn/agents-course',
    notes: 'semana 6',
  },
  {
    id: 'seed-fastapi-tutorial',
    title: 'Tutorial oficial do FastAPI',
    tag: 'apis',
    url: 'https://fastapi.tiangolo.com/pt/tutorial/',
    notes: 'semana 7, só o necessário para expor o agente',
  },
  {
    id: 'seed-avaliar-agente',
    title: 'Avaliar o agente com 20 perguntas',
    tag: 'ia',
    url: 'https://huggingface.co/learn/agents-course',
    notes: 'semana 7, medir acerto, custo e erros. Ver a unidade bônus 2',
  },
  {
    id: 'seed-kaggle-intro-ml',
    title: 'Kaggle Intro to Machine Learning',
    tag: 'ia',
    url: 'https://www.kaggle.com/learn',
    notes: '16 a 28/02',
  },
  {
    id: 'seed-docker-deploy',
    title: 'Docker e deploy do agente',
    tag: 'deploy',
    url: 'https://fastapi.tiangolo.com/pt/deployment/docker/',
    notes: 'março',
  },
]);

export const SEED_CARDS = Object.freeze([
  { id: 'seed-cs50-python', title: 'CS50 Python', tag: 'python', url: 'https://cs50.harvard.edu/python/' },
  { id: 'seed-cs50-ai', title: 'CS50 AI with Python', tag: 'ia', url: 'https://cs50.harvard.edu/ai/' },
  { id: 'seed-kaggle-sql', title: 'Kaggle Intro e Advanced SQL', tag: 'sql', url: 'https://www.kaggle.com/learn' },
  {
    id: FCC_ID,
    title: 'freeCodeCamp Back End Development and APIs',
    tag: 'apis',
    url: 'https://www.freecodecamp.org/learn',
    notes: FCC_NOTE,
  },
  {
    id: 'seed-aws-cloud-practitioner',
    title: 'AWS Cloud Practitioner Essentials',
    tag: 'aws',
    url: 'https://skillbuilder.aws/',
  },
  {
    id: 'seed-aws-student-rewards',
    title: 'AWS Student Rewards, voucher da prova',
    tag: 'aws',
    url: 'https://builder.aws/student-rewards',
  },
  {
    id: 'seed-hf-agents',
    title: 'Hugging Face AI Agents Course',
    tag: 'ia',
    url: 'https://huggingface.co/learn/agents-course',
  },
  { id: 'seed-anthropic-academy', title: 'Anthropic Academy', tag: 'ia', url: 'https://anthropic.skilljar.com/' },
  { id: 'seed-ingles-entrevista', title: 'Inglês: simulação de entrevista semanal', tag: 'ingles', url: '' },
  ...AGENT_PATH_CARDS,
]);

export function createSeedBoard({ now = new Date().toISOString() } = {}) {
  const cards = SEED_CARDS.map(({ id, ...input }) => createCard(input, { id, column: 'quero', now }));
  return createBoard(cards);
}

const titleKey = (title) => title.trim().toLocaleLowerCase('pt-BR');

// Só acrescenta: não move, não apaga e não reescreve o que o usuário já tem.
// Devolve o mesmo quadro se não houver nada a fazer.
export function addAgentPath(board, { now = new Date().toISOString() } = {}) {
  let next = board;

  const titles = new Set(board.cards.map((card) => titleKey(card.title)));
  for (const { id, ...input } of AGENT_PATH_CARDS) {
    if (getCard(board, id) || titles.has(titleKey(input.title))) continue;
    next = addCard(next, createCard(input, { id, column: 'quero', now }));
  }

  const fcc = getCard(next, FCC_ID);
  if (fcc && !fcc.notes.includes(FCC_NOTE)) {
    const notes = fcc.notes ? `${fcc.notes}\n${FCC_NOTE}` : FCC_NOTE;
    // Sem espaço para a linha extra, a nota do usuário fica como está.
    if (notes.length <= LIMITS.notes) next = updateCard(next, FCC_ID, { notes }, { now });
  }

  return next;
}

// Cada migração roda uma única vez por navegador (ver runMigrations em
// storage.js). Nunca mude o id de uma migração já publicada.
export const MIGRATIONS = Object.freeze([Object.freeze({ id: 'trilha-agentes', apply: addAgentPath })]);
