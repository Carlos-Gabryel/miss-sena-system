// Login com o Google e dados na conta (Firebase).
import config from './firebase-config.js';
import * as store from './store.js';

export const enabled = Boolean(config?.apiKey);
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const BATCH = 400;

let fb, auth, db;
let onError = () => {};

const MESSAGES = {
  'auth/popup-closed-by-user': 'A janela do Google foi fechada antes de terminar.',
  'auth/cancelled-popup-request': 'A janela do Google foi fechada antes de terminar.',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups para este site.',
  'auth/unauthorized-domain': 'Este endereço ainda não foi autorizado no Firebase.',
  'auth/user-mismatch': 'Escolha a mesma conta Google que você usou para entrar.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'permission-denied': 'Sua conta não tem permissão. Confira as regras do Firestore.',
  'resource-exhausted': 'O limite gratuito de hoje acabou. As mudanças serão enviadas depois.',
};
const friendly = (error) => new Error(MESSAGES[error.code] || error.message);

/** Carrega o Firebase e avisa quando alguém entra (user) ou não há login (null). */
export async function start({ onUser, onFail }) {
  onError = (error) => onFail(friendly(error));
  fb = await import('../vendor/firebase.js');
  const app = fb.initializeApp(config);
  auth = fb.getAuth(app);
  auth.languageCode = 'pt-BR';
  db = fb.initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
  });
  if (config.emulators) {
    fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fb.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  fb.onAuthStateChanged(auth, async (user) => {
    if (user) {
      try { await openAccount(user); } catch (error) { onError(error); return; }
    }
    onUser(user);
  });
}

const collectionRef = (name) => fb.collection(db, 'users', auth.currentUser.uid, name);
const itemRef = (name, id) => fb.doc(collectionRef(name), id);
const settingsRef = () => itemRef('app', 'settings');

function openAccount() {
  store.attachRemote({
    save: (name, patch) => fb.setDoc(itemRef(name, patch.id), clean(patch), { merge: true }).catch(onError),
    remove: (name, id) => fb.deleteDoc(itemRef(name, id)).catch(onError),
    saveSettings: (patch) => fb.setDoc(settingsRef(), patch, { merge: true }).catch(onError),
    replaceAll,
  });
  const listen = (ref, apply) => new Promise((resolve, reject) => {
    fb.onSnapshot(ref, { includeMetadataChanges: true }, (snapshot) => { apply(snapshot); resolve(); }, (error) => { onError(error); reject(error); });
  });
  return Promise.all([
    ...store.COLLECTIONS.map((name) => listen(collectionRef(name), (snapshot) => {
      store.applyRemote(name, snapshot.docChanges({ includeMetadataChanges: true }).map((change) => ({
        id: change.doc.id,
        removed: change.type === 'removed',
        data: change.doc.data(),
        pending: change.doc.metadata.hasPendingWrites,
      })));
    })),
    listen(settingsRef(), (snapshot) => {
      if (!snapshot.metadata.hasPendingWrites) store.applyRemoteSettings(snapshot.data() || {});
    }),
  ]);
}

// Campo vazio (undefined) precisa ser apagado da conta, não ignorado.
const clean = (patch) => Object.fromEntries(Object.entries(patch).map(([key, value]) => [key, value === undefined ? fb.deleteField() : value]));

function replaceAll(before, after) {
  const jobs = [(batch) => batch.set(settingsRef(), after.settings)];
  for (const name of store.COLLECTIONS) {
    const keep = new Set(after[name].map((x) => x.id));
    after[name].forEach((item) => jobs.push((batch) => batch.set(itemRef(name, item.id), item)));
    before[name].filter((x) => !keep.has(x.id)).forEach((x) => jobs.push((batch) => batch.delete(itemRef(name, x.id))));
  }
  for (let i = 0; i < jobs.length; i += BATCH) {
    const batch = fb.writeBatch(db);
    jobs.slice(i, i + BATCH).forEach((job) => job(batch));
    batch.commit().catch(onError);
  }
}

export const currentUser = () => auth?.currentUser ?? null;

export async function login() {
  const provider = new fb.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try { await fb.signInWithPopup(auth, provider); } catch (error) { throw friendly(error); }
}

/** Pede acesso ao Google Agenda com a mesma conta do login. */
export async function calendarToken() {
  const provider = new fb.GoogleAuthProvider();
  provider.addScope(CALENDAR_SCOPE);
  provider.setCustomParameters({ login_hint: auth.currentUser.email });
  try {
    const result = await fb.reauthenticateWithPopup(auth.currentUser, provider);
    return fb.GoogleAuthProvider.credentialFromResult(result).accessToken;
  } catch (error) { throw friendly(error); }
}

/** Sai e apaga os dados guardados neste aparelho. A conta continua intacta. */
export async function logout() {
  const sent = await Promise.race([fb.waitForPendingWrites(db).then(() => true), new Promise((r) => setTimeout(r, 5000))]);
  if (!sent) throw new Error('Há mudanças que ainda não foram enviadas. Conecte à internet antes de sair.');
  await fb.signOut(auth);
  await fb.terminate(db);
  await fb.clearIndexedDbPersistence(db).catch(() => {});
}
