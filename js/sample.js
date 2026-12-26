// Dados fictícios para conhecer o sistema.
import { addDays, ymd } from './logic.js';

export function sampleData() {
  const id = () => crypto.randomUUID();
  const today = new Date();
  const day = (n) => ymd(addDays(today, n));
  const S = (name, guardian, subject, price, color) => ({ id: id(), name, guardian, subject, price, color, phone: '', dueDay: 5, minutes: 60, chargeAbsence: false });
  const students = [
    S('Bianca Fontes', 'Rosana Fontes', 'Inglês, iniciante', 90, 0),
    S('Téo Vilela', 'Marcos Vilela', 'Reforço, 7º ano', 90, 1),
    S('Lara Peixoto', '', 'Conversação', 110, 2),
    S('Igor Sampaio', 'Célia Sampaio', 'Preparação para prova', 90, 3),
  ];
  const [bia, teo, lara, igor] = students;
  const L = (s, n, time, topic, status = 'agendada', plan = '') => ({ id: id(), studentId: s.id, start: `${day(n)}T${time}`, minutes: 60, topic, plan, status, price: s.price, location: '' });
  const lessons = [
    L(bia, -35, '15:00', 'Apresentações', 'dada'), L(lara, -34, '18:00', 'Viagens', 'dada'),
    L(bia, -14, '15:00', 'Verbo to be', 'dada'), L(teo, -13, '17:30', 'Frações', 'dada'),
    L(igor, -9, '10:00', 'Interpretação de texto', 'dada'), L(lara, -8, '18:00', 'No restaurante', 'dada'),
    L(bia, -7, '15:00', 'Rotina e horários', 'dada'), L(teo, -6, '17:30', 'Frações equivalentes', 'faltou'),
    L(igor, -1, '10:00', 'Simulado comentado'),
    L(bia, 0, '15:00', 'Simple present na rotina', 'agendada', '10 min de conversa, 35 min de prática, 15 min de jogo'),
    L(teo, 0, '17:30', 'Porcentagem no dia a dia'), L(lara, 0, '21:30', 'Entrevista de emprego', 'agendada', 'Simular 3 perguntas e rever vocabulário'),
    L(igor, 2, '10:00', 'Redação'), L(bia, 7, '15:00', 'Perguntas com do e does'), L(teo, 7, '17:30', 'Porcentagem e desconto'),
  ];
  const N = (s, n, text, grade) => ({ id: id(), studentId: s.id, date: day(n), text, ...(grade != null && { grade }) });
  return {
    students, lessons,
    notes: [N(bia, -14, 'Participou bastante, mas tem vergonha de falar em voz alta.'), N(bia, -7, 'Exercício de rotina', 8.5), N(teo, -13, 'Lista de frações', 6), N(teo, -13, 'Precisa reforçar tabuada.')],
    tabs: [{ id: id(), name: 'Livros emprestados', columns: ['Livro', 'Aluno'], hasDue: true, rows: [
      { id: id(), values: ['O Pequeno Príncipe', 'Lara'], due: day(-4), done: false }, { id: id(), values: ['Short Stories', 'Bianca'], due: day(10), done: false }] }],
    settings: { teacher: 'Miss Sena', pixKey: 'aulas@exemplo.com' },
  };
}
