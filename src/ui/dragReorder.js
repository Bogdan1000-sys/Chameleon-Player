const EDGE = 56;  // px from the list edge where auto-scroll starts
const SPEED = 8;  // px per frame

/**
 * Drag rows by their handle. The dragged row follows the finger and never moves in the DOM
 * (so it keeps the pointer), its neighbours jump over it with a short slide.
 */
export function enableDragReorder(listEl, { onDrop }) {
  let drag = null; // { item, pointerId, offset, y, frame }

  // Position inside the page, ignoring running transforms
  const topOf = (el) => listEl.getBoundingClientRect().top + el.offsetTop - listEl.scrollTop;

  function swap(neighbour, place, shift) {
    drag.item[place](neighbour);
    neighbour.animate([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], 150);
  }

  function update() {
    const { item, y, offset } = drag;
    const height = item.offsetHeight;
    const center = y - offset + height / 2;
    const middle = (el) => topOf(el) + el.offsetHeight / 2;

    let next;
    while ((next = item.nextElementSibling) && center > middle(next)) swap(next, 'before', height);
    let prev;
    while ((prev = item.previousElementSibling) && center < middle(prev)) swap(prev, 'after', -height);

    item.style.transform = `translateY(${y - offset - topOf(item)}px)`;
  }

  function tick() {
    const { top, bottom } = listEl.getBoundingClientRect();
    const step = drag.y < top + EDGE ? -SPEED : drag.y > bottom - EDGE ? SPEED : 0;
    if (step) {
      listEl.scrollTop += step;
      update();
    }
    drag.frame = requestAnimationFrame(tick);
  }

  function move(event) {
    if (event.pointerId !== drag.pointerId) return;
    drag.y = event.clientY;
    update();
  }

  function finish(event) {
    if (event.pointerId !== drag.pointerId) return;
    const { item, frame } = drag;
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', finish);
    item.classList.remove('dragging');
    item.style.transform = '';
    drag = null;
    onDrop([...listEl.children].map((li) => li.dataset.id));
  }

  listEl.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('.handle');
    if (!handle || drag || event.button !== 0) return;
    event.preventDefault();

    const item = handle.closest('li');
    drag = {
      item,
      pointerId: event.pointerId,
      y: event.clientY,
      offset: event.clientY - item.getBoundingClientRect().top,
    };
    item.classList.add('dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    drag.frame = requestAnimationFrame(tick);
  });

  return { isDragging: () => drag !== null };
}