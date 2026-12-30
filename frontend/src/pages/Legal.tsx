/* The privacy page and the terms, for everyone. Every sentence here is a promise: when the code changes what is
   stored or who is asked, change it here too, with the date. */
import type { ReactNode } from 'react';
import type { Page } from './types';

const UPDATED = '30 December 2026';

const Contact = () => (
  <p>
    Write to <a href="mailto:me@ondrejkutil.com">me@ondrejkutil.com</a>, or open an issue on{' '}
    <a href="https://github.com/OndrejKutil/travel_tracker">GitHub</a>. Issues are public, so leave out anything
    private.
  </p>
);

function legal(title: string, notice: string, sections: [title: string, text: ReactNode][], other: ReactNode): Page {
  return {
    top: (
      <div className="legal">
        <h1>{title}</h1>
        <p className="muted">Last updated: {UPDATED}</p>
        <p className="notice-box">{notice}</p>
      </div>
    ),
    body: (
      <div className="legal">
        {sections.map(([name, text], i) => (
          <section key={name}>
            <h2>
              {i + 1}. {name}
            </h2>
            {text}
          </section>
        ))}
        <p className="other-page">{other}</p>
      </div>
    ),
  };
}

export const privacyPage = () =>
  legal(
    'Privacy',
    'Travel is a personal student project, free and provided as it is. It has no ads and does not track you.',
    [
      [
        'What is stored',
        <>
          <ul>
            <li>
              <b>Your account:</b> your email and password. The sign-in service, Supabase, keeps the password only in a
              scrambled form. Your name and currency, if you set them. If you sign in with Google, also the name and the
              address of the picture that Google sends.
            </li>
            <li>
              <b>Your trips and ideas:</b> places, dates, notes, costs, ratings and the names of people you add.
            </li>
            <li>
              <b>Your plans:</b> days, stays and transport, with prices, links and booking codes if you write them down.
              Lists and the diary too.
            </li>
            <li>
              <b>Your calendar:</b> public holidays, the best dates to go away with their days off and notes, and the
              country whose holidays you use.
            </li>
            <li>
              <b>Your home,</b> if you mark it on the map.
            </li>
          </ul>
          <p>Supabase also keeps technical records of sign-ins, such as the time, the IP address and the browser.</p>
        </>,
      ],
      [
        'What it is used for',
        <p>
          To sign you in and to show you your trips, nothing else. Your data is not sold or used for ads. The only
          emails are about your account, such as a link to reset the password.
        </p>,
      ],
      [
        'Who else receives something',
        <>
          <ul>
            <li>
              <b>Supabase</b> holds the accounts and the database.
            </li>
            <li>
              <b>Render</b> hosts the page and the server, so your requests pass through it.
            </li>
            <li>
              <b>Google,</b> only if you sign in with it, learns that you use this page. It does not get your trips.
            </li>
            <li>
              <b>OpenFreeMap</b> sends the map and <b>Amazon</b> its hills. They see which part of the map you look at.
            </li>
            <li>
              <b>Photon by komoot</b> gets what you type into the place search, with a rough area to look near. When you
              select a spot on the map, it may get that spot.
            </li>
            <li>
              <b>Open-Meteo</b> gives the weather. The server asks it with a rounded location and, for past trips, the
              dates.
            </li>
            <li>
              <b>OpenStreetMap</b> gives the height of a peak. The server asks only for that peak.
            </li>
            <li>
              <b>Nager.Date</b> gives the public holidays when you press the button that loads them. The server asks it
              with the country and the year.
            </li>
          </ul>
          <p>
            Your browser asks the map services and Photon directly, so they also see your IP address. Open-Meteo,
            OpenStreetMap and Nager.Date are asked by the server and do not learn who you are.
          </p>
        </>,
      ],
      [
        'Claude and other connected apps',
        <p>
          Nothing goes to Claude unless you connect it yourself. Then it can read, add, change and delete your trips,
          plans, lists, diary and calendar, and what it reads goes to Anthropic, the company behind it. It cannot delete
          your account or make a public link. To stop, remove the connector in Claude. The same goes for any other app
          you allow.
        </p>,
      ],
      [
        'Sharing a trip',
        <>
          <p>
            Trips are not shared until you turn on a link. Anyone who has the link can open it and pass it on. They see
            the name, dates and places, each day with its times, where you sleep, and transport with flight and train
            numbers. They do not see notes, prices, booking codes, seats, people, lists or the diary.
          </p>
          <p>
            The page asks search engines not to list it. Once you turn the link off, it no longer works, and a new one
            is different.
          </p>
        </>,
      ],
      [
        'What stays in your browser',
        <p>
          This app sets no cookies and has no analytics. The browser's storage holds what keeps you signed in, a copy of
          your trips, plans, lists, diary, calendar and home so that they open quickly and without a connection, changes
          that are not saved yet, the page itself, which maps app you use, and whether you last looked at trips abroad
          or at home. The iPhone app gives its widgets and reminders a copy of your next trips, which stays on the
          phone. Signing out removes everything about your trips, so sign out on a computer that others use.
        </p>,
      ],
      [
        'Security',
        <p>
          The connection is encrypted, and the database lets each account reach only its own trips. Whoever runs this
          project can technically open the database. No service is perfectly safe, so do not keep passwords, card
          numbers or passport numbers here.
        </p>,
      ],
      [
        'Your data, and deleting it',
        <>
          <p>
            You can change everything in the app. To get a copy, open your profile and press Download next to “Your
            data”: one file with your trips, ideas, plans, home, lists, diary and calendar.
          </p>
          <p>
            When you delete a trip, a part of it or something in the calendar, it disappears from the app but stays in
            the database, marked as deleted, so that Undo can bring it back. The last earlier version of a diary day is
            kept the same way. Nothing clears these out by itself.
          </p>
          <p>
            Deleting your account, at the bottom of your profile, removes all of it from the database at once, with
            everything you deleted before and all shared links. It cannot be undone. Supabase and Render may keep their
            own logs or backups for longer.
          </p>
          <p>If you cannot get into your account, write to me and ask.</p>
        </>,
      ],
      ['Changes', <p>When this page changes, so does the date at the top.</p>],
      ['Contact', <Contact />],
    ],
    <a href="/terms">See also the terms</a>,
  );

export const termsPage = () =>
  legal(
    'Terms',
    'Travel is a personal student project, free and provided as it is. Keep a copy of anything you cannot afford to lose.',
    [
      ['Accepting the terms', <p>By creating an account or using the app you accept these terms.</p>],
      [
        'What this app is',
        <p>
          A place to remember trips and plan new ones, run by one person and not a company. It can be slow, change, stop
          working or end.
        </p>,
      ],
      [
        'Your part',
        <ul>
          <li>Use an email you can open: a forgotten password can only be reset through it.</li>
          <li>Keep your password to yourself.</li>
          <li>What you write is yours, and you are responsible for it, also when you write about other people.</li>
          <li>You decide who gets the link to a shared trip.</li>
          <li>Do not use the app for anything illegal, break into it, overload it or try to reach other accounts.</li>
        </ul>,
      ],
      [
        'Check what matters',
        <p>
          Maps, places, heights and weather come from other services and can be wrong or old. Check times, prices and
          bookings with whoever sold them, and do not rely on this app for finding your way or for safety in the
          mountains.
        </p>,
      ],
      [
        'No warranty',
        <p>The app is provided as it is, without any promise that it works, is correct or keeps your data.</p>,
      ],
      [
        'Limits of liability',
        <p>
          As far as the law allows, I am not liable for damage from using the app or not being able to use it, such as
          lost data, a missed train or extra costs. Rights the law gives you stay yours.
        </p>,
      ],
      [
        'Ending',
        <p>
          You can delete your account in your profile at any time. I may close an account that breaks these terms or
          endangers the app or other people.
        </p>,
      ],
      [
        'Changes',
        <p>
          These terms can change, and the date at the top changes with them. If you keep using the app, you accept the
          new ones.
        </p>,
      ],
      ['Contact', <Contact />],
    ],
    <a href="/privacy">See also the privacy page</a>,
  );
