// Integração com o Google Agenda direto do navegador (Google Identity Services).
// O token de acesso fica só na memória da página e nunca é gravado.
const GIS_URL = 'https://accounts.google.com/gsi/client';
const API = 'https://www.googleapis.com/calendar/v3';
const SCOPE = 'https://www.googleapis.com/auth/calendar.events';

let token = null;
let expiresAt = 0;
let gisPromise = null;

export const isConnected = () => Boolean(token) && Date.now() < expiresAt;

export function loadGis() {
  gisPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_URL;
    script.onload = resolve;
    script.onerror = () => {
      gisPromise = null;
      reject(new Error('Não foi possível carregar o login do Google.'));
    };
    document.head.append(script);
  });
  return gisPromise;
}

export async function connect(clientId) {
  if (!clientId) throw new Error('Informe o Client ID do Google em Configurações.');
  await loadGis();
  return new Promise((resolve, reject) => {
    google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (response) => {
        if (response.error) {
          reject(new Error(response.error_description || response.error));
          return;
        }
        token = response.access_token;
        expiresAt = Date.now() + (Number(response.expires_in) - 60) * 1000;
        resolve();
      },
      error_callback: () => reject(new Error('O login do Google foi cancelado.')),
    }).requestAccessToken();
  });
}

export function disconnect() {
  if (token) google.accounts.oauth2.revoke(token);
  token = null;
  expiresAt = 0;
}

async function request(path, { method = 'GET', body } = {}) {
  if (!isConnected()) throw new Error('Conecte o Google Agenda para sincronizar.');
  const response = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  if (response.status === 401) token = null;
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    const error = new Error(detail?.error?.message || `Erro ${response.status} no Google Agenda.`);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

const eventsPath = (calendarId) => `/calendars/${encodeURIComponent(calendarId)}/events`;

function toEvent(lesson, student) {
  const start = new Date(lesson.start);
  const end = new Date(start.getTime() + lesson.minutes * 60000);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    summary: `Aula: ${student.name}`,
    description: lesson.topic || '',
    location: lesson.location || '',
    start: { dateTime: start.toISOString(), timeZone },
    end: { dateTime: end.toISOString(), timeZone },
    extendedProperties: { private: { app: 'miss-sena', lessonId: lesson.id } },
  };
}

/** Cria ou atualiza o evento da aula e devolve o id do evento. */
export async function pushLesson(calendarId, lesson, student) {
  const base = eventsPath(calendarId);
  const body = toEvent(lesson, student);
  if (lesson.googleEventId) {
    try {
      const path = `${base}/${encodeURIComponent(lesson.googleEventId)}`;
      return (await request(path, { method: 'PATCH', body })).id;
    } catch (error) {
      // Evento apagado no Google: cria outro abaixo.
      if (error.status !== 404 && error.status !== 410) throw error;
    }
  }
  return (await request(base, { method: 'POST', body })).id;
}

export async function deleteLesson(calendarId, eventId) {
  try {
    await request(`${eventsPath(calendarId)}/${encodeURIComponent(eventId)}`, { method: 'DELETE' });
  } catch (error) {
    if (error.status !== 404 && error.status !== 410) throw error;
  }
}

/** Busca os eventos criados por este sistema, inclusive os cancelados. */
export async function pullLessons(calendarId, from, to) {
  const events = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({
      privateExtendedProperty: 'app=miss-sena',
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      singleEvents: 'true',
      showDeleted: 'true',
      maxResults: '250',
      ...(pageToken && { pageToken }),
    });
    const page = await request(`${eventsPath(calendarId)}?${query}`);
    events.push(...(page.items || []));
    pageToken = page.nextPageToken || '';
  } while (pageToken);

  return events.map(fromEvent);
}

/** Busca um evento pelo id; devolve cancelado se ele não existe mais. */
export async function getLesson(calendarId, eventId) {
  try {
    return fromEvent(await request(`${eventsPath(calendarId)}/${encodeURIComponent(eventId)}`));
  } catch (error) {
    if (error.status === 404 || error.status === 410) return { googleEventId: eventId, cancelled: true };
    throw error;
  }
}

function fromEvent(event) {
  return {
    lessonId: event.extendedProperties?.private?.lessonId,
    googleEventId: event.id,
    cancelled: event.status === 'cancelled',
    start: event.start?.dateTime,
    minutes: event.start?.dateTime && event.end?.dateTime
      ? Math.round((new Date(event.end.dateTime) - new Date(event.start.dateTime)) / 60000)
      : undefined,
  };
}
