/* "Send it again" for the confirmation mail. Supabase sends at most one a minute. */
import { useEffect, useState } from 'react';
import { resendConfirmation } from '../lib/api';

const WAIT = 60;

export function ResendButton({ email, justSent = false }: { email: string; justSent?: boolean }) {
  const [left, setLeft] = useState(justSent ? WAIT : 0);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!left) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  async function send() {
    setNote('');
    setLeft(WAIT);
    try {
      await resendConfirmation(email);
      setNote('Sent again.');
    } catch {
      setNote('Not sent. Wait a minute and try again.');
    }
  }
  return (
    <div>
      <button type="button" className="pill" disabled={!!left} onClick={send}>
        {left ? `Send it again in ${left} s` : 'Send the email again'}
      </button>
      <p className="muted" role="status">
        {note}
      </p>
    </div>
  );
}
