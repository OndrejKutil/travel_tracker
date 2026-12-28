/* For the few parts that build their own elements (the calendar). */
import { ICONS } from './icons';

/** Scrolls smoothly, unless the person asked their system for less motion. */
export const gently = (): ScrollBehavior =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

type Kid = Node | string | number | null | undefined | false | Kid[];

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...kids: Kid[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) (e as unknown as Record<string, unknown>)[k] = v;
    else if (k === 'class') e.className = v as string;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  const flat = (kids as unknown[]).flat(9) as Kid[];
  e.append(...(flat.filter(k => k != null && k !== false && k !== '') as (Node | string)[]));
  return e;
}

export function svgIcon(name: string) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  const p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', `icon ${name}`);
  s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICONS[name] || ICONS.other);
  s.append(p);
  return s;
}
