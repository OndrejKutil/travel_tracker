/* Which screen is on, and what it puts where. */
import { load, render } from '../lib/app';
import { signedIn } from '../lib/api';
import { state } from '../lib/state';
import { calendarPage } from './Calendar';
import { countriesPage } from './Countries';
import { connectClaudePage } from './ConnectClaude';
import { homePage } from './Home';
import { ideasPage } from './Ideas';
import { privacyPage, termsPage } from './Legal';
import { sourcesPage } from './Sources';
import { countryPage, regionPage, tripsPage } from './Lists';
import { placesPage } from './Places';
import { profilePage } from './Profile';
import { sharedPage } from './Shared';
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
  calendar: calendarPage,
  country: countryPage,
  region: regionPage,
  countries: countriesPage,
  trip: () => (state.trips!.some(t => t.id === state.view.id) ? tripPage() : missing()),
  edit: () => (state.form ? editPage(state.form) : homePage()),
  profile: profilePage,
  claude: connectClaudePage,
  privacy: privacyPage,
  terms: termsPage,
  sources: sourcesPage,
  shared: sharedPage,
  missing,
};

export type Screen = Page & { key: string };

/** Null for a visitor who is not signed in, except on the pages for everyone: App.tsx says what they get. */
export function currentPage(): Screen | null {
  if (state.recovery) return { key: 'password', bare: true, top: <NewPasswordPage /> };
  const { name, id, sub } = state.view;
  if (state.trips || ['privacy', 'terms', 'sources', 'shared'].includes(name)) {
    return { key: `${name}/${id ?? ''}/${sub ?? ''}`, ...VIEWS[name]() };
  }
  if (!signedIn()) return null;
  if (state.stale) return { key: 'failed', ...failed() };
  return { key: 'loading', ...loading() };
}
