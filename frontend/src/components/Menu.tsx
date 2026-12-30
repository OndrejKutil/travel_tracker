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
  // Pressing the button closes an open list by itself, before the click arrives.
  const wasOpen = useRef(false);
  function toggle() {
    const menu = list.current!;
    const open = wasOpen.current || menu.matches(':popover-open');
    wasOpen.current = false;
    if (open) return menu.hidePopover();
    menu.showPopover();
    const b = button.current!.getBoundingClientRect();
    const h = menu.offsetHeight;
    menu.style.left = `${Math.max(12, Math.min(b.left, innerWidth - menu.offsetWidth - 12))}px`;
    menu.style.top = `${b.bottom + 6 + h > innerHeight - 12 ? Math.max(12, b.top - h - 6) : b.bottom + 6}px`;
    (menu.querySelector<HTMLElement>('[aria-current]') || menu.querySelector('button'))?.focus();
  }
  function arrows(e: KeyboardEvent) {
    const all = [...list.current!.querySelectorAll('button')];
    // A letter goes to the next choice that starts with it, for the long lists.
    if (/^\p{L}$/u.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const at = all.indexOf(document.activeElement as HTMLButtonElement) + 1;
      const hit = [...all.slice(at), ...all.slice(0, at)].find(b =>
        b.textContent!.toLowerCase().startsWith(e.key.toLowerCase()),
      );
      return hit?.focus();
    }
    const to = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key];
    if (!to) return;
    e.preventDefault();
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + to + all.length) % all.length].focus();
  }
  return (
    <span className="has-menu">
      <button
        type="button"
        aria-haspopup="menu"
        className={className}
        aria-label={label}
        ref={button}
        onPointerDown={() => {
          wasOpen.current = list.current!.matches(':popover-open');
        }}
        onClick={toggle}
      >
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

interface CurrencyProps {
  value: string;
  /** Marked in the list, when the button says something else. */
  current?: string;
  className?: string;
  onPick: (currency: string) => void;
}

export function CurrencyMenu({ value, current = value, className = 'pill', onPick }: CurrencyProps) {
  return (
    <Menu
      face={<span>{value}</span>}
      items={CURRENCIES.map(c => ({ label: c, current: c === current, pick: () => onPick(c) }))}
      className={className}
      label={value === current ? 'Currency' : `${value} currency`}
    />
  );
}
