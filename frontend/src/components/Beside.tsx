/* A short form with a globe beside it, or under it on a phone: signing in, creating an account, a new password. */
import type { ReactNode } from 'react';
import { DEMO, routesOf, wide } from '../lib/demo';
import { Globe } from './Globe';

const ROUTES = routesOf(DEMO).slice(-3);

export function Beside({ children }: { children: ReactNode }) {
  return (
    <div className="beside">
      <div>{children}</div>
      <Globe
        label="A globe with countries coloured in"
        been={DEMO}
        routes={ROUTES}
        rotate={[18, -44]}
        radius={(w, h) => (wide(w) ? Math.min(h * 0.7, w * 0.42) : w * 0.62)}
        center={(w, h) => (wide(w) ? [w * 0.86, h * 0.6] : [w * 0.62, w * 0.62 + 12])}
      />
    </div>
  );
}
