/* "Share" on a trip: a small panel that turns its public link on and off. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { linkOf, loadLinks, setSharing, shareSignal, tokenOf } from '../lib/share';
import type { Trip } from '../lib/types';
import { Icon } from './Icon';

/** Phones have their own sheet for sending things. */
const sends = () => !!navigator.share && matchMedia('(pointer: coarse)').matches;

export function ShareButton({ trip }: { trip: Trip }) {
  shareSignal.use();
  const token = tokenOf(trip.id);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ended, setEnded] = useState(false);
  const [copied, setCopied] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Pressing the button closes an open panel by itself, before the click arrives.
  const wasOpen = useRef(false);

  const load = () => {
    setError('');
    loadLinks().catch((e: Error) => setError(`Can't tell whether the link is on: ${e.message}`));
  };
  useEffect(() => {
    if (tokenOf(trip.id) === undefined) void loadLinks().catch(() => {}); // asked again when the panel opens
  }, [trip.id]);

  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const b = button.current!.getBoundingClientRect();
    const p = panel.current;
    p.style.left = `${Math.max(12, Math.min(b.left, innerWidth - p.offsetWidth - 12))}px`;
    p.style.top = `${Math.max(12, Math.min(b.bottom + 6, innerHeight - p.offsetHeight - 12))}px`;
  });

  function toggle() {
    const p = panel.current!;
    const was = wasOpen.current || p.matches(':popover-open');
    wasOpen.current = false;
    if (was) return p.hidePopover();
    setEnded(false);
    setCopied(false);
    load();
    p.showPopover();
    p.focus();
  }
  async function turn(on: boolean) {
    setBusy(true);
    setError('');
    try {
      await setSharing(trip.id, on);
      setEnded(!on);
      setCopied(false);
    } catch (e) {
      setError(`Not turned ${on ? 'on' : 'off'}: ${(e as Error).message}`);
    }
    setBusy(false);
    panel.current?.focus(); // the button pressed is gone
  }
  const url = token ? linkOf(token) : '';
  async function copy() {
    setError('');
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy. Select the link and copy it yourself.');
    }
  }
  const send = () =>
    navigator.share({ title: trip.name, url }).catch((e: Error) => {
      if (e.name !== 'AbortError') setError('Could not open the share sheet. Copy the link instead.');
    });
  const copyButton = (look: string) => (
    <button type="button" className={look} onClick={() => void copy()}>
      {copied ? 'Copied' : 'Copy the link'}
    </button>
  );

  return (
    <span className="sharing">
      <button
        type="button"
        className="pill"
        aria-haspopup="dialog"
        ref={button}
        onPointerDown={() => {
          wasOpen.current = panel.current!.matches(':popover-open');
        }}
        onClick={toggle}
      >
        <Icon name="share" />
        {token ? 'Shared' : 'Share'}
      </button>
      <div
        className="share-panel"
        popover="auto"
        role="dialog"
        aria-label="Share this trip"
        tabIndex={-1}
        ref={panel}
        onToggle={e => setOpen(e.newState === 'open')}
      >
        <h2>{token ? 'The link is on' : 'Share this trip'}</h2>
        <p>
          {ended
            ? 'The old link no longer works. Turning it on again makes a new one.'
            : token
              ? 'Anyone who has it sees the trip as it is now.'
              : 'Anyone with the link sees the trip as it is now, without an account. They cannot change it.'}
        </p>
        {token && (
          <>
            <code className="share-link">{url}</code>
            <div className="row left">
              {sends() ? (
                <>
                  <button type="button" className="btn" onClick={() => void send()}>
                    Send the link
                  </button>
                  {copyButton('pill')}
                </>
              ) : (
                copyButton('btn')
              )}
              <a className="link" href={url} target="_blank" rel="noreferrer">
                See it as they do
              </a>
            </div>
          </>
        )}
        <dl>
          <dt>They see</dt>
          <dd>
            The name, dates, places and times, where you sleep, flight and train numbers. All as you wrote it, and at
            its exact spot on the map.
          </dd>
          <dt>They don't see</dt>
          <dd>Notes, prices, booking codes, seats, people, lists, the diary, and what has no day yet.</dd>
        </dl>
        <p className="bad" role="alert">
          {error}
        </p>
        <div className="row left">
          {token ? (
            <button type="button" className="link danger" disabled={busy} onClick={() => void turn(false)}>
              Turn off this link for good
            </button>
          ) : token === null ? (
            <button type="button" className="btn" disabled={busy} onClick={() => void turn(true)}>
              Turn on the link
            </button>
          ) : error ? (
            <button type="button" className="pill" onClick={load}>
              Try again
            </button>
          ) : (
            <p className="muted">Checking the link…</p>
          )}
        </div>
      </div>
    </span>
  );
}
