/* A globe on a page. What it shows can change; how it is placed and turned is set once. */
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import type { Globe as Drawn, GlobeOptions, Route } from '../globe/globe';
import { countryName } from '../lib/trips';

interface Props extends GlobeOptions {
  label: string;
  className?: string;
  ref?: Ref<{ turn: (id: string) => void }>;
}
const NONE: string[] = [];
const NO_ROUTES: Route[] = [];

export function Globe({ label, className, ref, been = NONE, want = NONE, routes = NO_ROUTES, ...options }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const globe = useRef<Drawn | null>(null);
  const now = useRef({ been, want, routes, options });
  useEffect(() => {
    now.current = { been, want, routes, options };
    globe.current?.set(been, want);
    globe.current?.routes(routes);
  });
  useImperativeHandle(ref, () => ({ turn: id => globe.current?.turn(id) }), []);
  useEffect(() => {
    let gone = false;
    const tip = document.getElementById('tip');
    const hover = (id: string | null, e?: PointerEvent) => {
      if (!tip) return;
      tip.hidden = !id;
      if (!id || !e) return;
      tip.textContent = countryName(id);
      tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${e.clientY + 18}px`;
    };
    const { options: o, ...shown } = now.current;
    import('../globe/globe')
      .then(m =>
        m.createGlobe(canvas.current!, {
          ...o,
          ...shown,
          press: o.press && (id => now.current.options.press!(id)),
          hover: o.press && hover,
        }),
      )
      .then(g => {
        if (gone) return g.destroy();
        globe.current = g;
        g.set(now.current.been, now.current.want);
        g.routes(now.current.routes);
      })
      .catch(() => {
        /* the page works without it: countries can be typed */
      });
    return () => {
      gone = true;
      hover(null);
      globe.current?.destroy();
      globe.current = null;
    };
  }, []);
  return <canvas ref={canvas} className={className} role="img" aria-label={label} />;
}
