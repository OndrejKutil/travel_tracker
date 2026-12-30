/* How to connect Claude: open to everyone at #claude, and linked from the profile.
   The steps follow https://support.claude.com/en/articles/11175166 (checked December 2026). */
import { useState } from 'react';
import { signedIn } from '../lib/api';
import { CONFIG } from '../lib/config';
import { toast } from '../lib/toast';
import type { Page } from './types';

export const ASKS = [
  'Which countries have I been to since 2023?',
  'Add last weekend: two days in Vienna with Anna, about 3,000 CZK.',
  'Plan four days in Lisbon in May, with one day by the sea.',
];

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      toast('Could not copy. Select the text and copy it yourself.');
    }
  }
  return (
    <div className="address">
      <code>{text}</code>
      <button type="button" className="pill" onClick={() => void copy()}>
        {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

const Out = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

export function connectClaudePage(): Page {
  const address = `${CONFIG.apiUrl || location.origin}/mcp`;
  return {
    top: (
      <div>
        <h1>Connect Claude</h1>
        <p className="lead">Ask about your trips in Claude, and let it add places and fill in plans.</p>
      </div>
    ),
    body: (
      <div className="guide">
        <section>
          <h2>In the Claude app or on claude.ai</h2>
          <ol className="steps">
            {!signedIn() && (
              <li>
                <a href="/signup">Create an account</a> here first, or <a href="/signin">sign in</a>.
              </li>
            )}
            <li>
              On a computer, open <Out href="https://claude.ai/customize/connectors">Connectors in Claude</Out>.
            </li>
            <li>Press “+ Add”, then “Add custom connector”.</li>
            <li>
              Paste this address and press “Continue”.
              <Copy text={address} />
            </li>
            <li>Name it Travel, leave the sign-in method on “OAuth” and press “Add”.</li>
            <li>A page of this app opens. Sign in if it asks, then press “Allow”.</li>
          </ol>
          <p>
            It then works in Claude on your phone too. If Claude doesn't use it in a chat, press “+” under the message,
            then “Connectors”, and switch Travel on. Claude's free plan allows one custom connector.
          </p>
        </section>
        <section className="things">
          <h2>Things to ask</h2>
          <ul>
            {ASKS.map(ask => (
              <li key={ask} className="said">
                {ask}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>In Claude Code</h2>
          <Copy text={`claude mcp add --transport http travel ${address}`} />
          <p>Then type /mcp in Claude Code, pick travel and sign in.</p>
        </section>
        <section>
          <h2>What Claude can do</h2>
          <p>
            It sees and changes the trips, plans, lists, diary and calendar of your account only. Trips and places it
            deletes can be brought back. It can't change your password or delete your account.
          </p>
          <p>
            To disconnect, open <Out href="https://claude.ai/customize/connectors/yours">your connectors</Out>, then the
            menu next to Travel, and press “Remove”.
          </p>
        </section>
      </div>
    ),
  };
}
