// Regras do sistema, sem nada de tela.
const pad = (n) => String(n).padStart(2, '0');

export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const localStamp = (d) => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const startOfWeek = (d) => { const x = addDays(d, -((d.getDay() + 6) % 7)); x.setHours(0, 0, 0, 0); return x; };
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); return ymd(new Date(y, m - 1 + n, 1)).slice(0, 7); };
export const dayBetween = (a, b) => Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 864e5);
export const endTime = (l) => localStamp(new Date(new Date(l.start).getTime() + l.minutes * 60000)).slice(11);
export const money = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const monthName = (ym) => new Date(`${ym}-01T12:00`).toLocaleDateString('pt-BR', { month: 'long' });
export const firstName = (name) => name.trim().split(/\s+/)[0];
export const initials = (name) => {
  const parts = name.trim().split(/\s+/);
  return (parts[0][0] + (parts.length > 1 ? parts.at(-1)[0] : '')).toUpperCase();
};

export const byStart = (a, b) => a.start.localeCompare(b.start);
export const isBillable = (lesson, student) =>
  lesson.status === 'dada' || (lesson.status === 'faltou' && Boolean(student.chargeAbsence));

/** Fechamento do mês, aluno por aluno, a partir das aulas que aconteceram. */
export function monthBill(state, ym, today = ymd(new Date())) {
  return state.students.map((student) => {
    const lessons = state.lessons
      .filter((l) => l.studentId === student.id && l.start.startsWith(ym) && isBillable(l, student))
      .sort(byStart);
    const total = lessons.reduce((sum, l) => sum + (Number(l.price) || 0), 0);
    const paid = state.payments
      .filter((p) => p.studentId === student.id && p.month === ym)
      .reduce((sum, p) => sum + p.amount, 0);
    const balance = Math.max(0, Math.round((total - paid) * 100) / 100);
    const dueDate = `${shiftMonth(ym, 1)}-${pad(student.dueDay || 5)}`;
    const lateDays = balance > 0 ? Math.max(0, dayBetween(dueDate, today)) : 0;
    return { student, lessons, total, paid, balance, dueDate, lateDays };
  }).filter((row) => row.total > 0 || row.paid > 0)
    .sort((a, b) => a.student.name.localeCompare(b.student.name, 'pt-BR'));
}

/** Tudo que está em atraso, em qualquer mês. */
export function overdue(state) {
  const months = [...new Set(state.lessons.map((l) => l.start.slice(0, 7)))].sort();
  return months.flatMap((ym) => monthBill(state, ym).filter((r) => r.lateDays > 0).map((r) => ({ ...r, month: ym })));
}

export function chargeMessage(row, ym, settings) {
  const n = row.lessons.length;
  const days = row.lessons.map((l) => Number(l.start.slice(8, 10)));
  const list = days.length > 1 ? `${days.slice(0, -1).join(', ')} e ${days.at(-1)}` : `${days[0] ?? ''}`;
  const who = firstName(row.student.guardian || row.student.name);
  const of = row.student.guardian ? ` das aulas de ${firstName(row.student.name)}` : ' das aulas';
  const partial = row.paid > 0 ? ` Já recebi ${money(row.paid)}, faltam ${money(row.balance)}.` : '';
  const pix = settings.pixKey ? ` A chave Pix é ${settings.pixKey}.` : '';
  return `Oi, ${who}! Tudo bem? Segue o fechamento de ${monthName(ym)}${of}: ${n} ${n === 1 ? 'aula (dia' : 'aulas (dias'} ${list}), total de ${money(row.total)}.${partial}${pix} Qualquer dúvida, é só me chamar.`;
}

export function whatsappLink(phone, text) {
  let digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function calendarLink(lesson, student) {
  const stamp = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const start = new Date(lesson.start);
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Aula: ${student.name}`,
    dates: `${stamp(start)}/${stamp(new Date(start.getTime() + lesson.minutes * 60000))}`,
    details: lesson.topic || '',
    location: lesson.location || '',
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}

/** Resumo do período para o relatório do aluno. */
export function periodSummary(state, studentId, from, to) {
  const lessons = state.lessons.filter((l) => l.studentId === studentId && l.start.slice(0, 10) >= from && l.start.slice(0, 10) <= to).sort(byStart);
  const notes = state.notes.filter((n) => n.studentId === studentId && n.date >= from && n.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const grades = notes.filter((n) => Number.isFinite(n.grade));
  return {
    given: lessons.filter((l) => l.status === 'dada'),
    absences: lessons.filter((l) => l.status === 'faltou').length,
    notes,
    average: grades.length ? grades.reduce((s, n) => s + n.grade, 0) / grades.length : null,
  };
}

// --- Privacidade: nomes viram código antes de ir para o Claude ---
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function nameCoder(students) {
  const pairs = [];
  students.forEach((s, i) => {
    for (const [name, code] of [[s.name, `A-${i + 1}`], [s.guardian, `R-${i + 1}`]]) {
      if (!name?.trim()) continue;
      const first = firstName(name);
      const variants = [...new Set([name.trim(), first])];
      variants.forEach((v) => pairs.push({ text: v, code, first }));
    }
  });
  pairs.sort((a, b) => b.text.length - a.text.length);
  return {
    encode: (text) => pairs.reduce((t, p) => t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(p.text)}(?![\\p{L}\\p{N}])`, 'giu'), () => p.code), text),
    decode: (text) => text.replace(/(?<![\p{L}\p{N}])([AR]-\d+)(?!\d)/gu, (code) => pairs.find((p) => p.code === code)?.first ?? code),
  };
}
