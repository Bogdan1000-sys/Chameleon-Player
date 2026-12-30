/** A row with a picture: album (square), author (round) or playlist. */
export function entityRow({ view, name, info, image, isRound = false }) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = isRound ? 'entity is-round' : 'entity';
  row.dataset.view = view;

  const picture = document.createElement(image ? 'img' : 'span');
  picture.className = 'entity-picture';
  if (image) {
    picture.src = image;
    picture.alt = '';
    picture.loading = 'lazy';
  } else {
    picture.textContent = name.slice(0, 1).toUpperCase();
  }

  const text = document.createElement('span');
  text.className = 'entity-text';
  const nameEl = document.createElement('span');
  nameEl.textContent = name;
  const infoEl = document.createElement('small');
  infoEl.textContent = info;
  text.append(nameEl, infoEl);

  row.append(picture, text);
  return row;
}

/** Filter buttons; `active` is highlighted. */
export function renderChips(container, labels, active) {
  container.replaceChildren(...Object.entries(labels).map(([value, label]) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = value === active ? 'chip is-active' : 'chip';
    chip.dataset.value = value;
    chip.textContent = label;
    return chip;
  }));
}