/* /oauth/consent?authorization_id=...: whether an app such as Claude may use this account. */
import { useEffect, useState } from 'react';
import { authApi, HttpError, SignedOut, signedIn } from '../lib/api';
import { SignInForm } from './SignIn';

interface Authorization {
  authorization_id?: string;
  redirect_url?: string;
  redirect_uri?: string;
  scope?: string;
  client?: { name?: string; client_name?: string };
}

const path = (id: string) => `/oauth/authorizations/${encodeURIComponent(id)}`;

export function ConsentPage() {
  const id = new URLSearchParams(location.search).get('authorization_id');
  const [signIn, setSignIn] = useState(() => !signedIn());
  const [details, setDetails] = useState<Authorization | null>(null);
  const [error, setError] = useState('');
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);

  async function open() {
    setSignIn(false);
    setAgain(false);
    setError('');
    try {
      const answer = await authApi<Authorization>(path(id!));
      // Already allowed before: go straight back.
      if (!answer.authorization_id && answer.redirect_url) return leave(answer.redirect_url);
      setDetails(answer);
    } catch (e) {
      if (e instanceof SignedOut) return setSignIn(true);
      const expired = e instanceof HttpError && [400, 404, 410].includes(e.status);
      setAgain(!expired);
      setError(
        expired
          ? 'This connection request has expired or was already answered. Start connecting again from the app.'
          : `Could not load the connection request: ${(e as Error).message}`,
      );
    }
  }
  useEffect(() => {
    if (id && signedIn()) void open();
  }, []);

  /** Only back to a web address or an app, never a script. */
  function leave(url: string) {
    if (/^(javascript|data|blob|vbscript):/i.test(url.trim())) throw new Error('that return address is not allowed');
    location.assign(url);
  }
  async function answer(action: 'approve' | 'deny') {
    setBusy(true);
    try {
      const result = await authApi<Authorization>(`${path(id!)}/consent`, 'POST', { action });
      if (!result?.redirect_url) throw new Error('no redirect in the answer');
      leave(result.redirect_url);
    } catch (e) {
      setError(`Could not save your answer: ${(e as Error).message}`);
      setBusy(false);
    }
  }

  return (
    <main id="main" className="consent">
      <div className="wide" id="top">
        <div className="narrow">
          <h1>Connect your trips</h1>
          {!id ? (
            <p className="lead">Nothing to approve here. This page opens when an app such as Claude asks to connect.</p>
          ) : signIn ? (
            <>
              <p className="lead">Sign in to let an app use your trips.</p>
              <SignInForm onDone={open} />
            </>
          ) : details ? (
            <>
              <p className="lead">An app wants to use your trips.</p>
              <dl className="facts">
                <dt>App</dt>
                <dd>{details.client?.name || details.client?.client_name || '(unnamed app)'}</dd>
                <dt>Returns to</dt>
                <dd>{details.redirect_uri}</dd>
                <dt>Access</dt>
                <dd>{details.scope || 'basic'}</dd>
              </dl>
              <p className="text">
                It can read, add and change your trips, plans, lists and diary. It cannot delete your account.
              </p>
              <p className="text">
                Allow it only if you started this yourself. Anyone can pick an app name, so check the address it returns
                to: for Claude it starts with https://claude.ai or, for Claude Code, http://localhost.
              </p>
              <div className="row left" style={{ marginTop: 28 }}>
                <button type="button" className="btn" disabled={busy} onClick={() => void answer('approve')}>
                  Allow
                </button>
                <button type="button" className="pill" disabled={busy} onClick={() => void answer('deny')}>
                  Deny
                </button>
              </div>
            </>
          ) : (
            !error && <p className="lead">Loading the request…</p>
          )}
          <p className="bad" role="alert" style={{ marginTop: 14 }}>
            {error}
          </p>
          {again && (
            <button type="button" className="pill" onClick={() => void open()}>
              Try again
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
