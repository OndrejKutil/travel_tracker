/* Create an account and go straight in. Should the server want the address confirmed first: "Check your email". */
import { useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Globe } from '../components/Globe';
import { ResendButton } from '../components/ResendButton';
import { HttpError, signUp } from '../lib/api';
import { enter } from '../lib/enter';
import { picked } from '../lib/picked';
import { state } from '../lib/state';
import { countryName } from '../lib/trips';
import { wide } from './Landing';

interface Problem {
  field: 'email' | 'pass' | 'form';
  message: string;
  /** The address has an account: offer the ways in instead. */
  taken?: boolean;
}

function problemOf(x: unknown): Problem {
  if (!(x instanceof HttpError)) return { field: 'form', message: 'Could not reach the server. Try again.' };
  if (x.code === 'user_already_exists' || x.code === 'email_exists')
    return { field: 'email', message: 'This email already has an account.', taken: true };
  if (x.code === 'weak_password') return { field: 'pass', message: `Pick a stronger password. ${x.message}` };
  if (x.code === 'email_address_invalid' || x.code === 'validation_failed')
    return { field: 'email', message: 'That email address does not work.' };
  if (x.status === 429) return { field: 'form', message: 'Too many tries. Wait a minute and try again.' };
  if (x.code === 'signup_disabled') return { field: 'form', message: 'New accounts are closed right now.' };
  return { field: 'form', message: `Not created: ${x.message}` };
}

/** The form, with the pressed countries on the globe beside it, or under it on a phone. */
function Beside({ children }: { children: ReactNode }) {
  const [mine] = useState(picked);
  return (
    <div className="signup">
      <div>{children}</div>
      <Globe
        label={mine.length ? `A globe with ${mine.map(countryName).join(', ')}` : 'A globe'}
        been={mine}
        routes={mine.slice(1).map((to, i) => ({ from: mine[i], to }))}
        spin={0.0022}
        rotate={[18, -44]}
        radius={(w, h) => (wide(w) ? Math.min(h * 0.7, w * 0.42) : w * 0.62)}
        center={(w, h) => (wide(w) ? [w * 0.86, h * 0.6] : [w * 0.62, w * 0.62 + 12])}
      />
    </div>
  );
}

export function SignUpPage() {
  const [mine] = useState(picked);
  const n = mine.length;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  function fail(p: Problem) {
    flushSync(() => setProblem(p));
    if (p.field !== 'form') document.getElementById(p.field)!.focus();
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      return fail({ field: 'email', message: 'Write your email, like name@example.com.' });
    if (password.length < 8) return fail({ field: 'pass', message: 'Use at least 8 characters.' });
    setBusy(true);
    try {
      if (await signUp(address, password)) return void (await enter());
      setSentTo(address);
    } catch (x) {
      fail(problemOf(x));
    }
    setBusy(false);
  }
  const error = (field: Problem['field']) => (
    <p className="bad" role="alert" id={`${field}-error`}>
      {problem?.field === field && problem.message}
    </p>
  );
  const marks = (field: Problem['field']) => ({
    'aria-invalid': problem?.field === field || undefined,
    'aria-describedby': `${field}-error`,
  });

  if (sentTo)
    return (
      <Beside key="sent">
        <h1>Check your email</h1>
        <p className="lead">
          We sent a link to <b className="address-to">{sentTo}</b>. Open it to finish creating your account.
        </p>
        <p className="muted">Nothing there after a few minutes? Look in spam, or send it again.</p>
        <ResendButton email={sentTo} justSent />
        <div className="row left">
          <button type="button" className="link" onClick={() => setSentTo(null)}>
            Use another email
          </button>
          <a className="link" href="#signin">
            Back to sign in
          </a>
        </div>
      </Beside>
    );
  return (
    <Beside key="form">
      <h1>{n > 1 ? `Keep your ${n} countries` : n ? `Keep ${countryName(mine[0])}` : 'Create account'}</h1>
      <form onSubmit={create} noValidate>
        <div>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            className="field"
            type="email"
            autoComplete="username"
            value={email}
            onChange={e => setEmail(e.target.value)}
            {...marks('email')}
          />
          {error('email')}
          {problem?.taken && (
            <div className="row left">
              <a className="link" href="#signin" onClick={() => (state.email = email.trim())}>
                Sign in
              </a>
              <a className="link" href="#reset" onClick={() => (state.email = email.trim())}>
                Reset the password
              </a>
            </div>
          )}
        </div>
        <div>
          <label htmlFor="pass">Password, at least 8 characters</label>
          <div className="secret">
            <input
              id="pass"
              className="field"
              type={shown ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              {...marks('pass')}
            />
            <button type="button" className="link" aria-controls="pass" onClick={() => setShown(!shown)}>
              {shown ? 'Hide' : 'Show'}
              <span className="sr-only"> password</span>
            </button>
          </div>
          {error('pass')}
        </div>
        <div>
          {error('form')}
          <button className="btn" disabled={busy}>
            Create account
          </button>
        </div>
      </form>
      <p className="other muted">
        Have an account?{' '}
        <a className="link" href="#signin">
          Sign in
        </a>
      </p>
    </Beside>
  );
}
