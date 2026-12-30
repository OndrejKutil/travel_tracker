import { go, renew } from './lib/address';
import './style.css';
import './landing.css';
import './public.css';
import './trip.css';
import './calendar.css';
import './home.css';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Toast } from './components/Toast';
import { Trouble } from './components/Trouble';
import { loadCountries, render, renderIfIdle, resume } from './lib/app';
import { signedIn } from './lib/api';
import { listen } from './lib/events';
import { takeLink } from './lib/links';
import { map, startMap } from './lib/map';
import { mapEvents } from './lib/mapEvents';
import { native } from './lib/native';
import { startDragging } from './lib/planner/screen';
import { state } from './lib/state';
import { update } from './lib/store';
import { ConsentPage } from './pages/Consent';

declare global {
  interface Window {
    /** For the tests. */
    travel?: object;
  }
}

const root = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'root' }));

if (location.pathname.replace(/\/$/, '') === '/oauth/consent')
  createRoot(root).render(
    <Trouble>
      <ConsentPage />
      <Toast />
    </Trouble>,
  );
else {
  takeLink();
  renew();
  flushSync(() =>
    createRoot(root).render(
      <Trouble>
        <App />
      </Trouble>,
    ),
  );
  startMap(document.getElementById('map')!, mapEvents);
  startDragging();
  listen();
  if (signedIn() && !state.recovery) void resume();
  render();
  void loadCountries().then(() => (state.trips ? renderIfIdle() : update()));
  if (native) void import('./lib/phone').then(p => p.startPhone());
  // Opens the page without a connection from the next visit on.
  if (import.meta.env.PROD) void navigator.serviceWorker?.register('/sw.js').catch(() => {});
  window.travel = {
    get map() {
      return map.raw;
    },
    go,
    get draft() {
      return state.draft;
    },
    get trips() {
      return state.trips;
    },
  };
}
