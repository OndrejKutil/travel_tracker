/* Drag things between days. Mouse: grab the thing anywhere. Touch: its handle, so the page still scrolls.
   [data-key] can be dragged; [data-day] takes it. With [data-list] the place in the list counts too.
   One with [data-own] only moves inside its own list. */
type Drop = (key: string, day: string | null, index: number | null) => void;

export function dragBetween(root: HTMLElement, onDrop: Drop) {
  root.addEventListener('pointerdown', e => {
    const target = e.target as HTMLElement;
    const src = target.closest<HTMLElement>('[data-key]');
    if (!src || e.button || !e.isPrimary || target.closest('.detail, input, textarea, [popover]')) return;
    if (e.pointerType !== 'mouse' && !target.closest('[data-grip]')) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const box = src.getBoundingClientRect();
    let x = x0;
    let y = y0;
    let ghost: HTMLElement | null = null;
    let slot: HTMLElement | null = null;
    let zone: HTMLElement | null = null;
    let index: number | null = 0;
    let frame = 0;

    function lift() {
      ghost = src!.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-key');
      ghost.classList.add('ghost');
      ghost.querySelector('.detail')?.remove();
      ghost.style.width = `${box.width}px`;
      document.body.append(ghost);
      slot = document.createElement(src!.localName === 'li' ? 'li' : 'div');
      slot.className = 'slot';
      slot.style.height = `${Math.min(box.height, 72)}px`;
      src!.classList.add('away');
      document.body.classList.add('dragging');
      follow();
    }
    function follow() {
      const edge = 60;
      const roof = document.getElementById('head')!.offsetHeight + edge;
      const by = y < roof ? y - roof : y > innerHeight - edge ? y - innerHeight + edge : 0;
      if (by) scrollBy({ top: by / 5, behavior: 'instant' });
      const wide = document.querySelector('.board');
      if (wide) {
        const b = wide.getBoundingClientRect();
        if (y > b.top && y < b.bottom) wide.scrollLeft += x < b.left + edge ? -9 : x > b.right - edge ? 9 : 0;
      }
      ghost!.style.translate = `${box.left + x - x0}px ${box.top + y - y0}px`;
      const over = document.elementFromPoint(
        Math.max(0, Math.min(innerWidth - 1, x)),
        Math.max(0, Math.min(innerHeight - 1, y)),
      );
      const under = over?.closest<HTMLElement>('[data-day]') || null;
      const next = 'own' in src!.dataset && under !== src!.closest('[data-day]') ? null : under;
      if (next !== zone) {
        zone?.classList.remove('over');
        slot!.remove();
        zone = next;
        zone?.classList.add('over');
      }
      if (zone && 'list' in zone.dataset) {
        const list = zone.querySelector('[data-items]') || zone;
        const rest = [...list.children].filter(c => (c as HTMLElement).dataset.key && c !== src);
        const i = rest.findIndex(c => {
          const r = c.getBoundingClientRect();
          return y < r.top + r.height / 2;
        });
        index = i < 0 ? rest.length : i;
        const before = rest[index] || null;
        if (slot!.parentNode !== list || slot!.nextElementSibling !== before) list.insertBefore(slot!, before);
      } else index = null;
      frame = requestAnimationFrame(follow);
    }
    const move = (e2: PointerEvent) => {
      if (e2.pointerId !== e.pointerId) return;
      x = e2.clientX;
      y = e2.clientY;
      if (!ghost && Math.hypot(x - x0, y - y0) > 5) lift();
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
      if (!ghost) return;
      cancelAnimationFrame(frame);
      ghost.remove();
      slot!.remove();
      zone?.classList.remove('over');
      src!.classList.remove('away');
      document.body.classList.remove('dragging');
      addEventListener('click', block, true); // letting go is not a click
      setTimeout(() => removeEventListener('click', block, true));
    }
    function drop(e2: PointerEvent) {
      if (e2.pointerId !== e.pointerId) return;
      stop();
      if (ghost && zone) onDrop(src!.dataset.key!, zone.dataset.day || null, index);
    }
    function cancel() {
      stop();
    }
    function key(e2: KeyboardEvent) {
      if (e2.key === 'Escape' && ghost) {
        block(e2);
        cancel();
      }
    }
    addEventListener('pointermove', move);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', cancel);
    addEventListener('keydown', key, true);
    addEventListener('blur', cancel);
  });
  root.addEventListener('dragstart', e => {
    if ((e.target as Element).closest?.('[data-key]')) e.preventDefault();
  });
}
