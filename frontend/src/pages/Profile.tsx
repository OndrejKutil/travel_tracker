import { useState, type FormEvent } from 'react';
import { CurrencyMenu } from '../components/Menu';
import { findHome, keep, setHome, signOut } from '../lib/app';
import { rpc } from '../lib/api';
import { downloadTrips } from '../lib/download';
import { state } from '../lib/state';
import { update } from '../lib/store';
import { toast } from '../lib/toast';
import type { Profile } from '../lib/types';
import { NewPasswordForm } from './SignIn';
import type { Page } from './types';

function You({ profile }: { profile: Profile }) {
  const [name, setName] = useState(profile.name);
  const [currency, setCurrency] = useState(profile.currency);
  const [error, setError] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault();
    setError('');
    const next = { name: name.trim(), currency };
    try {
      await rpc('travel_set_profile', { p: next });
    } catch (x) {
      return setError(`Not saved: ${(x as Error).message}`);
    }
    state.profile = next;
    keep({ profile: next });
    update();
    toast('Profile saved');
  }
  return (
    <form onSubmit={save}>
      <div>
        <label htmlFor="myname">Name</label>
        <input
          id="myname"
          className="field"
          autoComplete="name"
          maxLength={100}
          value={name}
          onChange={e => setName(e.target.value)}
        />
      </div>
      <div>
        <span className="label">Usual currency of new trips</span>
        <CurrencyMenu value={currency} onPick={setCurrency} />
      </div>
      <p className="bad" role="alert">
        {error}
      </p>
      <div>
        <button className="btn">Save</button>
      </div>
    </form>
  );
}

function HomeSection() {
  const move = () => {
    addEventListener('hashchange', findHome, { once: true });
    location.hash = '';
  };
  return (
    <section>
      <h2>Home</h2>
      <p>{state.home ? state.home.name : 'Not marked yet.'}</p>
      <div className="row left">
        <button type="button" className="pill" onClick={move}>
          {state.home ? 'Move' : 'Mark my home'}
        </button>
        {state.home && (
          <button type="button" className="link danger" onClick={() => void setHome(null)}>
            Remove
          </button>
        )}
      </div>
    </section>
  );
}

function Password() {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <h2>Password</h2>
      {open ? (
        <NewPasswordForm
          label="Save new password"
          look="pill"
          onDone={() => {
            setOpen(false);
            toast('Your password is changed');
          }}
        />
      ) : (
        <button type="button" className="pill" onClick={() => setOpen(true)}>
          Change password
        </button>
      )}
    </section>
  );
}

function Claude() {
  return (
    <section>
      <h2>Claude</h2>
      <p>Ask about your trips in Claude, and let it fill in plans.</p>
      <a className="pill" href="#claude">
        How to connect Claude
      </a>
    </section>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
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
  if (!open)
    return (
      <section>
        <button type="button" className="link danger" onClick={() => setOpen(true)}>
          Delete account
        </button>
      </section>
    );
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
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
        </div>
        <p className="bad" role="alert">
          {error}
        </p>
        <div className="row left">
          <button className="pill remove">Delete my account</button>
          <button type="button" className="link" onClick={() => setOpen(false)}>
            Keep it
          </button>
        </div>
      </form>
    </section>
  );
}

function ProfileBody() {
  return (
    <div className="profile">
      <HomeSection />
      <Password />
      <Claude />
      <section>
        <h2>Your data</h2>
        <div className="row left">
          <button
            type="button"
            className="pill"
            onClick={() => void downloadTrips().catch((e: Error) => toast(`Could not download: ${e.message}`))}
          >
            Download my trips
          </button>
          <button type="button" className="pill" onClick={signOut}>
            Sign out
          </button>
        </div>
      </section>
      <DeleteAccount />
    </div>
  );
}

export function profilePage(): Page {
  return {
    top: (
      <div className="narrow">
        <h1>Profile</h1>
        <You key={state.dataVersion} profile={state.profile} />
      </div>
    ),
    body: <ProfileBody />,
  };
}
