import { signedIn } from '../lib/api';
import { state } from '../lib/state';

const NAV: [href: string, text: string][] = [
  ['#', 'Map'],
  ['#trips', 'Trips'],
  ['#places', 'Places'],
  ['#ideas', 'Ideas'],
];
const TAB: Partial<Record<string, string>> = {
  home: '#',
  trips: '#trips',
  places: '#places',
  country: '#places',
  region: '#places',
  ideas: '#ideas',
  profile: '',
  claude: '',
};

export function Header() {
  const { view, trips, draft, profile } = state;
  const one = trips?.find(t => t.id === view.id);
  const tab = TAB[view.name] ?? ((draft ? draft.idea : one?.idea) ? '#ideas' : '#trips');
  const initial = profile.name.trim().slice(0, 1).toUpperCase();
  return (
    <header id="head">
      <a className="home" href="#">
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
          <a className="in" href="#signin">
            Sign in
          </a>
          <a className="up pill" href="#signup">
            Create account
          </a>
        </>
      )}
      <a className="add pill" href="#new">
        <svg
          className="icon"
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span>Add a trip</span>
      </a>
      <a
        className="me"
        href="#profile"
        aria-label="Your profile"
        aria-current={view.name === 'profile' ? 'page' : undefined}
      >
        {initial || (
          <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 17c.8-3 3.3-4.5 6.5-4.5s5.700 1.500 6.500 4.500" />
          </svg>
        )}
      </a>
    </header>
  );
}
