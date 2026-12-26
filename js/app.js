import * as store from './store.js';
import * as google from './google-calendar.js';
import * as cloud from './cloud.js';
import { syncAll } from './sync.js';
import * as L from './logic.js';
import { icon, esc, toast, modal, confirmBox, field, area, select, check, copy, download } from './ui.js';
import { sampleData } from './sample.js';

const $ = (selector) => document.querySelector(selector);
const S = store.getState;
const today = () => L.ymd(new Date());
const student = (id) => S().students.find((s) => s.id === id);
const lesson = (id) => S().lessons.find((l) => l.id === id);
const ui = { week: L.startOfWeek(new Date()), month: today().slice(0, 7), profileTab: 'aulas', sync: '', gate: cloud.enabled ? 'loading' : '' };

const STATUS = { agendada: 'Agendada', dada: 'Aula dada', faltou: 'Faltou', cancelada: 'Cancelada' };
const PAGES = [
  ['hoje', 'Hoje', 'today'], ['semana', 'Semana', 'week'], ['alunos', 'Alunos', 'students'],
  ['atividades', 'Atividades', 'docs'], ['relatorios', 'Relatórios', 'report'], ['financeiro', 'Financeiro', 'money'],
];

const longDay = (date) => {
  const text = new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return text[0].toUpperCase() + text.slice(1);
};
const passing = () => Number(S().settings.passing) || 6;
const shortDay = (date) => new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const hour = (l) => l.start.slice(11);
const badge = (s) => `<span class="badge c${(s?.color ?? 0) % 6}" aria-hidden="true">${esc(s ? L.initials(s.name) : '?')}</span>`;
const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
const activeStudents = () => S().students.filter((s) => !s.archived).sort(byName);
const empty = (title, text, button = '') => `<div class="empty"><h3>${title}</h3><p>${text}</p>${button}</div>`;
const head = (title, sub, actions = '') => `<div class="head"><div><h1>${esc(title)}</h1><p>${sub}</p></div><div class="actions">${actions}</div></div>`;
const btn = (label, act, data = '', cls = '') => `<button class="btn ${cls}" data-act="${act}" ${data}>${label}</button>`;

/* ---------- Pendências ---------- */
function pending() {
  const now = L.localStamp(new Date());
  const items = [];
  S().lessons.filter((l) => l.status === 'agendada' && `${l.start.slice(0, 11)}${L.endTime(l)}` < now && l.start < now).sort(L.byStart).forEach((l) => {
    items.push({ badge: badge(student(l.studentId)), title: `Presença de ${esc(L.firstName(student(l.studentId)?.name || 'aluno'))}`, sub: `${shortDay(l.start.slice(0, 10))}, ${hour(l)}`, button: btn('Marcar', 'attendance', `data-id="${l.id}"`) });
  });
  const soon = L.localStamp(L.addDays(new Date(), 2));
  S().lessons.filter((l) => l.status === 'agendada' && l.start >= now && l.start < soon && !l.plan).sort(L.byStart).forEach((l) => {
    items.push({ badge: badge(student(l.studentId)), title: esc(l.topic || 'Aula sem plano'), sub: `Falta planejar, ${shortDay(l.start.slice(0, 10))} às ${hour(l)}`, button: btn('Planejar', 'plan', `data-id="${l.id}"`) });
  });
  L.overdue(S()).forEach((r) => {
    items.push({ badge: `<span class="badge coin">${icon('money')}</span>`, title: `${esc(L.firstName(r.student.name))}, ${L.money(r.balance)}`, sub: `Atrasado há ${plural(r.lateDays, 'dia', 'dias')}`, button: btn('Lembrar', 'charge', `data-id="${r.student.id}" data-month="${r.month}"`) });
  });
  return items;
}

/* ---------- Telas ---------- */
function viewHoje() {
  if (!S().students.length) {
    return head('Boas-vindas!', 'Tudo das suas aulas particulares em um só lugar.') + `<section class="hero welcome">
      <div><h2>Comece em 3 passos</h2><ol><li>Cadastre seus alunos e o valor da aula</li><li>Marque as aulas da semana</li><li>Conecte o Google Agenda no menu</li></ol></div></section>
      <div class="quick">${btn(`${icon('plus')} Cadastrar aluno`, 'student')}${btn(`${icon('today')} Ver com dados de exemplo`, 'sample')}</div>`;
  }
  const now = L.localStamp(new Date());
  const lessons = S().lessons.filter((l) => l.start.startsWith(today()) && l.status !== 'cancelada').sort(L.byStart);
  const next = S().lessons.filter((l) => l.status === 'agendada' && `${l.start.slice(0, 11)}${L.endTime(l)}` >= now).sort(L.byStart)[0];
  const late = L.overdue(S());
  const todo = pending();
  const name = S().settings.teacher;
  const h = new Date().getHours();
  const hi = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  let hero = '';
  if (next) {
    const s = student(next.studentId);
    const mins = Math.round((new Date(next.start) - new Date()) / 60000);
    const when = mins <= 0 ? 'Agora' : mins < 60 ? `Em ${plural(mins, 'minuto', 'minutos')}` : next.start.startsWith(today()) ? `Hoje, ${hour(next)}` : shortDay(next.start.slice(0, 10));
    hero = `<button class="hero" data-act="lesson" data-id="${next.id}"><span class="who"><small>${when}</small><b>${esc(L.firstName(s?.name || ''))}</b></span>
      <span class="what"><small>${hour(next)} às ${L.endTime(next)}${next.location ? `, ${esc(next.location)}` : ''}</small><strong>${esc(next.topic || 'Aula sem tema definido')}</strong><small class="clamp">${esc(next.plan || 'Toque para planejar esta aula')}</small></span></button>`;
  }
  return head(name ? `${hi}, ${name}` : `${hi}!`, `${longDay(today())}. ${lessons.length ? `${plural(lessons.length, 'aula', 'aulas')} hoje.` : 'Nenhuma aula hoje.'}`, btn(`${icon('plus')} Nova aula`, 'lesson', '', 'primary'))
    + hero
    + (late.length ? `<a class="alert" href="#financeiro"><strong>${plural(late.length, 'pagamento atrasado', 'pagamentos atrasados')}</strong><span>${late.map((r) => esc(`${L.firstName(r.student.name)} (${L.monthName(r.month)})`)).join(', ')}</span></a>` : '')
    + `<div class="quick">${btn(`${icon('plan')} Planejar uma aula`, 'plan')}${btn(`${icon('docs')} Criar uma atividade`, 'doc')}${btn(`${icon('money')} Fechar o mês`, 'go', 'data-to="financeiro"')}</div>
    <div class="cols"><section class="card"><div class="cardhead"><h2>O seu dia</h2><span>${plural(lessons.length, 'aula', 'aulas')}</span></div>
      ${lessons.map((l) => lessonRow(l, l.id === next?.id)).join('') || empty('Dia livre', 'Aproveite para planejar as próximas aulas.')}</section>
    <section class="card"><div class="cardhead"><h2>Está parado</h2><span>${todo.length}</span></div>
      ${todo.slice(0, 8).map((t) => `<div class="row">${t.badge}<div class="grow"><b>${t.title}</b><small>${t.sub}</small></div>${t.button}</div>`).join('') || empty('Tudo em dia', 'Nada esperando por você.')}
      ${todo.length > 8 ? `<p class="hint">E mais ${todo.length - 8}.</p>` : ''}</section></div>`;
}

function lessonRow(l, highlight = false, withDate = false) {
  const s = student(l.studentId);
  return `<button class="row lesson ${highlight ? 'now' : ''} ${l.status}" data-act="lesson" data-id="${l.id}">
    <time>${withDate ? `${shortDay(l.start.slice(0, 10))}<br>` : ''}${hour(l)}</time>${withDate ? '' : badge(s)}
    <span class="grow"><b>${esc(withDate ? l.topic || 'Sem tema' : s?.name)}</b><small>${esc(withDate ? l.plan || '' : l.topic || 'Sem tema definido')}</small></span>
    <span class="tag ${l.status}">${STATUS[l.status]}</span></button>`;
}

function viewSemana() {
  const days = Array.from({ length: 7 }, (_, i) => L.ymd(L.addDays(ui.week, i)));
  const range = `${days[0].slice(8)}/${days[0].slice(5, 7)} a ${days[6].slice(8)}/${days[6].slice(5, 7)}`;
  return head('Semana', range, `<button class="round" data-act="week" data-n="-7" aria-label="Semana anterior">${icon('left')}</button>${btn('Hoje', 'week', 'data-n="0"')}<button class="round" data-act="week" data-n="7" aria-label="Próxima semana">${icon('right')}</button>${btn(`${icon('plus')} Nova aula`, 'lesson', '', 'primary')}`)
    + `<div class="week">${days.map((d) => {
      const list = S().lessons.filter((l) => l.start.startsWith(d)).sort(L.byStart);
      const date = new Date(`${d}T12:00`);
      return `<section class="day ${d === today() ? 'is-today' : ''}"><header><span>${date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span><b>${date.getDate()}</b>
        <button class="round" data-act="lesson" data-day="${d}" aria-label="Marcar aula em ${longDay(d)}">${icon('plus')}</button></header>
        ${list.map((l) => `<button class="slot c${(student(l.studentId)?.color ?? 0) % 6} ${l.status} ${l.status === 'agendada' && !l.plan ? 'noplan' : ''}" data-act="lesson" data-id="${l.id}"><small>${hour(l)}</small><b>${esc(L.firstName(student(l.studentId)?.name || '?'))}</b><span>${esc(l.topic || (l.plan ? '' : 'Sem plano'))}</span></button>`).join('')}</section>`;
    }).join('')}</div><p class="hint">Cada aluno tem uma cor. Pontilhado é aula que ainda está sem plano.</p>`;
}

function viewAlunos() {
  const active = activeStudents();
  const old = S().students.filter((s) => s.archived).sort(byName);
  const card = (s) => {
    const next = S().lessons.filter((l) => l.studentId === s.id && l.status === 'agendada' && l.start >= L.localStamp(new Date())).sort(L.byStart)[0];
    return `<a class="card student" href="#aluno/${s.id}">${badge(s)}<div class="grow"><b>${esc(s.name)}</b><small>${esc(s.subject || 'Sem matéria')}</small><small>${next ? `Próxima: ${shortDay(next.start.slice(0, 10))}, ${hour(next)}` : 'Sem aula marcada'}</small></div></a>`;
  };
  return head('Alunos', plural(active.length, 'aluno ativo', 'alunos ativos'), btn(`${icon('plus')} Novo aluno`, 'student', '', 'primary'))
    + (active.length ? `<div class="grid">${active.map(card).join('')}</div>` : empty('Nenhum aluno ainda', 'Cadastre o primeiro para começar a marcar aulas.'))
    + (old.length ? `<h2 class="sub">Arquivados</h2><div class="grid faded">${old.map(card).join('')}</div>` : '');
}

function viewAluno(id) {
  const s = student(id);
  if (!s) return empty('Aluno não encontrado', '', '<a class="btn" href="#alunos">Ver alunos</a>');
  const lessons = S().lessons.filter((l) => l.studentId === id).sort((a, b) => b.start.localeCompare(a.start));
  const notes = S().notes.filter((n) => n.studentId === id).sort((a, b) => b.date.localeCompare(a.date));
  const grades = notes.filter((n) => Number.isFinite(n.grade));
  const avg = grades.length ? (grades.reduce((t, n) => t + n.grade, 0) / grades.length).toFixed(1).replace('.', ',') : '–';
  const mean = grades.length ? grades.reduce((t, n) => t + n.grade, 0) / grades.length : null;
  const count = (status) => lessons.filter((l) => l.status === status).length;
  const tabs = { aulas: 'Aulas', notas: 'Notas e observações', dados: 'Dados' };
  const body = {
    aulas: () => `<div class="bar">${btn(`${icon('plus')} Marcar aula`, 'lesson', `data-student="${id}"`)}</div>${lessons.map((l) => lessonRow(l, false, true)).join('') || empty('Nenhuma aula', 'Marque a primeira aula deste aluno.')}`,
    notas: () => `<div class="bar">${btn(`${icon('plus')} Observação ou nota`, 'note', `data-student="${id}"`)}</div>${notes.map((n) => `<button class="row" data-act="note" data-id="${n.id}" data-student="${id}"><time>${shortDay(n.date)}</time><span class="grow"><b>${esc(n.text)}</b></span>${Number.isFinite(n.grade) ? `<span class="grade ${n.grade < passing() ? 'low' : ''}">${String(n.grade).replace('.', ',')}</span>` : ''}</button>`).join('') || empty('Nada anotado', 'Anote como foi a aula. Isso vira o relatório depois.')}`,
    dados: () => `<dl>${[['Responsável', s.guardian], ['WhatsApp', s.phone], ['Matéria', s.subject], ['Valor da aula', L.money(Number(s.price) || 0)], ['Duração padrão', `${s.minutes || 60} min`], ['Vencimento', `Dia ${s.dueDay || 5} do mês seguinte`], ['Cobra falta', s.chargeAbsence ? 'Sim' : 'Não'], ['Observações', s.about]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v || '–')}</dd></div>`).join('')}</dl><div class="bar">${btn('Editar dados', 'student', `data-id="${id}"`)}${btn(s.archived ? 'Reativar' : 'Arquivar', 'archive', `data-id="${id}"`)}${btn('Apagar aluno', 'delStudent', `data-id="${id}"`, 'danger')}</div>`,
  };
  return `<a class="back" href="#alunos">${icon('left')} Alunos</a><section class="hero profile"><span class="who"><b>${esc(s.name)}</b><small>${esc(s.subject || '')}</small></span>
    <span class="stats"><span><b>${count('dada')}</b>aulas dadas</span><span><b>${count('faltou')}</b>faltas</span><span class="${mean !== null && mean < passing() ? 'below' : ''}"><b>${avg}</b>${mean !== null && mean < passing() ? 'abaixo da média' : 'média'}</span></span></section>
    <div class="tabs" role="tablist">${Object.entries(tabs).map(([k, t]) => `<button role="tab" aria-selected="${ui.profileTab === k}" data-act="profileTab" data-tab="${k}">${t}</button>`).join('')}</div>
    <section class="card">${body[ui.profileTab]()}</section>`;
}

function viewAtividades() {
  const docs = [...S().docs].sort((a, b) => b.date.localeCompare(a.date));
  return head('Atividades', 'Exercícios e provas prontos para imprimir ou baixar em Word.', btn(`${icon('plus')} Criar atividade`, 'doc', '', 'primary'))
    + (docs.length ? `<div class="grid">${docs.map((d) => `<article class="card doc"><b>${esc(d.title)}</b><small>${esc(student(d.studentId)?.name || 'Qualquer aluno')}, ${shortDay(d.date)}</small><p class="clamp">${esc(d.text)}</p><div class="bar">${btn('Abrir', 'docEdit', `data-id="${d.id}"`)}${btn('Imprimir', 'print', `data-id="${d.id}"`)}${btn('Word', 'word', `data-id="${d.id}"`)}</div></article>`).join('')}</div>`
      : empty('Nenhuma atividade ainda', 'Diga o assunto e o Claude escreve as questões para você conferir.', btn('Criar a primeira', 'doc', '', 'primary')));
}

function viewRelatorios() {
  const reports = [...S().reports].sort((a, b) => b.date.localeCompare(a.date));
  return head('Relatórios', 'O resumo do aluno para mandar à família.', btn(`${icon('plus')} Novo relatório`, 'report', '', 'primary'))
    + (reports.length ? `<div class="grid">${reports.map((r) => `<article class="card doc"><b>${esc(student(r.studentId)?.name || 'Aluno removido')}</b><small>${shortDay(r.from)} a ${shortDay(r.to)}</small><p class="clamp">${esc(r.text)}</p><div class="bar">${btn('Abrir', 'reportEdit', `data-id="${r.id}"`)}</div></article>`).join('')}</div>`
      : empty('Nenhum relatório ainda', 'As aulas, faltas, notas e observações já entram sozinhas.', S().students.length ? btn('Fazer o primeiro', 'report', '', 'primary') : ''));
}

function viewFinanceiro() {
  const rows = L.monthBill(S(), ui.month);
  const total = rows.reduce((t, r) => t + r.total, 0);
  const left = rows.reduce((t, r) => t + r.balance, 0);
  const name = L.monthName(ui.month);
  return head('Financeiro', 'A conta do mês sai das aulas que aconteceram.')
    + `<section class="card bill"><div class="monthnav"><button class="round" data-act="month" data-n="-1" aria-label="Mês anterior">${icon('left')}</button><h2>${name[0].toUpperCase() + name.slice(1)} ${ui.month.slice(0, 4)}</h2><button class="round" data-act="month" data-n="1" aria-label="Próximo mês">${icon('right')}</button></div>
    <p class="total"><b>${L.money(total)}</b>${left ? `, falta receber ${L.money(left)}` : total ? ', tudo recebido' : ''}</p>
    ${rows.map((r) => `<div class="row">${badge(r.student)}<div class="grow"><b>${esc(r.student.name)}, ${L.money(r.total)}</b><small>${plural(r.lessons.length, 'aula, dia', 'aulas, dias')} ${r.lessons.map((l) => Number(l.start.slice(8, 10))).join(', ')}${r.lateDays ? `. <em>Atrasado há ${plural(r.lateDays, 'dia', 'dias')}</em>` : ''}</small></div>
      ${r.balance ? `${btn('Recebi', 'paid', `data-id="${r.student.id}"`)}${btn('Cobrar', 'charge', `data-id="${r.student.id}" data-month="${ui.month}"`, 'primary')}` : `<span class="tag dada">Pago</span>${btn('Desfazer', 'unpay', `data-id="${r.student.id}"`)}`}</div>`).join('') || empty('Nada para cobrar', 'Quando você marcar uma aula como dada, ela aparece aqui.')}</section>`;
}

function viewAba(id) {
  const t = S().tabs.find((x) => x.id === id);
  if (!t) return empty('Aba não encontrada', '');
  const late = (r) => t.hasDue && !r.done && r.due && r.due < today();
  const open = t.rows.filter((r) => !r.done);
  return head(t.name, `${plural(open.length, 'item aberto', 'itens abertos')}${t.hasDue ? `, ${plural(open.filter(late).length, 'atrasado', 'atrasados')}` : ''}`, `${btn('Apagar aba', 'delTab', `data-id="${id}"`, 'danger')}${btn(`${icon('plus')} Adicionar`, 'tabRow', `data-tab="${id}"`, 'primary')}`)
    + (t.rows.length ? `<div class="grid">${[...t.rows].sort((a, b) => a.done - b.done || (a.due || '').localeCompare(b.due || '')).map((r) => `<article class="card doc ${r.done ? 'faded' : ''}"><b>${esc(r.values[0])}</b>${late(r) ? '<span class="tag faltou">Atrasado</span>' : ''}<dl>${t.columns.slice(1).map((c, i) => `<div><dt>${esc(c)}</dt><dd>${esc(r.values[i + 1] || '–')}</dd></div>`).join('')}${r.due ? `<div><dt>Prazo</dt><dd>${shortDay(r.due)}</dd></div>` : ''}</dl><div class="bar">${btn(r.done ? 'Reabrir' : 'Concluir', 'tabDone', `data-tab="${id}" data-id="${r.id}"`)}${btn('Editar', 'tabRow', `data-tab="${id}" data-id="${r.id}"`)}</div></article>`).join('')}</div>`
      : empty('Aba vazia', 'Adicione o primeiro item.'));
}

function viewConfig() {
  const c = S().settings;
  const user = cloud.currentUser();
  return head('Configurações', 'Seus dados, Google Agenda e cópia de segurança.')
    + `<div class="cols even"><section class="card"><h2>Seus dados</h2><form data-form="profile">${field('Como quer ser chamado(a)', 'teacher', c.teacher)}${field('Chave Pix (vai na mensagem de cobrança)', 'pixKey', c.pixKey)}${field('Média para passar', 'passing', c.passing || 6, 'type="number" min="0" max="10" step="0.1"')}<button class="btn primary">Salvar</button></form></section>
    <section class="card"><h2>Sua conta</h2>${user ? `<p>Você entrou como <b>${esc(user.email)}</b>. Tudo que você muda aqui aparece nos outros aparelhos com esta conta.</p><div class="bar">${btn('Sair', 'logout')}</div>` : '<p>O login ainda não foi ativado. Por enquanto os dados ficam só neste navegador.</p>'}</section>
    <section class="card"><h2>Google Agenda</h2><p>${google.isConnected() ? 'Conectado. As aulas sincronizam nos dois sentidos.' : 'As aulas marcadas aqui aparecem na sua agenda. Se você mudar o horário por lá, muda aqui também.'}</p>
      ${user ? `<div class="bar">${google.isConnected() ? btn('Sincronizar agora', 'sync') + btn('Desconectar', 'disconnect') : btn('Conectar', 'sync', '', 'primary')}</div><p class="hint">Por segurança, o Google pede para conectar de novo depois de 1 hora.</p>` : '<p class="hint">Fica disponível quando o login for ativado.</p>'}</section>
    <section class="card"><h2>Cópia de segurança</h2><p>Baixe um arquivo com tudo que você cadastrou, por garantia.</p><div class="bar">${btn('Baixar cópia', 'backup')}${btn('Restaurar cópia', 'restore')}${btn('Apagar tudo', 'wipe', '', 'danger')}</div></section></div>`;
}

/* ---------- Moldura ---------- */
function syncButton() {
  const label = ui.sync === 'busy' ? 'Sincronizando…' : ui.sync === 'error' ? 'Erro, tentar de novo' : google.isConnected() ? 'Agenda em dia' : 'Conectar agenda';
  return `<button class="sync ${google.isConnected() && ui.sync !== 'error' ? 'on' : ''}" data-act="${cloud.currentUser() ? 'sync' : 'go'}" data-to="config" ${ui.sync === 'busy' ? 'disabled' : ''}>${icon('sync')} ${label}</button>`;
}

function gate() {
  if (ui.error) {
    $('#main').innerHTML = `<section class="login" role="alert"><span class="logo">${icon('plan')}</span><h1>Não deu para abrir</h1><p>${esc(ui.error)}</p>${btn('Tentar de novo', 'reload', '', 'primary')}</section>`;
    return;
  }
  const loading = ui.gate === 'loading';
  $('#main').innerHTML = `<section class="login"><span class="logo">${icon('plan')}</span><h1>Miss Sena</h1><p>${loading ? 'Abrindo suas aulas…' : 'Suas aulas particulares organizadas, no celular e no computador.'}</p>
    ${loading ? '' : btn('<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-2.800-.4-4H24v7.5h12c-.2 2-1.5 4.900-4.5 6.900l7 5.400c4.200-3.900 6.5-9.5 6.5-15.800z"/><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.5-5.300l-7-5.400c-1.900 1.300-4.400 2.200-7.5 2.200-5.800 0-10.700-3.800-12.400-9.100l-7.200 5.6C8 41.100 15.400 46 24 46z"/><path fill="#FBBC05" d="M11.6 28.400a13.5 13.5 0 0 1 0-8.700l-7.200-5.6a22 22 0 0 0 0 19.900z"/><path fill="#EA4335" d="M24 10.5c4.100 0 6.900 1.800 8.5 3.300l6.200-6C34.900 4.200 29.900 2 24 2 15.400 2 8 6.900 4.400 14.100l7.200 5.6C13.300 14.300 18.200 10.5 24 10.5z"/></svg> Entrar com o Google', 'login', '', 'big')}</section>`;
}

function render() {
  document.body.classList.toggle('gate', Boolean(ui.gate));
  if (ui.gate) return gate();
  const [page, arg] = (location.hash.slice(1) || 'hoje').split('/');
  const views = { hoje: viewHoje, semana: viewSemana, alunos: viewAlunos, aluno: () => viewAluno(arg), atividades: viewAtividades, relatorios: viewRelatorios, financeiro: viewFinanceiro, aba: () => viewAba(arg), config: viewConfig };
  const current = page === 'aluno' ? 'alunos' : page;
  const link = ([key, label, ic]) => `<a href="#${key}" ${current === key || `${page}/${arg}` === key ? 'aria-current="page"' : ''}>${icon(ic)}<span>${esc(label)}</span></a>`;
  $('#side').innerHTML = `<div class="brand"><span class="logo">${icon('plan')}</span><div><b>Miss Sena</b><small>Aulas particulares</small></div></div>
    <nav>${PAGES.map(link).join('')}${[...S().tabs].sort(byName).map((t) => link([`aba/${t.id}`, t.name, 'tab'])).join('')}<button data-act="newTab">${icon('plus')}<span>Criar uma aba</span></button></nav>
    <div class="sidefoot">${syncButton()}${link(['config', 'Configurações', 'gear'])}</div>`;
  $('#bottom').innerHTML = `${[PAGES[0], PAGES[1], PAGES[2], PAGES[5]].map(link).join('')}<button data-act="menu">${icon('menu')}<span>Mais</span></button>`;
  $('#main').innerHTML = `${store.isDemo() ? `<div class="sample"><span>Você está vendo dados de exemplo. Eles não vão para o Google Agenda.</span>${btn('Começar com os meus', 'clearSample')}</div>` : ''}${(views[page] || viewHoje)()}`;
}

/* ---------- Aulas ---------- */
let syncTimer;
function queueSync() {
  if (!google.isConnected() || store.isDemo()) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(sync, 800);
}

async function sync() {
  if (store.isDemo()) { toast('Saia dos dados de exemplo para sincronizar.'); return; }
  ui.sync = 'busy'; render();
  try {
    if (!google.isConnected()) google.connect(await cloud.calendarToken());
    await syncAll();
    ui.sync = '';
    toast('Google Agenda sincronizado.');
  } catch (error) {
    ui.sync = 'error';
    toast(error.message);
  }
  render();
}

function saveLesson(data) {
  const old = data.id && lesson(data.id);
  const next = { ...old, ...data };
  if (old?.googleEventId && next.status === 'cancelada') {
    store.save('pendingDeletes', { eventId: old.googleEventId });
    next.googleEventId = '';
    next.dirty = false;
  } else if (!old || ['start', 'minutes', 'topic', 'location', 'studentId'].some((k) => old[k] !== next[k])) {
    next.dirty = true;
    if (old && old.start !== next.start) next.detached = false;
  }
  if (old?.status === 'cancelada' && next.status !== 'cancelada') next.detached = false;
  const saved = store.save('lessons', next);
  queueSync();
  return saved;
}

function dropLesson(l) {
  if (l.googleEventId) store.save('pendingDeletes', { eventId: l.googleEventId });
  store.remove('lessons', l.id);
}

function lessonForm(l, preset = {}) {
  const list = activeStudents();
  if (l && !list.some((s) => s.id === l.studentId) && student(l.studentId)) list.push(student(l.studentId));
  if (!list.length) { toast('Cadastre um aluno primeiro.'); return studentForm(); }
  const first = student(preset.studentId) || list[0];
  const soon = new Date(); soon.setHours(soon.getHours() + 1, 0);
  const v = l || { studentId: first.id, start: preset.day ? `${preset.day}T15:00` : L.localStamp(soon), minutes: first.minutes || 60, price: first.price, status: 'agendada', topic: '', plan: '', location: '' };
  modal({
    title: l ? 'Aula' : 'Nova aula', submit: 'Salvar',
    extra: l ? '<button type="button" class="btn danger" data-del>Apagar</button>' : '',
    body: `${select('Aluno', 'studentId', list.map((s) => [s.id, s.name]), v.studentId)}
      <div class="two">${field('Dia', 'date', v.start.slice(0, 10), 'type="date" required')}${field('Horário', 'time', v.start.slice(11), 'type="time" required')}</div>
      <div class="two">${field('Duração (min)', 'minutes', v.minutes, 'type="number" min="5" max="600" required')}${field('Valor (R$)', 'price', v.price, 'type="number" min="0" step="0.01" required')}</div>
      ${field('Tema', 'topic', v.topic, 'placeholder="O que vocês vão ver"')}${field('Local ou link', 'location', v.location)}
      ${area('Plano da aula', 'plan', v.plan, 'rows="3" placeholder="Fica só aqui, não vai para o Google"')}<button type="button" class="btn small" data-claude>Pedir um plano ao Claude</button>
      ${l ? select('Situação', 'status', Object.entries(STATUS), v.status) : `${select('Repetir', 'repeat', [['1', 'Não repetir'], ['4', 'Toda semana, 4 aulas'], ['8', 'Toda semana, 8 aulas'], ['12', 'Toda semana, 12 aulas'], ['24', 'Toda semana, 24 aulas']], '1')}`}
      ${l && l.status !== 'cancelada' && !l.googleEventId ? `<a class="link" target="_blank" rel="noopener" href="${esc(L.calendarLink(l, student(l.studentId) || first))}">Adicionar só esta aula ao Google Agenda</a>` : ''}
      ${l?.googleEventId ? '<p class="hint">Esta aula está no Google Agenda.</p>' : ''}`,
    onOpen(dialog, close) {
      const form = dialog.querySelector('form');
      if (!l) form.studentId.onchange = () => { const s = student(form.studentId.value); form.price.value = s.price; form.minutes.value = s.minutes || 60; };
      dialog.querySelector('[data-claude]').onclick = () => {
        const s = student(form.studentId.value);
        claudeBox(`Monte um plano curto para uma aula particular de ${form.minutes.value} minutos.\nAluno: ${s.name}. Matéria: ${s.subject || 'não informada'}.\nTema: ${form.topic.value || 'sugira um tema adequado'}.\n${s.about ? `Sobre o aluno: ${s.about}\n` : ''}Divida em etapas com os minutos de cada uma. Texto simples, sem tabelas.`, (text) => { form.plan.value = text; });
      };
      const del = dialog.querySelector('[data-del]');
      if (del) del.onclick = () => {
        const later = l.seriesId ? S().lessons.filter((x) => x.seriesId === l.seriesId && x.start > l.start && x.status === 'agendada') : [];
        close();
        modal({ title: 'Apagar aula?', submit: 'Apagar', body: `<p>A aula sai daqui e do Google Agenda.</p>${later.length ? check(`Apagar também as ${later.length} próximas desta repetição`, 'all') : ''}`, onSubmit: (d) => { [l, ...(d.all ? later : [])].forEach((x) => dropLesson(lesson(x.id) || x)); queueSync(); toast('Aula apagada.'); } });
      };
    },
    onSubmit(d) {
      const data = { studentId: d.studentId, start: `${d.date}T${d.time}`, minutes: Number(d.minutes), price: Number(d.price), topic: d.topic.trim(), location: d.location.trim(), plan: d.plan.trim() };
      if (l) { saveLesson({ id: l.id, ...data, status: d.status }); toast('Aula salva.'); return; }
      const n = Number(d.repeat);
      const seriesId = n > 1 ? crypto.randomUUID() : '';
      for (let i = 0; i < n; i++) saveLesson({ ...data, status: 'agendada', seriesId, start: L.localStamp(L.addDays(new Date(data.start), i * 7)), ...(i && { topic: '', plan: '' }) });
      toast(n > 1 ? `${n} aulas marcadas.` : 'Aula marcada.');
    },
  });
}

function planForm(l) {
  l ??= S().lessons.filter((x) => x.status === 'agendada' && x.start >= L.localStamp(new Date()) && !x.plan).sort(L.byStart)[0];
  if (!l) toast('Todas as próximas aulas já têm plano.');
  lessonForm(l);
}

function attendanceForm(l) {
  const s = student(l.studentId);
  modal({
    title: `${s ? L.firstName(s.name) : 'Aluno'} veio?`, submit: 'Salvar',
    body: `<p>${longDay(l.start.slice(0, 10))}, ${hour(l)}. ${esc(l.topic)}</p>${select('Situação', 'status', [['dada', 'Sim, aula dada'], ['faltou', 'Não, faltou'], ['cancelada', 'A aula foi cancelada']], 'dada')}${area('Como foi? (opcional)', 'text', '', 'rows="3" placeholder="Entra no relatório do aluno"')}`,
    onSubmit(d) {
      saveLesson({ id: l.id, status: d.status });
      if (d.text.trim()) store.save('notes', { studentId: l.studentId, date: l.start.slice(0, 10), text: d.text.trim() });
      toast('Presença salva.');
    },
  });
}

/* ---------- Alunos ---------- */
function studentForm(s) {
  modal({
    title: s ? 'Editar aluno' : 'Novo aluno', submit: 'Salvar',
    body: `${field('Nome do aluno', 'name', s?.name, 'required autocomplete="off"')}${field('Responsável (se houver)', 'guardian', s?.guardian, 'autocomplete="off"')}
      <div class="two">${field('WhatsApp com DDD', 'phone', s?.phone, 'type="tel" placeholder="(11) 90000-0000"')}${field('Matéria ou nível', 'subject', s?.subject)}</div>
      <div class="two">${field('Valor da aula (R$)', 'price', s?.price ?? '', 'type="number" min="0" step="0.01" required')}${field('Duração (min)', 'minutes', s?.minutes || 60, 'type="number" min="5" max="600" required')}</div>
      ${field('Dia do vencimento, no mês seguinte', 'dueDay', s?.dueDay || 5, 'type="number" min="1" max="28" required')}${check('Cobrar também quando faltar', 'chargeAbsence', s?.chargeAbsence)}${area('Objetivos e observações', 'about', s?.about, 'rows="3"')}`,
    onSubmit(d) {
      if (!d.name.trim()) { toast('Informe o nome do aluno.'); return false; }
      const saved = store.save('students', { ...(s ? { id: s.id } : { color: S().students.length % 6 }), ...d, name: d.name.trim(), guardian: d.guardian.trim(), price: Number(d.price), minutes: Number(d.minutes), dueDay: Number(d.dueDay), chargeAbsence: Boolean(d.chargeAbsence) });
      if (s && s.name !== saved.name) S().lessons.filter((l) => l.studentId === s.id && l.googleEventId).forEach((l) => store.save('lessons', { id: l.id, dirty: true }));
      queueSync();
      toast('Aluno salvo.');
      if (!s) location.hash = `aluno/${saved.id}`;
    },
  });
}

function noteForm(n, studentId) {
  modal({
    title: 'Observação ou nota', submit: 'Salvar', extra: n ? '<button type="button" class="btn danger" data-del>Apagar</button>' : '',
    body: `${field('Dia', 'date', n?.date || today(), 'type="date" required')}${area('O que aconteceu', 'text', n?.text, 'rows="3" required')}${field('Nota de 0 a 10 (opcional)', 'grade', n?.grade ?? '', 'type="number" min="0" max="10" step="0.1"')}`,
    onOpen(dialog, close) { const del = dialog.querySelector('[data-del]'); if (del) del.onclick = () => { store.remove('notes', n.id); close(); }; },
    onSubmit(d) { store.save('notes', { ...(n && { id: n.id }), studentId, date: d.date, text: d.text.trim(), grade: d.grade === '' ? undefined : Number(d.grade) }); },
  });
}

/* ---------- Claude: o pedido sai com códigos no lugar dos nomes ---------- */
function claudeBox(prompt, onText) {
  const coder = L.nameCoder(S().students);
  const safe = coder.encode(prompt);
  modal({
    title: 'Pedir ao Claude', submit: 'Usar este texto',
    body: `<p class="safe">${icon('lock')} Os nomes dos alunos viraram código (A-1, A-2). Eles voltam sozinhos quando você colar a resposta.</p>
      <details><summary>Ver o que o Claude vai ler</summary><pre>${esc(safe)}</pre></details>
      <p><b>1.</b> Copie o pedido e cole na conversa do Claude.</p><button type="button" class="btn primary" data-go>Copiar e abrir o Claude</button>
      <p><b>2.</b> Copie a resposta e cole aqui.</p>${area('Resposta do Claude', 'text', '', 'rows="7" required')}`,
    onOpen(dialog) { dialog.querySelector('[data-go]').onclick = () => { copy(safe); window.open('https://claude.ai/new', '_blank', 'noopener'); }; },
    onSubmit: (d) => onText(coder.decode(d.text.trim())),
  });
}

/* ---------- Atividades ---------- */
function docForm() {
  modal({
    title: 'Criar uma atividade', submit: 'Escrever com o Claude', extra: '<button type="button" class="btn" data-blank>Escrever eu mesmo</button>',
    body: `${select('Para quem', 'studentId', [['', 'Qualquer aluno'], ...activeStudents().map((s) => [s.id, s.name])], '')}${field('Assunto', 'topic', '', 'required')}
      <div class="two">${field('Quantas questões', 'count', 10, 'type="number" min="1" max="50" required')}${select('Dificuldade', 'level', ['Fácil', 'Média', 'Difícil'].map((x) => [x, x]), 'Média')}</div>
      <fieldset><legend>Tipos de questão</legend>${['Múltipla escolha', 'Aberta', 'Verdadeiro ou falso', 'Completar', 'Associar'].map((t, i) => `<label class="chip"><input type="checkbox" name="t${i}" value="${t}" ${i ? '' : 'checked'}><span>${t}</span></label>`).join('')}</fieldset>`,
    onOpen(dialog, close) { dialog.querySelector('[data-blank]').onclick = () => { const f = dialog.querySelector('form'); docEdit({ title: f.topic.value, studentId: f.studentId.value, text: '' }); close(); }; },
    onSubmit(d) {
      const types = Object.keys(d).filter((k) => /^t\d$/.test(k)).map((k) => d[k].toLowerCase()).join(', ') || 'múltipla escolha';
      const s = student(d.studentId);
      claudeBox(`Crie uma atividade com ${d.count} questões sobre: ${d.topic}.\nTipos: ${types}. Dificuldade: ${d.level.toLowerCase()}.\n${s ? `Aluno: ${s.name}. Matéria ou nível: ${s.subject || 'não informado'}.\n` : ''}Numere as questões. Depois da última, escreva uma linha só com GABARITO e coloque as respostas com a resolução de cada questão. Texto simples, sem tabelas nem Markdown.`, (text) => docEdit({ title: d.topic, studentId: d.studentId, text }));
    },
  });
}

function docEdit(doc) {
  modal({
    title: doc.id ? 'Atividade' : 'Confira a atividade', submit: 'Salvar', extra: doc.id ? '<button type="button" class="btn danger" data-del>Apagar</button>' : '',
    body: `${field('Título', 'title', doc.title, 'required')}${area('Questões', 'text', doc.text, 'rows="16" required')}<p class="hint">O que vier depois da linha GABARITO sai em outra página.</p>`,
    onOpen(dialog, close) { const del = dialog.querySelector('[data-del]'); if (del) del.onclick = () => { store.remove('docs', doc.id); close(); }; },
    onSubmit(d) { store.save('docs', { ...(doc.id && { id: doc.id }), studentId: doc.studentId, date: doc.date || today(), title: d.title.trim(), text: d.text }); location.hash = 'atividades'; },
  });
}

function docHtml(doc) {
  const [questions, ...key] = doc.text.split(/^\s*GABARITO\s*:?\s*$/im);
  const lines = (t) => t.trim().split('\n').map((x) => `<p>${esc(x) || '&nbsp;'}</p>`).join('');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(doc.title)}</title><style>body{font:12pt Arial,sans-serif;margin:2cm}h1{font-size:16pt}p{margin:0 0 6pt}.key{page-break-before:always}</style></head><body><h1>${esc(doc.title)}</h1><p>Nome: ${esc(student(doc.studentId)?.name || '______________________________')} &nbsp; Data: ____/____/____</p><br>${lines(questions)}${key.length ? `<div class="key" style="page-break-before:always"><h1>Gabarito</h1>${lines(key.join('\n'))}</div>` : ''}</body></html>`;
}

function printDoc(doc) {
  const frame = document.createElement('iframe');
  frame.className = 'printer';
  frame.srcdoc = docHtml(doc);
  frame.onload = () => { frame.contentWindow.onafterprint = () => frame.remove(); frame.contentWindow.focus(); frame.contentWindow.print(); };
  document.body.append(frame);
}

/* ---------- Relatórios ---------- */
function reportForm() {
  const list = activeStudents();
  if (!list.length) return studentForm();
  modal({
    title: 'Novo relatório', submit: 'Continuar',
    body: `${select('Aluno', 'studentId', list.map((s) => [s.id, s.name]), list[0].id)}<div class="two">${field('De', 'from', L.ymd(L.addDays(new Date(), -60)), 'type="date" required')}${field('Até', 'to', today(), 'type="date" required')}</div>`,
    onSubmit: (d) => { reportFacts(d); },
  });
}

function reportFacts({ studentId, from, to }) {
  const s = student(studentId);
  const sum = L.periodSummary(S(), studentId, from, to);
  const topics = [...new Set(sum.given.map((l) => l.topic).filter(Boolean))];
  const facts = [
    `Aulas dadas: ${sum.given.length}. Faltas: ${sum.absences}.`,
    ...(topics.length ? [`Temas vistos: ${topics.join('; ')}.`] : []),
    ...(sum.average != null ? [`Média das notas: ${sum.average.toFixed(1).replace('.', ',')}.`] : []),
    ...sum.notes.map((n) => `${shortDay(n.date)}: ${n.text}${Number.isFinite(n.grade) ? ` (nota ${String(n.grade).replace('.', ',')})` : ''}`),
  ];
  modal({
    title: `Relatório de ${L.firstName(s.name)}`, submit: 'Escrever com o Claude', extra: '<button type="button" class="btn" data-plain>Usar só os fatos</button>',
    body: `<p>O que vai para o texto:</p>${facts.map((f, i) => check(esc(f), `f${i}`, true)).join('')}${area('Quer acrescentar algo?', 'more', '', 'rows="3"')}`,
    onOpen(dialog, close) { dialog.querySelector('[data-plain]').onclick = () => { reportEdit({ studentId, from, to, text: chosen(Object.fromEntries(new FormData(dialog.querySelector('form')))).join('\n') }); close(); }; },
    onSubmit(d) {
      claudeBox(`Escreva um relatório de acompanhamento de aulas particulares para a família de ${s.name}. Tom gentil e claro, até 3 parágrafos, sem Markdown.\nUse apenas estes fatos e não invente nada:\n- ${chosen(d).join('\n- ')}`, (text) => reportEdit({ studentId, from, to, text }));
    },
  });
  function chosen(d) { return [...facts.filter((_, i) => d[`f${i}`]), ...(d.more.trim() ? [d.more.trim()] : [])]; }
}

function reportEdit(r) {
  const s = student(r.studentId);
  modal({
    title: s ? `Relatório de ${L.firstName(s.name)}` : 'Relatório', submit: 'Salvar',
    extra: `<button type="button" class="btn whats" data-send>${icon('chat')} WhatsApp</button>${r.id ? '<button type="button" class="btn danger" data-del>Apagar</button>' : ''}`,
    body: area('Confira o texto antes de mandar', 'text', r.text, 'rows="14" required'),
    onOpen(dialog, close) {
      dialog.querySelector('[data-send]').onclick = () => window.open(L.whatsappLink(s?.phone, dialog.querySelector('textarea').value), '_blank', 'noopener');
      const del = dialog.querySelector('[data-del]'); if (del) del.onclick = () => { store.remove('reports', r.id); close(); };
    },
    onSubmit(d) { store.save('reports', { ...(r.id && { id: r.id }), studentId: r.studentId, from: r.from, to: r.to, date: r.date || today(), text: d.text }); location.hash = 'relatorios'; },
  });
}

/* ---------- Cobrança ---------- */
function chargeForm(id, month) {
  const row = L.monthBill(S(), month).find((r) => r.student.id === id);
  if (!row) return;
  modal({
    title: 'Mensagem', submit: 'Abrir no WhatsApp', extra: '<button type="button" class="btn" data-copy>Copiar</button>',
    body: `<p>Para ${esc(row.student.guardian ? `${row.student.guardian}, responsável por ${L.firstName(row.student.name)}` : row.student.name)}${row.student.phone ? '' : '. Sem número cadastrado: o WhatsApp vai pedir o contato.'}</p>${area('Texto', 'text', L.chargeMessage(row, month, S().settings), 'rows="6"')}${S().settings.pixKey ? '' : '<p class="hint">Cadastre sua chave Pix em Configurações para ela entrar aqui.</p>'}`,
    onOpen(dialog) { dialog.querySelector('[data-copy]').onclick = () => copy(dialog.querySelector('textarea').value); },
    onSubmit(d) { window.open(L.whatsappLink(row.student.phone, d.text), '_blank', 'noopener'); },
  });
}

function paidForm(id) {
  const row = L.monthBill(S(), ui.month).find((r) => r.student.id === id);
  modal({
    title: `Pagamento de ${L.firstName(row.student.name)}`, submit: 'Registrar',
    body: `${field('Valor recebido (R$)', 'amount', row.balance, `type="number" min="0.01" step="0.01" max="${row.balance}" required`)}${field('Dia', 'date', today(), 'type="date" required')}`,
    onSubmit(d) { store.save('payments', { studentId: id, month: ui.month, amount: Number(d.amount), date: d.date }); toast('Pagamento registrado.'); },
  });
}

/* ---------- Abas próprias ---------- */
function newTab() {
  modal({
    title: 'Criar uma aba', submit: 'Criar',
    body: `${field('Nome da aba', 'name', '', 'required placeholder="Livros emprestados"')}${field('O que anotar, separado por vírgula', 'columns', '', 'required placeholder="Livro, Aluno"')}${check('Tem prazo (mostra quem está atrasado)', 'hasDue', true)}`,
    onSubmit(d) {
      const columns = d.columns.split(',').map((x) => x.trim()).filter(Boolean);
      if (!columns.length || !d.name.trim()) { toast('Informe o nome e pelo menos um campo.'); return false; }
      location.hash = `aba/${store.save('tabs', { name: d.name.trim(), columns, hasDue: Boolean(d.hasDue), rows: [] }).id}`;
    },
  });
}

function tabRow(t, row) {
  const put = (rows) => store.save('tabs', { id: t.id, rows });
  modal({
    title: row ? 'Editar item' : `Adicionar em ${t.name}`, submit: 'Salvar', extra: row ? '<button type="button" class="btn danger" data-del>Apagar</button>' : '',
    body: `${t.columns.map((c, i) => field(esc(c), `v${i}`, row?.values[i], i ? '' : 'required')).join('')}${t.hasDue ? field('Prazo', 'due', row?.due, 'type="date"') : ''}`,
    onOpen(dialog, close) { const del = dialog.querySelector('[data-del]'); if (del) del.onclick = () => { put(t.rows.filter((r) => r.id !== row.id)); close(); }; },
    onSubmit(d) {
      const item = { id: row?.id || crypto.randomUUID(), done: row?.done || false, due: d.due || '', values: t.columns.map((_, i) => d[`v${i}`].trim()) };
      put(row ? t.rows.map((r) => (r.id === row.id ? item : r)) : [...t.rows, item]);
    },
  });
}

/* ---------- Cliques ---------- */
const tab = (id) => S().tabs.find((t) => t.id === id);
const actions = {
  go: (d) => { location.hash = d.to; },
  menu: () => document.body.classList.toggle('menu-open'),
  lesson: (d) => lessonForm(lesson(d.id), { studentId: d.student, day: d.day }),
  plan: (d) => planForm(d.id && lesson(d.id)),
  attendance: (d) => attendanceForm(lesson(d.id)),
  student: (d) => studentForm(student(d.id)),
  archive: (d) => store.save('students', { id: d.id, archived: !student(d.id).archived }),
  delStudent: (d) => confirmBox('Apagar aluno?', `${student(d.id).name}, com aulas, notas, relatórios e pagamentos. Não dá para desfazer.`, 'Apagar', () => {
    S().lessons.filter((l) => l.studentId === d.id).forEach(dropLesson);
    for (const c of ['notes', 'reports', 'payments']) S()[c].filter((x) => x.studentId === d.id).forEach((x) => store.remove(c, x.id));
    store.remove('students', d.id); location.hash = 'alunos'; queueSync();
  }),
  note: (d) => noteForm(S().notes.find((n) => n.id === d.id), d.student),
  profileTab: (d) => { ui.profileTab = d.tab; render(); },
  week: (d) => { ui.week = d.n === '0' ? L.startOfWeek(new Date()) : L.addDays(ui.week, Number(d.n)); render(); },
  month: (d) => { ui.month = L.shiftMonth(ui.month, Number(d.n)); render(); },
  doc: docForm,
  docEdit: (d) => docEdit(S().docs.find((x) => x.id === d.id)),
  print: (d) => printDoc(S().docs.find((x) => x.id === d.id)),
  word: (d) => { const doc = S().docs.find((x) => x.id === d.id); download(`${doc.title.replace(/[\\/:*?"<>|]/g, '-')}.doc`, `\ufeff${docHtml(doc)}`, 'application/msword'); },
  report: reportForm,
  reportEdit: (d) => reportEdit(S().reports.find((x) => x.id === d.id)),
  charge: (d) => chargeForm(d.id, d.month),
  paid: (d) => paidForm(d.id),
  unpay: (d) => confirmBox('Desfazer pagamento?', 'Os pagamentos deste aluno neste mês serão removidos.', 'Desfazer', () => S().payments.filter((p) => p.studentId === d.id && p.month === ui.month).forEach((p) => store.remove('payments', p.id))),
  newTab,
  delTab: (d) => confirmBox('Apagar aba?', `${tab(d.id).name} e tudo que está nela.`, 'Apagar', () => { store.remove('tabs', d.id); location.hash = 'hoje'; }),
  tabRow: (d) => tabRow(tab(d.tab), tab(d.tab).rows.find((r) => r.id === d.id)),
  tabDone: (d) => store.save('tabs', { id: d.tab, rows: tab(d.tab).rows.map((r) => (r.id === d.id ? { ...r, done: !r.done } : r)) }),
  sync,
  disconnect: () => { google.disconnect(); ui.sync = ''; render(); },
  sample: () => store.startDemo(sampleData()),
  clearSample: () => { store.stopDemo(); location.hash = 'hoje'; },
  reload: () => location.reload(),
  login: async () => { try { await cloud.login(); } catch (error) { toast(error.message); } },
  logout: () => confirmBox('Sair da conta?', 'Seus dados continuam salvos na conta e saem deste aparelho.', 'Sair', async () => {
    try { await cloud.logout(); location.hash = ''; location.reload(); } catch (error) { toast(error.message); }
  }),
  backup: () => download(`miss-sena-${today()}.json`, store.exportBackup(), 'application/json'),
  restore: () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = async () => {
      const text = await input.files[0].text();
      confirmBox('Restaurar cópia?', 'Os dados atuais serão trocados pelos do arquivo, em todos os seus aparelhos.', 'Restaurar', () => { try { store.importBackup(text); toast('Cópia restaurada.'); } catch { toast('Este arquivo não é uma cópia válida.'); } });
    };
    input.click();
  },
  wipe: () => confirmBox('Apagar tudo?', 'Alunos, aulas e pagamentos somem de todos os seus aparelhos. O que já está no Google Agenda continua lá.', 'Apagar tudo', () => { store.replaceAll({ settings: S().settings }); location.hash = 'hoje'; }),
};

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (el?.dataset.act !== 'menu') document.body.classList.remove('menu-open');
  if (el) actions[el.dataset.act]({ ...el.dataset });
});

document.addEventListener('submit', (event) => {
  const kind = event.target.dataset.form;
  if (!kind) return;
  event.preventDefault();
  const d = Object.fromEntries(new FormData(event.target));
  store.saveSettings(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()])));
  toast('Salvo.');
});

window.addEventListener('hashchange', () => { render(); $('#main').focus({ preventScroll: true }); window.scrollTo(0, 0); });
store.subscribe(render);
render();
// Atualiza "em X minutos" sem atrapalhar quem está digitando.
setInterval(() => { if ((location.hash.slice(1) || 'hoje') === 'hoje' && !document.querySelector('dialog')) render(); }, 60000);

/** Quem já usava sem login pode levar os dados para a conta. */
function offerLocalData() {
  const local = store.readLocal();
  if (!local?.students?.length) return;
  modal({
    title: 'Levar seus dados para a conta?', submit: 'Levar para a conta',
    body: `<p>Este navegador tem ${plural(local.students.length, 'aluno cadastrado', 'alunos cadastrados')} antes do login. Eles passam a aparecer em todos os seus aparelhos.</p>`,
    onSubmit: () => { store.mergeIntoAccount(local); store.clearLocal(); toast('Dados levados para a conta.'); },
  });
}

function failed(error) {
  if (!ui.gate) { toast(error.message); return; }
  ui.error = error.message;
  render();
}

if (cloud.enabled) {
  cloud.start({
    onUser(user) { ui.gate = user ? '' : 'login'; render(); if (user) offerLocalData(); },
    onFail: failed,
  }).catch(() => failed(new Error('Confira a internet e tente de novo.')));
}
