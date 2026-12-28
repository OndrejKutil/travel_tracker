/* Only in the iPhone app: its settings in the profile. */
import { useState } from 'react';
import { load, savedCopy } from '../lib/app';
import { openPhoneSettings, phone, remind, REMINDERS, reminds, setLock, type Reminder } from '../lib/phone';
import { usePage } from '../lib/store';
import { Row } from '../pages/Profile';

const Switch = ({ on, name, set }: { on: boolean; name: string; set: (on: boolean) => void }) => (
  <button type="button" role="switch" className="switch" aria-checked={on} aria-label={name} onClick={() => set(!on)} />
);

function CopyRow() {
  const [busy, setBusy] = useState(false);
  const at = savedCopy()?.at;
  const old = at && new Date(at).toDateString() !== new Date().toDateString();
  const when =
    at &&
    new Date(at).toLocaleString('en-GB', {
      ...(old && { day: 'numeric', month: 'short' }),
      hour: '2-digit',
      minute: '2-digit',
    });
  return (
    <Row icon="phone" name="Saved on this phone" value={when ? `Everything, updated ${when}` : ''}>
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void load().finally(() => setBusy(false));
        }}
      >
        Update
      </button>
    </Row>
  );
}

export function PhoneSettings() {
  usePage();
  const { info } = phone;
  if (!info) return null;
  const lock = `Lock with ${info.face || 'your code'}`;
  return (
    <>
      <section>
        <h2>App</h2>
        <ul>
          <Row icon="face" name={lock} value="After 5 minutes away">
            <Switch on={info.lock} name={lock} set={on => void setLock(on)} />
          </Row>
          <CopyRow />
        </ul>
      </section>
      <section>
        <h2>Reminders</h2>
        {info.notes === 'no' ? (
          <ul>
            <Row icon="calendar" name="Turned off" value="Allow notifications for Travel in the phone's settings">
              <button type="button" className="link" onClick={openPhoneSettings}>
                Open settings
              </button>
            </Row>
          </ul>
        ) : (
          <ul>
            {(Object.keys(REMINDERS) as Reminder[]).map(k => {
              const [icon, name, value] = REMINDERS[k];
              return (
                <Row key={k} icon={icon} name={name} value={value}>
                  <Switch on={reminds(k)} name={name} set={on => remind(k, on)} />
                </Row>
              );
            })}
          </ul>
        )}
        <p className="muted version">{`Version ${info.version}`}</p>
      </section>
    </>
  );
}
