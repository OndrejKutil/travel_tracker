/* A button that opens a list of choices. */
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { CURRENCIES } from '../lib/trips';
import { Icon } from './Icon';

export interface Choice {
  label: string;
  current?: boolean;
  pick: () => void;
}

interface Props {
  face: ReactNode;
  /** '-' is a divider. */
  items: (Choice | '-')[];
  className?: string;
  label?: string;
}

export function Menu({ face, items, className, label }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  function toggle() {
    const menu = list.current!;
    if (menu.matches(':popover-open')) return menu.hidePopover();
    menu.showPopover();
    const b = button.current!.getBoundingClientRect();
    const h = menu.offsetHeight;
    menu.style.left = `${Math.max(12, Math.min(b.left, innerWidth - menu.offsetWidth - 12))}px`;
    menu.style.top = `${b.bottom + 6 + h > innerHeight - 12 ? Math.max(12, b.top - h - 6) : b.bottom + 6}px`;
    (menu.querySelector<HTMLElement>('[aria-current]') || menu.querySelector('button'))?.focus();
  }
  function arrows(e: KeyboardEvent) {
    const all = [...list.current!.querySelectorAll('button')];
    const to = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key];
    if (!to) return;
    e.preventDefault();
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + to + all.length) % all.length].focus();
  }
  return (
    <span className="has-menu">
      <button type="button" aria-haspopup="menu" className={className} aria-label={label} ref={button} onClick={toggle}>
        {face}
        <Icon name="down" />
      </button>
      <div className="menu" popover="auto" role="menu" ref={list} onKeyDown={arrows}>
        {items.map((item, i) =>
          item === '-' ? (
            <hr key={i} />
          ) : (
            <button
              key={i}
              type="button"
              role="menuitem"
              aria-current={item.current || undefined}
              onClick={() => {
                list.current!.hidePopover();
                item.pick();
              }}
            >
              {item.label}
            </button>
          ),
        )}
      </div>
    </span>
  );
}

export function CurrencyMenu({ value, onPick }: { value: string; onPick: (currency: string) => void }) {
  return (
    <Menu
      face={<span>{value}</span>}
      items={CURRENCIES.map(c => ({ label: c, pick: () => onPick(c) }))}
      className="pill"
      label="Currency"
    />
  );
}
