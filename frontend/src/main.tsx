import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import './landing.css';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Toast } from './components/Toast';
import { loadCountries, render, resume } from './lib/app';
import { signedIn } from './lib/api';
import { listen, renderIfIdle } from './lib/events';
import { takeLink } from './lib/links';
import { map, startMap } from './lib/map';
import { mapEvents } from './lib/mapEvents';
import { startDragging } from './lib/planner/screen';
import { state } from './lib/state';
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
    <>
      <ConsentPage />
      <Toast />
    </>,
  );
else {
  takeLink();
  flushSync(() => createRoot(root).render(<App />));
  startMap(document.getElementById('map')!, mapEvents);
  startDragging();
  listen();
  if (signedIn() && !state.recovery) void resume();
  render();
  void loadCountries().then(renderIfIdle);
  void map.load('/countries.json', '/regions-cz.json').then(renderIfIdle);
  window.travel = {
    map: map.raw,
    get draft() {
      return state.draft;
    },
    get trips() {
      return state.trips;
    },
  };
}
