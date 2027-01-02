import { signedIn } from '../lib/api';
import { state } from '../lib/state';
import { Icon } from './Icon';
import { Mark } from './Logo';

const NAV: [href: string, text: string][] = [
  ['/', 'Map'],
  ['/trips', 'Trips'],
  ['/places', 'Places'],
  ['/ideas', 'Ideas'],
  ['/calendar', 'Calendar'],
];
const TAB: Partial<Record<string, string>> = {
  home: '/',
  trips: '/trips',
  places: '/places',
  country: '/places',
  region: '/places',
  countries: '/places',
  ideas: '/ideas',
  calendar: '/calendar',
  profile: '',
  claude: '',
  privacy: '',
  terms: '',
  sources: '',
  shared: '',
  missing: '',
};

export function Header() {
  const { view, trips, draft, profile } = state;
  const one = trips?.find(t => t.id === view.id);
  const tab = TAB[view.name] ?? ((draft ? draft.idea : one?.idea) ? '/ideas' : '/trips');
  const initial = profile.name.trim().slice(0, 1).toUpperCase();
  return (
    <header id="head">
      <a className="home" href="/">
        <Mark size={28} />
        Travel
      </a>
      <nav aria-label="Main">
        {NAV.map(([href, text]) => (
          <a key={href} href={href} aria-current={trips && href === tab ? 'page' : undefined}>
            {text}
          </a>
        ))}
      </nav>
      {!trips && !signedIn() && (
        <>
          <a className="in" href="/signin">
            Sign in
          </a>
          <a className="up pill" href="/signup">
            Create account
          </a>
        </>
      )}
      <a className="add pill" href="/new">
        <Icon name="plus" />
        <span>Add a trip</span>
      </a>
      <a
        className="me"
        href="/profile"
        aria-label="Your profile"
        aria-current={view.name === 'profile' ? 'page' : undefined}
      >
        {initial || <Icon name="user" />}
      </a>
    </header>
  );
}
