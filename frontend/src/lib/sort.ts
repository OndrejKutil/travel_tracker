/* Drag to reorder a list. Mouse: grab anywhere on the row. Touch: the handle, so the page still
   scrolls. Keyboard: arrow keys on the handle (the list's own job). onDone(from, to) always runs
   after a drag and has to draw the list again. */
const still = matchMedia('(prefers-reduced-motion: reduce)');
export const sorting = (list: Element) => list.classList.contains('sorting');

export function sortable(
  list: HTMLElement,
  { handle, row, onDone }: { handle: string; row: string; onDone: (from: number, to: number) => void },
) {
  function down(e: PointerEvent) {
    const target = e.target as HTMLElement;
    const li = target.closest(row)?.closest('li');
    if (!li || li.parentNode !== list || e.button || !e.isPrimary || sorting(list) || list.children.length < 2) return;
    if (e.pointerType !== 'mouse' && !target.closest(handle)) return;
    const items = [...list.children] as HTMLElement[];
    const from = items.indexOf(li);
    const startY = e.clientY;
    const grab = startY - li.getBoundingClientRect().top;
    let y = startY;
    let to = from;
    let boxes: { top: number; h: number }[] | null = null;
    let frame = 0;

    function lift() {
      list.classList.add('sorting');
      li!.classList.add('lifted');
      document.body.classList.add('dragging'); // closes open details, so measure after
      boxes = items.map(i => ({ top: i.offsetTop - items[0].offsetTop, h: i.offsetHeight }));
      follow();
    }
    function follow() {
      const edge = 70;
      const roof = document.getElementById('head')!.offsetHeight + edge;
      const by = y < roof ? y - roof : y > innerHeight - edge ? y - innerHeight + edge : 0;
      if (by) scrollBy({ top: by / 5, behavior: 'instant' });
      const own = boxes![from];
      const last = boxes!.at(-1)!;
      const top = Math.max(0, Math.min(last.top + last.h - own.h, y - grab - list.getBoundingClientRect().top));
      const mid = (b: { top: number; h: number }) => b.top + b.h / 2;
      to =
        from +
        boxes!.filter((b, i) => i > from && top + own.h > mid(b)).length -
        boxes!.filter((b, i) => i < from && top < mid(b)).length;
      items.forEach((x, i) => {
        x.style.translate =
          x === li ? `0 ${top - own.top}px` : `0 ${i > from && i <= to ? -own.h : i < from && i >= to ? own.h : 0}px`;
      });
      frame = requestAnimationFrame(follow);
    }
    const move = (e2: PointerEvent) => {
      if (e2.pointerId !== e.pointerId) return;
      y = e2.clientY;
      if (!boxes && Math.abs(y - startY) > 4) lift();
    };
    const block = (e2: Event) => {
      e2.stopPropagation();
      e2.preventDefault();
    };
    function stop() {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', cancel);
      removeEventListener('keydown', key, true);
      removeEventListener('blur', cancel);
      if (!boxes) return;
      cancelAnimationFrame(frame);
      addEventListener('click', block, true); // letting go is not a click
      setTimeout(() => removeEventListener('click', block, true));
    }
    function finish(target: number) {
      const settle = still.matches ? 0 : 160;
      const own = boxes![from];
      const rest = target > from ? boxes![target].top + boxes![target].h - own.h : boxes![target].top;
      li!.classList.add('settling');
      li!.style.translate = `0 ${rest - own.top}px`;
      if (target === from)
        items.forEach(x => {
          if (x !== li) x.style.translate = '0 0';
        });
      setTimeout(() => {
        list.classList.remove('sorting');
        document.body.classList.remove('dragging');
        // The rows stay in place, so put them back before they are drawn in the new order.
        for (const x of items) {
          x.style.translate = '';
          x.classList.remove('lifted', 'settling');
        }
        onDone(from, target);
      }, settle);
    }
    function drop(e2: PointerEvent) {
      if (e2.pointerId !== e.pointerId) return;
      stop();
      if (boxes) finish(to);
    }
    function cancel() {
      stop();
      if (boxes) finish(from);
    }
    function key(e2: KeyboardEvent) {
      if (e2.key === 'Escape' && boxes) {
        block(e2);
        cancel();
      }
    }
    addEventListener('pointermove', move);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', cancel);
    addEventListener('keydown', key, true);
    addEventListener('blur', cancel);
  }
  list.addEventListener('pointerdown', down);
  return () => list.removeEventListener('pointerdown', down);
}
