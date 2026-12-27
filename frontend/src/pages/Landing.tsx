/* What a visitor without an account sees at "/". The pictures come from tests/shots.mjs, with made-up trips. */
import { ASKS } from './ConnectClaude';
import type { Page } from './types';

const Picture = ({ name, alt, eager }: { name: string; alt: string; eager?: boolean }) => (
  <picture className="shot">
    <source media="(max-width: 700px)" srcSet={`/landing/${name}-phone.webp`} width={780} height={1240} />
    <img src={`/landing/${name}.webp`} width={2320} height={1360} alt={alt} loading={eager ? 'eager' : 'lazy'} />
  </picture>
);

export function landingPage(): Page {
  return {
    top: (
      <div className="hero">
        <h1>Every trip you've taken, on one map</h1>
        <p className="lead">
          Mark the countries, cities and peaks you've been to. Then plan the next trip day by day.
        </p>
        <div className="row left">
          <a className="btn" href="#signup">
            Create a free account
          </a>
          <a className="link" href="#signin">
            Sign in
          </a>
        </div>
        <Picture name="map" alt="A dark world map with the visited countries and cities coloured in" eager />
      </div>
    ),
    body: (
      <div className="landing">
        <section>
          <h2>Remember where you've been</h2>
          <p>
            Trips at home count too, down to the region. Add who came along, what it cost and how you'd rate it, and see
            your countries, peaks and favourite places in one list.
          </p>
        </section>
        <section>
          <h2>Plan the next one day by day</h2>
          <p>
            Drag things to do between days and see the route on a map. Flights, trains, places to sleep and the weather
            sit on the day they belong to, and the price per person adds itself up.
          </p>
          <Picture name="plan" alt="A trip plan with days on the left and the route on a map" />
        </section>
        <section>
          <h2>Or tell Claude</h2>
          <p>Connect your account to Claude and it can read your trips and fill in the plan for you.</p>
          <ul className="asks">
            {ASKS.map(ask => (
              <li key={ask}>“{ask}”</li>
            ))}
          </ul>
          <a className="link" href="#claude">
            How to connect Claude
          </a>
        </section>
        <section className="last">
          <h2>Start with the last trip you remember</h2>
          <p>Other people can't see your trips. You can download them or delete your account at any time.</p>
          <a className="btn" href="#signup">
            Create a free account
          </a>
        </section>
      </div>
    ),
  };
}
