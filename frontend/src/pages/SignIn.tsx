/* Sign in, ask for a reset mail, and set a new password after following it. Creating an account is in SignUp.tsx. */
import { useState, type FormEvent } from 'react';
import { Beside } from '../components/Beside';
import { GoogleButton } from '../components/GoogleButton';
import { PasswordField } from '../components/PasswordField';
import { ResendButton } from '../components/ResendButton';
import { enter } from '../lib/enter';
import { load } from '../lib/app';
import { authApi, HttpError, recover, signIn as start } from '../lib/api';
import { native } from '../lib/native';
import { state } from '../lib/state';
import { update } from '../lib/store';
import { toast } from '../lib/toast';

export function SignInForm({ onDone, reset = false }: { onDone: () => unknown; reset?: boolean }) {
  const [email, setEmail] = useState(state.email);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(reset);
  const [sent, setSent] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  // The app starts with the two ways in; the fields come when they are asked for.
  const [mail, setMail] = useState(!native);

  async function signIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setUnconfirmed(false);
    try {
      await start(email, password);
      state.linkExpired = false;
      await onDone();
    } catch (x) {
      const waiting = x instanceof HttpError && x.code === 'email_not_confirmed';
      setUnconfirmed(waiting);
      setError(
        waiting
          ? 'Confirm your email first. We sent you a link.'
          : x instanceof HttpError && x.status === 400
            ? 'Wrong email or password.'
            : `Could not sign in (${(x as Error).message}). Try again.`,
      );
      setBusy(false);
    }
  }
  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    // The same answer whatever happens: it must not tell whether there is an account.
    const lost = await recover(email).then(
      () => null,
      (x: unknown) => (x instanceof HttpError ? null : x),
    );
    setBusy(false);
    if (lost) setError(`Could not send it (${(lost as Error).message}). Try again.`);
    else setSent(true);
  }
  const back = () => {
    setForgot(false);
    setSent(false);
    setError('');
  };
  const emailField = (
    <div>
      <label htmlFor="email">Email</label>
      <input
        id="email"
        className="field"
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={e => setEmail(e.target.value)}
      />
    </div>
  );

  if (forgot)
    return (
      <form key="forgot" onSubmit={send}>
        {emailField}
        <p className="bad" role="alert">
          {error}
        </p>
        {sent && (
          <p role="status">
            If this email has an account, a link is on its way. Look in spam too. Only a few emails go out each hour, so
            if nothing comes, try again later.
          </p>
        )}
        <div className="row left">
          <button className="btn" disabled={busy}>
            Send the link
          </button>
          <button type="button" className="link" onClick={back}>
            Back to sign in
          </button>
        </div>
      </form>
    );
  if (!mail)
    return (
      <div className="two-ways">
        <GoogleButton alone />
        <button type="button" className="pill" onClick={() => setMail(true)}>
          Use email and password
        </button>
      </div>
    );
  return (
    <form key="signin" onSubmit={signIn}>
      <GoogleButton />
      {emailField}
      <div>
        <label htmlFor="pass">Password</label>
        <PasswordField
          id="pass"
          autoComplete="current-password"
          required
          value={password}
          onChange={e => setPassword(e.target.value)}
        />
      </div>
      <p className="bad" role="alert">
        {error}
      </p>
      {unconfirmed && <ResendButton email={email} />}
      <div className="row left">
        <button className="btn quiet" disabled={busy}>
          Sign in
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setForgot(true);
            setError('');
          }}
        >
          Forgot your password?
        </button>
      </div>
    </form>
  );
}

export function SignInPage({ reset }: { reset?: boolean }) {
  return (
    <Beside>
      <h1>Your travels</h1>
      <p className="lead">
        {state.expired
          ? 'You were signed out. Sign in again.'
          : native
            ? 'Your trips and plans, also without a connection.'
            : 'Sign in to see your trips.'}
      </p>
      {state.linkExpired && (
        <p className="hint" role="alert">
          That link has expired. Try signing in; if that does not work, use “Forgot your password?”.
        </p>
      )}
      <SignInForm onDone={enter} reset={reset} />
      <p className="other muted">
        New here?{' '}
        <a className="link" href="/signup">
          Create account
        </a>
      </p>
    </Beside>
  );
}

interface NewPasswordProps {
  onDone: () => unknown;
  label?: string;
  /** "btn" is filled; a view has only one of those. */
  look?: 'btn' | 'pill';
}

export function NewPasswordForm({ onDone, label = 'Save password', look = 'btn' }: NewPasswordProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError('Use at least 8 characters.');
    setBusy(true);
    setError('');
    try {
      await authApi('/user', 'PUT', { password });
      setPassword('');
      setBusy(false);
      await onDone();
    } catch (x) {
      setBusy(false);
      setError(`Not saved: ${(x as Error).message}`);
    }
  }
  return (
    <form onSubmit={save} noValidate>
      <div>
        <label htmlFor="newpass">New password, at least 8 characters</label>
        <PasswordField
          id="newpass"
          autoComplete="new-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
        />
      </div>
      <p className="bad" role="alert">
        {error}
      </p>
      <div>
        <button className={look} disabled={busy}>
          {label}
        </button>
      </div>
    </form>
  );
}

export function NewPasswordPage() {
  return (
    <Beside>
      <h1>Set a new password</h1>
      <NewPasswordForm
        onDone={async () => {
          state.recovery = false;
          history.replaceState(null, '', '/');
          await load();
          update();
          toast('Your password is changed');
        }}
      />
    </Beside>
  );
}
