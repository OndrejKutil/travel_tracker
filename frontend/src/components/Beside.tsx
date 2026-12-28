/* A short form with a globe beside it, or under it on a phone: signing in, creating an account, a new password. */
import { useState, type ReactNode } from 'react';
import { DEMO, routesOf, wide } from '../lib/demo';
import { picked } from '../lib/picked';
import { Globe } from './Globe';

export function Beside({ children }: { children: ReactNode }) {
  const [shown] = useState(() => (picked().length ? picked() : DEMO));
  const [routes] = useState(() => routesOf(shown).slice(-3));
  return (
    <div className="beside">
      <div>{children}</div>
      <Globe
        label="A globe with countries coloured in"
        been={shown}
        routes={routes}
        rotate={[18, -44]}
        radius={(w, h) => (wide(w) ? Math.min(h * 0.7, w * 0.42) : w * 0.62)}
        center={(w, h) => (wide(w) ? [w * 0.86, h * 0.6] : [w * 0.62, w * 0.62 + 12])}
      />
    </div>
  );
}
