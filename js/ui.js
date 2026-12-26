// Peças de tela reaproveitadas: ícones, janelas e avisos.
const ICONS = {
  today: '<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/>',
  week: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  students: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M18 15c3 .5 4 3 4 6"/>',
  docs: '<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5"/>',
  report: '<path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4"/>',
  money: '<circle cx="12" cy="12" r="9"/><path d="M15 9c-1-2-6-2-6 .5S15 12 15 14.5s-5 2.5-6 .5M12 6v12"/>',
  plan: '<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14"/>',
  tab: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 10v10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
  chat: '<path d="M4 20l1.5-4A8 8 0 1 1 9 19z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
export const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4500);
}

/** Abre uma janela. onSubmit recebe os campos; devolver false mantém aberta. */
export function modal({ title, body, submit, extra = '', onSubmit, onOpen }) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = `<form><header><h2>${esc(title)}</h2>
    <button type="button" class="round" data-close aria-label="Fechar">${icon('close')}</button></header>
    <div class="body">${body}</div>
    ${submit || extra ? `<footer>${submit ? `<button class="btn primary">${esc(submit)}</button>` : ''}${extra}</footer>` : ''}</form>`;
  document.body.append(dialog);
  const close = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove());
  dialog.querySelector('[data-close]').onclick = close;
  dialog.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (onSubmit?.(Object.fromEntries(new FormData(event.target)), dialog) !== false) close();
  });
  dialog.showModal();
  onOpen?.(dialog, close);
  return dialog;
}

export function confirmBox(title, text, action, onYes) {
  modal({ title, body: `<p>${esc(text)}</p>`, submit: action, onSubmit: onYes });
}

export const field = (label, name, value = '', attrs = '') =>
  `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" ${attrs}></label>`;
export const area = (label, name, value = '', attrs = 'rows="4"') =>
  `<label class="field"><span>${label}</span><textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
export const select = (label, name, options, value) =>
  `<label class="field"><span>${label}</span><select name="${name}">${options.map(([v, text]) =>
    `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
export const check = (label, name, checked) =>
  `<label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span>${label}</span></label>`;

export function copy(text) {
  return navigator.clipboard.writeText(text).then(() => toast('Copiado!'), () => toast('Não consegui copiar. Selecione o texto e copie.'));
}

export function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
