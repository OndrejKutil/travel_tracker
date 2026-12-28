/* Which maps app to open a place or a route in. A sheet on phones, a small panel elsewhere. */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { APPS, choices, lastApp, linkTo, mapsSignal, openMaps, panel, used, type Asked } from '../lib/maps';
import { Icon } from './Icon';

export function MapsPanel() {
  mapsSignal.use();
  const box = useRef<HTMLDivElement>(null);
  const { asked, way, by } = panel;
  useLayoutEffect(() => {
    const p = box.current!;
    if (!asked) return;
    if (!p.matches(':popover-open')) {
      p.showPopover();
      p.querySelector('a')?.focus({ preventScroll: true });
    }
    const b = by!.getBoundingClientRect();
    p.style.left = `${Math.max(12, Math.min(b.left, innerWidth - p.offsetWidth - 12))}px`;
    const under = b.bottom + 6 + p.offsetHeight <= innerHeight - 12;
    p.style.top = `${Math.max(12, under ? b.bottom + 6 : b.top - p.offsetHeight - 6)}px`;
  });
  const close = () => box.current!.hidePopover();
  return (
    <div
      className="share-panel maps-panel"
      popover="auto"
      role="dialog"
      aria-label="Open in maps"
      ref={box}
      onToggle={e => {
        if (e.newState !== 'closed' || !panel.asked) return;
        const button = panel.by;
        panel.asked = null;
        mapsSignal.emit();
        if (document.activeElement === document.body) button?.focus({ preventScroll: true });
      }}
    >
      {asked && (
        <>
          <div className="maps-top">
            <div>
              <h2>{asked.title}</h2>
              {asked.sub && <p className="muted">{asked.sub}</p>}
            </div>
            <button type="button" className="round" aria-label="Close" onClick={close}>
              <Icon name="close" />
            </button>
          </div>
          {asked.ways.length > 1 && (
            <div className="seg" role="group" aria-label="What to open">
              {asked.ways.map((w, i) => (
                <button
                  key={w.label}
                  type="button"
                  aria-pressed={i === way}
                  onClick={() => {
                    panel.way = i;
                    mapsSignal.emit();
                  }}
                >
                  {w.label}
                </button>
              ))}
            </div>
          )}
          <ul>
            {choices().map(app => (
              <li key={app}>
                <a
                  href={linkTo(app, asked.ways[way])}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    used(app);
                    setTimeout(close);
                  }}
                >
                  <Icon name="map" />
                  <span>
                    <b>{APPS[app]}</b>
                    {app === lastApp() && <small>Used last time</small>}
                  </span>
                  <Icon name="right" />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

interface ButtonProps {
  asked: Asked | null;
  className?: string;
  children?: ReactNode;
}
export function MapsButton({ asked, className = 'pill', children = 'Open in maps' }: ButtonProps) {
  if (!asked) return null;
  const label =
    className === 'round' || className === 'btn' ? `Directions to ${asked.title}` : `Open ${asked.title} in maps`;
  return (
    <button
      type="button"
      className={className}
      aria-haspopup="dialog"
      aria-label={label}
      title={className === 'round' ? label : undefined}
      onClick={e => openMaps(asked, e.currentTarget)}
    >
      <Icon name="directions" />
      {children}
    </button>
  );
}
