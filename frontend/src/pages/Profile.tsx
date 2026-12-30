/* Who you are and how much you have seen, then everything that can be changed about the account. */
import { go } from '../lib/address';
import { lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { greatest, least, rollup } from 'd3-array';
import { Globe } from '../components/Globe';
import { Icon } from '../components/Icon';
import { CurrencyMenu, Menu } from '../components/Menu';
import { emailNow, rpc } from '../lib/api';
import { findHome, keep, leave, setHome, signOut } from '../lib/app';
import { downloadTrips } from '../lib/download';
import { far, km, plural, uniq } from '../lib/format';
import { connectGoogle, googleOf } from '../lib/google';
import { APPS, choices, fixApp, fixedApp, type MapsApp } from '../lib/maps';
import { native } from '../lib/native';
import { state } from '../lib/state';
import { update } from '../lib/store';
import { toast } from '../lib/toast';
import { ahead, countryName, real, stopName, wanted } from '../lib/trips';
import type { Point, Profile, Stop } from '../lib/types';
import { NewPasswordForm } from './SignIn';
import type { Page } from './types';

const PhoneSettings = lazy(() => import('../components/Phone').then(m => ({ default: m.PhoneSettings })));

/** Saves right away; what is on screen follows. */
async function change(part: Partial<Profile>) {
  const next = { ...state.profile, ...part };
  await rpc('travel_set_profile', { p: next });
  state.profile = next;
  keep({ profile: next });
  update();
}

function facts(): [string, ReactNode][] {
  const { home } = state;
  const trips = real().filter(t => !ahead(t));
  const abroad = (s: Stop) => s.country !== home?.country;
  const away = trips.filter(t => t.stops.some(abroad));
  const first = least(
    away.filter(t => t.start),
    t => Date.parse(t.start!),
  );
  const [most, times] =
    greatest(
      rollup(
        away.flatMap(t => uniq(t.stops.filter(abroad).map(s => s.country))),
        list => list.length,
        c => c,
      ),
      ([, n]) => n,
    ) || [];
  const farthest =
    home &&
    greatest(
      trips.flatMap(t => t.stops).filter((s): s is Stop & Point => s.lat != null),
      s => km(home, s),
    );
  const countries = uniq(away.flatMap(t => t.stops.filter(abroad).map(s => s.country))).length;
  const all: [string, ReactNode][] = [
    [home ? 'Countries abroad' : 'Countries', countries],
    ['Trips', trips.length],
    ['First trip', first && `${countryName(first.stops.find(abroad)!.country)}, ${first.start!.slice(0, 4)}`],
    ['Been there most', times && times > 1 && `${countryName(most!)}, ${plural(times, 'trip')}`],
    ['Farthest from home', farthest && km(home, farthest) >= 1 && `${stopName(farthest)}, ${far(km(home, farthest))}`],
  ];
  return all.filter(f => f[1]);
}

function Top() {
  const { name } = state.profile;
  const list = facts();
  const been = uniq(
    real()
      .filter(t => !ahead(t))
      .flatMap(t => t.stops.map(s => s.country)),
  );
  const want = uniq(wanted().flatMap(t => t.stops.map(s => s.country)));
  return (
    <div className="about">
      <div>
        <h1>{name || 'Your profile'}</h1>
        <p className="muted">{emailNow()}</p>
      </div>
      <Globe
        label={`A globe with the ${plural(been.length, 'country', 'countries')} you have been to`}
        been={been}
        want={want}
        rotate={[-6, -36]}
        press={c => {
          if (been.includes(c) || want.includes(c)) go(`/country/${c}`);
        }}
      />
      {list.length ? (
        <dl>
          {list.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <a className="link" href="/new">
          Add your first trip
        </a>
      )}
    </div>
  );
}

export interface RowProps {
  icon: string;
  name: string;
  value?: string;
  children: ReactNode;
  /** A form that opens under the row. */
  open?: ReactNode;
}
export const Row = ({ icon, name, value, children, open }: RowProps) => (
  <li>
    <div className="setting">
      <Icon name={icon} />
      <b>{name}</b>
      <span className="muted">{value}</span>
      <span className="do">{children}</span>
    </div>
    {open}
  </li>
);

function HomeRow() {
  const { home } = state;
  const move = () => {
    addEventListener('address', findHome, { once: true });
    go('/');
  };
  return (
    <Row icon="home" name="Home" value={home ? `${home.name}, ${countryName(home.country)}` : 'Not marked yet'}>
      <button type="button" className="link" onClick={move}>
        {home ? 'Move' : 'Mark'}
        <span className="sr-only"> your home</span>
      </button>
      {home && (
        <button type="button" className="link danger" onClick={() => void setHome(null)}>
          Remove<span className="sr-only"> your home</span>
        </button>
      )}
    </Row>
  );
}

function CurrencyRow() {
  const { currency } = state.profile;
  const pick = (next: string) =>
    change({ currency: next }).then(
      () => toast(`New trips are in ${next}`),
      (x: Error) => toast(`Not saved: ${x.message}`),
    );
  return (
    <Row icon="money" name="Currency" value={`${currency}, for new trips`}>
      <CurrencyMenu value="Change" current={currency} className="link" onPick={c => void pick(c)} />
    </Row>
  );
}

function MapsRow() {
  const app = fixedApp();
  const pick = (next: MapsApp | null) => {
    fixApp(next);
    update();
  };
  return (
    <Row icon="directions" name="Maps" value={app ? `Opens ${APPS[app]}` : 'Ask every time'}>
      <Menu
        face={<span>Change</span>}
        label="Change the maps app"
        className="link"
        items={[
          { label: 'Ask every time', current: !app, pick: () => pick(null) },
          ...choices().map(a => ({ label: APPS[a], current: a === app, pick: () => pick(a) })),
        ]}
      />
    </Row>
  );
}

function NameRow() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await change({ name: name.trim() });
    } catch (x) {
      return setError(`Not saved: ${(x as Error).message}`);
    }
    setOpen(false);
    toast('Your name is saved');
  }
  return (
    <Row
      icon="user"
      name="Name"
      value={state.profile.name || 'Not written yet'}
      open={
        open && (
          <form onSubmit={save}>
            <div>
              <label htmlFor="myname">Your name</label>
              <input
                id="myname"
                className="field"
                autoComplete="name"
                autoFocus
                maxLength={100}
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </div>
            <p className="bad" role="alert">
              {error}
            </p>
            <div>
              <button className="pill">Save name</button>
            </div>
          </form>
        )
      }
    >
      <button
        type="button"
        className="link"
        aria-expanded={open}
        onClick={() => {
          setName(state.profile.name);
          setOpen(!open);
        }}
      >
        {open ? 'Cancel' : 'Change'}
        <span className="sr-only"> name</span>
      </button>
    </Row>
  );
}

function PasswordRow() {
  const [open, setOpen] = useState(false);
  return (
    <Row
      icon="key"
      name="Password"
      open={
        open && (
          <NewPasswordForm
            label="Save new password"
            look="pill"
            onDone={() => {
              setOpen(false);
              toast('Your password is changed');
            }}
          />
        )
      }
    >
      <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Cancel' : 'Change'}
        <span className="sr-only"> password</span>
      </button>
    </Row>
  );
}

function GoogleRow() {
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let here = true;
    void googleOf().then(
      e => here && setEmail(e),
      () => {}, // offline: the row only says nothing yet
    );
    return () => {
      here = false;
    };
  }, []);
  async function connect() {
    setBusy(true);
    try {
      await connectGoogle();
    } catch (e) {
      toast(`Could not connect Google: ${(e as Error).message}`);
    }
    // Still here only when the app's sign-in sheet was closed.
    if (native) setBusy(false);
    else setTimeout(() => setBusy(false), 5000);
  }
  return (
    <Row icon="user" name="Google" value={email || 'Sign in without a password'}>
      {email === '' && (
        <button type="button" className="link" disabled={busy} onClick={() => void connect()}>
          Connect<span className="sr-only"> Google</span>
        </button>
      )}
    </Row>
  );
}

function DeleteAccount({ close }: { close: () => void }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  async function remove(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await rpc('travel_delete_account', { p_confirm: email });
    } catch (x) {
      return setError(`Not deleted: ${(x as Error).message}`);
    }
    signOut();
    toast('Your account is deleted');
  }
  return (
    <section>
      <h2>Delete account</h2>
      <p>This removes your account with all trips, plans, lists and the diary. It cannot be undone.</p>
      <form onSubmit={remove} noValidate>
        <div>
          <label htmlFor="confirm">Type your email to confirm</label>
          <input
            id="confirm"
            className="field"
            type="email"
            autoComplete="off"
            autoFocus
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
        </div>
        <p className="bad" role="alert">
          {error}
        </p>
        <div className="row left">
          <button className="pill remove">Delete my account</button>
          <button type="button" className="link" onClick={close}>
            Keep it
          </button>
        </div>
      </form>
    </section>
  );
}

function Settings() {
  const [deleting, setDeleting] = useState(false);
  return (
    <div className="profile">
      <section>
        <h2>Trips</h2>
        <ul>
          <HomeRow />
          <CurrencyRow />
          <MapsRow />
        </ul>
      </section>
      {native && (
        <Suspense>
          <PhoneSettings />
        </Suspense>
      )}
      <section>
        <h2>Account</h2>
        <ul>
          <NameRow />
          <PasswordRow />
          <GoogleRow />
          <Row icon="chat" name="Claude" value="Ask about your trips and let it fill in plans">
            <a className="link" href="/claude">
              Connect<span className="sr-only"> Claude</span>
            </a>
          </Row>
          <Row icon="download" name="Your data" value="Everything in your account, in one file">
            <button
              type="button"
              className="link"
              onClick={() => void downloadTrips().catch((e: Error) => toast(`Could not download: ${e.message}`))}
            >
              Download<span className="sr-only"> your data</span>
            </button>
          </Row>
        </ul>
      </section>
      <div className="row left">
        <button type="button" className="pill" onClick={() => void leave()}>
          <Icon name="leave" />
          Sign out
        </button>
        {!deleting && (
          <button type="button" className="link danger" onClick={() => setDeleting(true)}>
            Delete account
          </button>
        )}
      </div>
      {deleting && <DeleteAccount close={() => setDeleting(false)} />}
      <nav className="legal-links" aria-label="About this app">
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/licenses.txt" target="_blank">
          Licences
        </a>
      </nav>
    </div>
  );
}

export const profilePage = (): Page => ({ top: <Top />, body: <Settings /> });
