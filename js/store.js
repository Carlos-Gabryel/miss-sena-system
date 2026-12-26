// Dados salvos no próprio navegador (localStorage).
const KEY = 'miss-sena:v1';

const EMPTY = {
  students: [],
  lessons: [],
  payments: [],
  notes: [],
  docs: [],
  reports: [],
  tabs: [],
  pendingDeletes: [],
  settings: { teacher: '', pixKey: '', googleClientId: '', calendarId: 'primary' },
};

const listeners = new Set();
let state = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    return {
      ...structuredClone(EMPTY),
      ...saved,
      settings: { ...EMPTY.settings, ...saved.settings },
    };
  } catch {
    return structuredClone(EMPTY);
  }
}

function commit() {
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((fn) => fn(state));
}

export const getState = () => state;

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Cria (sem id) ou atualiza (com id) um item de uma coleção. */
export function save(collection, item) {
  const list = state[collection];
  const index = item.id ? list.findIndex((x) => x.id === item.id) : -1;
  const saved = index >= 0
    ? { ...list[index], ...item }
    : { ...item, id: item.id || crypto.randomUUID() };
  if (index >= 0) list[index] = saved;
  else list.push(saved);
  commit();
  return saved;
}

export function remove(collection, id) {
  state[collection] = state[collection].filter((x) => x.id !== id);
  commit();
}

/** Troca tudo de uma vez (dados de exemplo ou recomeçar do zero). */
export function replaceAll(data) {
  state = { ...structuredClone(EMPTY), ...data, settings: { ...EMPTY.settings, ...data.settings } };
  commit();
}

export function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  commit();
}

export const exportBackup = () => JSON.stringify(state, null, 2);

export function importBackup(text) {
  const data = JSON.parse(text);
  for (const [key, empty] of Object.entries(EMPTY)) {
    if (!Array.isArray(empty)) continue;
    const required = ['students', 'lessons', 'payments'].includes(key);
    if (data[key] === undefined && !required) continue;
    if (!Array.isArray(data[key])) throw new Error('Arquivo de backup inválido.');
  }
  replaceAll(data);
}
