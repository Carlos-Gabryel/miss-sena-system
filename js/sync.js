// Sincronização de mão dupla entre as aulas e o Google Agenda.
import * as store from './store.js';
import * as google from './google-calendar.js';
import { localStamp, addDays } from './logic.js';

let running = false;
let again = false;

export async function syncAll() {
  if (running) { again = true; return; }
  running = true;
  try {
    do { again = false; await runOnce(); } while (again && google.isConnected());
  } finally {
    running = false;
  }
}

async function runOnce() {
  const { calendarId } = store.getState().settings;
  const now = new Date();
  const from = addDays(now, -30);
  const to = addDays(now, 365);

  // 1. Aulas apagadas aqui saem da agenda.
  for (const item of [...store.getState().pendingDeletes]) {
    await google.deleteLesson(calendarId, item.eventId);
    store.remove('pendingDeletes', item.id);
  }

  // 2. Mudanças feitas no Google chegam aqui.
  const remote = new Map((await google.pullLessons(calendarId, from, to)).map((e) => [e.googleEventId, e]));
  const inRange = (l) => new Date(l.start) >= from && new Date(l.start) <= to;
  for (const { id } of [...store.getState().lessons]) {
    let lesson = find(id);
    if (!lesson?.googleEventId || lesson.dirty || !inRange(lesson)) continue;
    const event = remote.get(lesson.googleEventId) || await google.getLesson(calendarId, lesson.googleEventId);
    lesson = find(id);
    if (!lesson || lesson.dirty) continue;
    if (event.cancelled) {
      const status = lesson.status === 'agendada' ? 'cancelada' : lesson.status;
      store.save('lessons', { id, googleEventId: '', status, detached: true });
    } else if (event.start) {
      const start = localStamp(new Date(event.start));
      if (start !== lesson.start || event.minutes !== lesson.minutes) {
        store.save('lessons', { id, start, minutes: event.minutes });
      }
    }
  }

  // 3. Aulas novas ou alteradas aqui vão para o Google.
  for (const { id } of [...store.getState().lessons]) {
    const lesson = find(id);
    if (!lesson || lesson.status === 'cancelada' || lesson.detached) continue;
    const isNew = !lesson.googleEventId && new Date(lesson.start) >= addDays(now, -1);
    if (!isNew && !(lesson.googleEventId && lesson.dirty)) continue;
    const student = store.getState().students.find((s) => s.id === lesson.studentId);
    if (!student) continue;
    const eventId = await google.pushLesson(calendarId, lesson, student);
    const current = find(id);
    if (!current || current.status === 'cancelada') {
      // Apagada ou cancelada enquanto era enviada.
      store.save('pendingDeletes', { eventId });
      again = true;
    } else {
      // Se mudou durante o envio, continua marcada para enviar de novo.
      const changed = ['start', 'minutes', 'topic', 'location', 'studentId'].some((k) => current[k] !== lesson[k]);
      store.save('lessons', { id, googleEventId: eventId, dirty: changed });
      if (changed) again = true;
    }
  }
}

const find = (id) => store.getState().lessons.find((l) => l.id === id);
