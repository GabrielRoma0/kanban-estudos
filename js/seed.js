// Dados iniciais: carregados só no primeiro acesso (ver loadInitialBoard em
// storage.js). Ids fixos para que o seed seja previsível nos testes.

import { createBoard, createCard } from './board.js';

export const SEED_CARDS = Object.freeze([
  { id: 'seed-cs50-python', title: 'CS50 Python', tag: 'python', url: 'https://cs50.harvard.edu/python/' },
  { id: 'seed-cs50-ai', title: 'CS50 AI with Python', tag: 'ia', url: 'https://cs50.harvard.edu/ai/' },
  { id: 'seed-kaggle-sql', title: 'Kaggle Intro e Advanced SQL', tag: 'sql', url: 'https://www.kaggle.com/learn' },
  {
    id: 'seed-fcc-apis',
    title: 'freeCodeCamp Back End Development and APIs',
    tag: 'apis',
    url: 'https://www.freecodecamp.org/learn',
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
]);

export function createSeedBoard({ now = new Date().toISOString() } = {}) {
  const cards = SEED_CARDS.map(({ id, ...input }) => createCard(input, { id, column: 'quero', now }));
  return createBoard(cards);
}
