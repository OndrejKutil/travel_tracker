/* Which screen is on, and what it puts where. */
import { load, render } from '../lib/app';
import { signedIn } from '../lib/api';
import { state } from '../lib/state';
import { connectClaudePage } from './ConnectClaude';
import { homePage } from './Home';
import { ideasPage } from './Ideas';
import { countryPage, regionPage, tripsPage } from './Lists';
import { placesPage } from './Places';
import { profilePage } from './Profile';
import { NewPasswordPage } from './SignIn';
import { editPage } from './trip/TripForm';
import { tripPage } from './trip/TripPage';
import type { Page } from './types';

const loading = (): Page => ({ top: <h1 className="loading">Loading your trips</h1> });

const failed = (): Page => ({
  top: (
    <>
      <h1>Can't load your trips</h1>
      <p className="lead">{`The database didn't answer (${state.stale!.why}).`}</p>
      <button
        className="link"
        onClick={() => {
          state.stale = null;
          render();
          void load();
        }}
      >
        Try again
      </button>
    </>
  ),
});

const missing = (): Page => ({
  top: (
    <>
      <h1>Nothing here</h1>
      <p className="lead">This address leads nowhere. What was here may have been deleted.</p>
      <a className="link" href="/trips">
        All trips
      </a>
    </>
  ),
});

const VIEWS = {
  home: homePage,
  trips: tripsPage,
  places: placesPage,
  ideas: ideasPage,
  country: countryPage,
  region: regionPage,
  trip: () => (state.trips!.some(t => t.id === state.view.id) ? tripPage() : missing()),
  edit: () => (state.form ? editPage(state.form) : homePage()),
  profile: profilePage,
  claude: connectClaudePage,
  missing,
};

export type Screen = Page & { key: string };

/** Null for a visitor who is not signed in: App.tsx says what they get. */
export function currentPage(): Screen | null {
  if (state.recovery) return { key: 'password', bare: true, top: <NewPasswordPage /> };
  if (state.trips) {
    const { name, id, sub } = state.view;
    return { key: `${name}/${id ?? ''}/${sub ?? ''}`, ...VIEWS[name]() };
  }
  if (!signedIn()) return null;
  if (state.stale) return { key: 'failed', ...failed() };
  return { key: 'loading', ...loading() };
}
