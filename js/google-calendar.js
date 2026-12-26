// Conversa com o Google Agenda direto do navegador.
// O token de acesso fica só na memória da página e nunca é gravado.
const API = 'https://www.googleapis.com/calendar/v3';
const TOKEN_LIFE = 55 * 60 * 1000; // o Google libera por 1 hora

let token = null;
let expiresAt = 0;

export const isConnected = () => Boolean(token) && Date.now() < expiresAt;

export function connect(accessToken) {
  token = accessToken;
  expiresAt = Date.now() + TOKEN_LIFE;
}

export function disconnect() {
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

/**
 * Cria ou atualiza o evento da aula e devolve o id do evento.
 * O id vem da própria aula: dois aparelhos sincronizando juntos não duplicam.
 */
export async function pushLesson(calendarId, lesson, student) {
  const base = eventsPath(calendarId);
  const body = { ...toEvent(lesson, student), status: 'confirmed' };
  const update = (id) => request(`${base}/${encodeURIComponent(id)}`, { method: 'PATCH', body });
  if (lesson.googleEventId) {
    try {
      return (await update(lesson.googleEventId)).id;
    } catch (error) {
      // Evento não existe mais no Google: cria outro abaixo.
      if (error.status !== 404 && error.status !== 410) throw error;
    }
  }
  const id = lesson.id.replace(/-/g, '').toLowerCase();
  try {
    return (await request(base, { method: 'POST', body: { ...body, id } })).id;
  } catch (error) {
    if (error.status !== 409) throw error;
    return (await update(id)).id;
  }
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
