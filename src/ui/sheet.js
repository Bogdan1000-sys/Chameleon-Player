/** The shared bottom sheet: action lists and small forms. */
const backdrop = document.getElementById('sheet');
const body = document.getElementById('sheet-body');

backdrop.addEventListener('click', (event) => {
  if (event.target === backdrop) closeSheet(); // tap outside the sheet
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeSheet();
});

export function openSheet(...nodes) {
  body.replaceChildren(...nodes);
  backdrop.hidden = false;
}

export function closeSheet() {
  backdrop.hidden = true;
}

export function title(text) {
  const el = document.createElement('p');
  el.className = 'sheet-title';
  el.textContent = text;
  return el;
}

export function action(label, onClick, extraClass = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = extraClass;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

export function divider() {
    const hr = document.createElement("hr");
    hr.style = `
        width: 100%;
        height: 1px;
        margin: 0;
        padding: 0;
        background: white;
        opacity: 0.05;
    `
    return hr;
}

/** fields: [{ name, label, value, options, required }]; onSubmit gets an object with trimmed values. */
export function openForm(heading, fields, onSubmit) {
  const form = document.createElement('form');
  form.className = 'sheet-form';

  for (const { name, label, value = '', options, required = false } of fields) {
    const input = document.createElement('input');
    Object.assign(input, { name, value, required, placeholder: label, autocomplete: 'off', className: 'search' });
    input.setAttribute('aria-label', label);
    form.append(input);
    if (options) {
      const list = document.createElement('datalist');
      list.id = `list-${name}`;
      list.append(...options.map((option) => new Option(option)));
      input.setAttribute('list', list.id);
      form.append(list);
    }
  }

  const save = action('Сохранить', () => {}, 'primary');
  save.type = 'submit';
  form.append(save);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    closeSheet();
    onSubmit(Object.fromEntries([...new FormData(form)].map(([key, v]) => [key, v.trim()])));
  });
  openSheet(title(heading), form);
}