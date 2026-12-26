// Dados do sistema. Com login, ficam na conta (Firestore); sem login, no navegador.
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
  settings: { teacher: '', pixKey: '', calendarId: 'primary' },
};
export const COLLECTIONS = Object.keys(EMPTY).filter((key) => Array.isArray(EMPTY[key]));

const complete = (data) => ({ ...structuredClone(EMPTY), ...data, settings: { ...EMPTY.settings, ...data?.settings } });
const listeners = new Set();
let real = complete(readLocal());
let demo = null; // dados de exemplo: só na memória, nunca são salvos
let remote = null;

/** Dados guardados neste navegador, ou null se não houver nada de verdade. */
export function readLocal() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved?.settings?.sample || !saved ? null : saved;
  } catch {
    return null;
  }
}
export const clearLocal = () => localStorage.removeItem(KEY);

export const getState = () => demo ?? real;
export const isDemo = () => Boolean(demo);

let queued = false;
function notify() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => { queued = false; listeners.forEach((fn) => fn(getState())); });
}

function commit(sendToAccount) {
  if (!demo) {
    if (remote) sendToAccount(remote);
    else localStorage.setItem(KEY, JSON.stringify(real));
  }
  notify();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Cria (sem id) ou atualiza (com id) um item de uma coleção. */
export function save(collection, item) {
  const list = getState()[collection];
  const patch = { ...item, id: item.id || crypto.randomUUID() };
  const index = list.findIndex((x) => x.id === patch.id);
  const saved = { ...list[index], ...patch };
  if (index >= 0) list[index] = saved;
  else list.push(saved);
  commit((r) => r.save(collection, patch));
  return saved;
}

export function remove(collection, id) {
  const state = getState();
  state[collection] = state[collection].filter((x) => x.id !== id);
  commit((r) => r.remove(collection, id));
}

export function saveSettings(patch) {
  const state = getState();
  state.settings = { ...state.settings, ...patch };
  commit((r) => r.saveSettings(patch));
}

/** Troca tudo de uma vez (restaurar cópia ou recomeçar do zero). */
export function replaceAll(data) {
  const before = real;
  demo = null;
  real = complete(data);
  commit((r) => r.replaceAll(before, real));
}

export function startDemo(data) { demo = complete(data); notify(); }
export function stopDemo() { demo = null; notify(); }

/* ---------- Ligação com a conta ---------- */
export function attachRemote(adapter) {
  remote = adapter;
  real = complete();
  notify();
}

/** Aplica o que chegou da conta (deste ou de outro aparelho). */
export function applyRemote(collection, changes) {
  for (const { removed, id, data, pending } of changes) {
    const index = real[collection].findIndex((x) => x.id === id);
    if (removed) real[collection] = real[collection].filter((x) => x.id !== id);
    else if (index < 0) real[collection].push({ ...data, id });
    // Mudança feita aqui e ainda a caminho: a versão da tela já é a mais nova.
    else if (!pending) real[collection][index] = { ...data, id };
  }
  if (changes.length) notify();
}

export function applyRemoteSettings(data) {
  real.settings = { ...EMPTY.settings, ...data };
  notify();
}

/** Junta dados deste navegador à conta, sem tocar no que já está nela. */
export function mergeIntoAccount(local) {
  for (const collection of COLLECTIONS) {
    const known = new Set(real[collection].map((x) => x.id));
    for (const item of local[collection] || []) if (!known.has(item.id)) save(collection, item);
  }
  const missing = Object.entries(local.settings || {}).filter(([key, value]) => value && !real.settings[key] && key !== 'googleClientId');
  if (missing.length) saveSettings(Object.fromEntries(missing));
}

/* ---------- Cópia de segurança ---------- */
export const exportBackup = () => JSON.stringify(getState(), null, 2);

export function importBackup(text) {
  const data = JSON.parse(text);
  for (const key of COLLECTIONS) {
    const required = ['students', 'lessons', 'payments'].includes(key);
    if (data[key] === undefined && !required) continue;
    if (!Array.isArray(data[key]) || data[key].some((x) => !/^[\w-]{1,100}$/.test(x?.id))) throw new Error('Arquivo de backup inválido.');
  }
  replaceAll(data);
}
