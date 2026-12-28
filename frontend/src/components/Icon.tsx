import { ICONS } from '../lib/icons';

export function Icon({ name, className }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`icon ${name}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <path d={ICONS[name] || ICONS.other} />
    </svg>
  );
}
