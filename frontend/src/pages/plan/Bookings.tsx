/* Where you sleep, places still being compared, transport and what it all costs. */
import { groups, rollups, sum } from 'd3-array';
import type { ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { MapsButton } from '../../components/MapsPanel';
import { downloadCalendar } from '../../lib/ics';
import { forRide, forStay } from '../../lib/maps';
import { brief, daysFrom, addDays, money, range } from '../../lib/format';
import {
  arrival,
  arrivalDay,
  beds,
  choose,
  exact,
  letters,
  nights,
  planOf,
  riding,
  setStatus,
  stayNights,
} from '../../lib/planner/data';
import { href, refresh, ui } from '../../lib/planner/screen';
import type { Stay, Transport, Trip } from '../../lib/types';
import { WAY } from './ways';

const price = (x: { price: number | null; currency: string }) => (x.price != null ? money(x.price, x.currency) : '');

function OutLink({ link }: { link: string }) {
  if (!link || !/^https?:\/\//i.test(link)) return null;
  return (
    <a className="link" href={link} target="_blank" rel="noopener noreferrer">
      Open the booking
    </a>
  );
}

function TicketFacts({ list }: { list: [string, string | null | false][] }) {
  const filled = list.filter(x => x[1]);
  if (!filled.length) return null;
  return (
    <dl className="ticket">
      {filled.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

interface TicketProps {
  id: string;
  icon: string;
  name: string;
  sub: string;
  cost: { price: number | null; currency: string };
  status: [text: string, good?: boolean];
  children: ReactNode;
}

function Ticket({ id, icon, name, sub, cost, status, children }: TicketProps) {
  const open = ui.open === id;
  return (
    <li id={`row-${id}`}>
      <button
        type="button"
        className="ticket-head"
        data-focus={id}
        aria-expanded={open}
        onClick={() => {
          ui.open = open ? null : id;
          ui.focus = id;
          refresh();
        }}
      >
        <span className="badge">
          <Icon name={icon} />
        </span>
        <span className="words">
          <b>{name}</b>
          <small>{sub}</small>
        </span>
        <span className="cost-side">
          <b>{price(cost)}</b>
          <small className={status[1] ? 'good' : ''}>{status[0]}</small>
        </span>
        <Icon name="down" />
      </button>
      {open && <div className="detail wide-detail">{children}</div>}
    </li>
  );
}

function StayTicket({ trip: t, stay: s }: { trip: Trip; stay: Stay }) {
  return (
    <Ticket
      id={`stay:${s.id}`}
      icon="stay"
      name={s.name}
      sub={[s.place !== s.name && s.place, range(s.check_in, s.check_out, true)].filter(Boolean).join(', ')}
      cost={s}
      status={s.status === 'booked' ? ['Booked', true] : ['Not booked yet']}
    >
      <TicketFacts
        list={[
          ['Check in', s.check_in_at && `From ${s.check_in_at}`],
          ['Free to cancel until', s.cancel_by && range(s.cancel_by, null, true)],
          ['Nights', String(daysFrom(s.check_in, s.check_out).length - 1)],
        ]}
      />
      {s.notes && <p className="text">{s.notes}</p>}
      <div className="row left">
        {s.status === 'chosen' && (
          <button
            type="button"
            className="pill"
            onClick={() => {
              setStatus(t, 'stay', s, 'booked');
              refresh();
            }}
          >
            I booked it
          </button>
        )}
        <MapsButton asked={forStay(s)} />
        <a className="pill" href={href(t, 'stay', s.id)}>
          Edit stay
        </a>
        <OutLink link={s.link} />
      </div>
    </Ticket>
  );
}

const STATUS: Record<Transport['status'], [string, boolean?]> = {
  booked: ['Booked', true],
  open: ['Not booked yet'],
  none: ['No booking needed'],
};

function RideTicket({ trip: t, ride: x }: { trip: Trip; ride: Transport }) {
  const times =
    x.leaves_at && x.arrives_at
      ? `${x.leaves_at} to ${x.arrives_at}${arrivalDay(x)}`
      : [x.leaves_at, arrival(x)].filter(Boolean).join(', ');
  return (
    <Ticket
      id={`transport:${x.id}`}
      icon={x.way}
      name={`${x.from_name} to ${x.to_name}`}
      sub={[brief(x.leaves_on), times].filter(Boolean).join(', ')}
      cost={x}
      status={STATUS[x.status]}
    >
      <TicketFacts
        list={[
          [WAY[x.way][1], x.number],
          ['Terminal or platform', x.terminal],
          ['Seat', x.seat],
          ['Baggage', x.baggage],
          ['Booking code', x.code],
        ]}
      />
      {x.notes && <p className="text">{x.notes}</p>}
      <div className="row left">
        {x.status === 'open' && (
          <button
            type="button"
            className="pill"
            onClick={() => {
              setStatus(t, 'transport', x, 'booked');
              refresh();
            }}
          >
            I booked it
          </button>
        )}
        <MapsButton asked={forRide(x)} />
        <a className="pill" href={href(t, 'transport', x.id)}>
          Edit transport
        </a>
        <OutLink link={x.link} />
      </div>
    </Ticket>
  );
}

/** The nights of the trip as one bar, each stretch in the same place a piece. */
function NightBar({ trip: t }: { trip: Trip }) {
  type Run = { id: string; from: string; to: string; bed?: Stay; ride?: Transport };
  const runs: Run[] = [];
  for (const n of nights(t)) {
    const bed = beds(t, n)[0];
    const ride = riding(t, n);
    const id = bed ? `s${bed.id}` : ride ? `t${ride.id}` : '';
    const last = runs.at(-1);
    if (last?.id === id) last.to = n;
    else runs.push({ id, from: n, to: n, bed, ride });
  }
  if (!runs.length) return null;
  const taken = planOf(t).stays.some(s => s.status !== 'option');
  return (
    <div className="nights">
      {runs.map(r => {
        const length = daysFrom(r.from, r.to).length;
        const to = r.bed
          ? href(t, 'stay', r.bed.id)
          : r.ride
            ? href(t, 'transport', r.ride.id)
            : href(t, 'stay', r.from);
        return (
          <a key={r.from} style={{ flexGrow: length }} className={r.id ? '' : taken ? 'lack' : 'none'} href={to}>
            <b>{r.bed ? r.bed.name : r.ride ? 'On the way' : 'No bed'}</b>
            <span>{`${range(r.from, r.to, true)}${length > 1 ? `, ${length} nights` : ''}`}</span>
          </a>
        );
      })}
    </div>
  );
}

function Compare({ trip: t }: { trip: Trip }) {
  const abc = letters(t);
  return groups([...abc.keys()], s => `${s.check_in}|${s.check_out}`).map(([k, list]) => {
    const [a, b] = k.split('|');
    const done = daysFrom(a, addDays(b, -1)).every(n => beds(t, n).length);
    return (
      <section key={k} className="tray">
        <h2 className="h3">{`${stayNights(a, b)}: ${done ? 'other places you saved' : 'pick one'}`}</h2>
        <p className="muted">Prices per person. The letters are on the map.</p>
        <ul className="options">
          {list.map(s => (
            <li key={s.id}>
              <span className="letter">{abc.get(s)}</span>
              <span className="words">
                <b>{s.name}</b>
                <small>{s.notes.split('\n')[0].slice(0, 80) || (s.place !== s.name ? s.place : '')}</small>
              </span>
              <span className="words cost-left">
                <b>{price(s) || 'No price'}</b>
                <small>{s.cancel_by ? `Free to cancel until ${range(s.cancel_by, null, true)}` : ''}</small>
              </span>
              <span className="row left">
                <button type="button" className="pill" aria-label={`Choose ${s.name}`} onClick={() => choose(t, s)}>
                  Choose
                </button>
                <a className="link" href={href(t, 'stay', s.id)} aria-label={`Edit ${s.name}`}>
                  Edit
                </a>
                <OutLink link={s.link} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    );
  });
}

export function Bookings({ trip: t }: { trip: Trip }) {
  const p = planOf(t);
  const taken = p.stays.filter(s => s.status !== 'option').sort((a, b) => a.check_in.localeCompare(b.check_in));
  const twice = nights(t).filter(n => beds(t, n).length > 1);
  const rides = [...p.transport].sort(
    (a, b) => a.leaves_on.localeCompare(b.leaves_on) || (a.leaves_at || '99').localeCompare(b.leaves_at || '99'),
  );
  const sums = rollups(
    [...taken, ...rides].filter(x => x.price != null),
    v => sum(v, x => +x.price!),
    x => x.currency,
  );
  const add = (to: 'stay' | 'transport', text: string) => (
    <a className="pill" href={href(t, to)}>
      <Icon name="plus" />
      {text}
    </a>
  );
  return (
    <>
      <section>
        <div className="row">
          <h2>Where you sleep</h2>
          {add('stay', 'Add a stay')}
        </div>
        <NightBar trip={t} />
        {twice.length > 0 && (
          <p className="bad">{`Two places to sleep on ${twice.map(d => range(d, null, true)).join(', ')}.`}</p>
        )}
        {taken.length > 0 && (
          <ul className="tickets">
            {taken.map(s => (
              <StayTicket key={s.id} trip={t} stay={s} />
            ))}
          </ul>
        )}
        {!p.stays.length && (
          <p className="muted">Add what you booked, or save a few places first and compare them on the map.</p>
        )}
      </section>
      <Compare trip={t} />
      <section>
        <div className="row">
          <h2>Getting around</h2>
          {add('transport', 'Add transport')}
        </div>
        {rides.length ? (
          <ul className="tickets">
            {rides.map(x => (
              <RideTicket key={x.id} trip={t} ride={x} />
            ))}
          </ul>
        ) : (
          <p className="muted">Flights, trains, buses and cars. They also show up in their day.</p>
        )}
      </section>
      {sums.length > 0 && (
        <p className="total">{`Stays and transport so far: ${sums.map(([c, n]) => money(n, c)).join(' and ')} per person`}</p>
      )}
      {exact(t.start) && (
        <section>
          <h2>In your calendar</h2>
          <p className="muted">
            A file with the trip, its transport and where you sleep, for Google, Apple or Outlook. Booking codes stay
            out. What you change here later does not get there by itself.
          </p>
          <button type="button" className="pill" style={{ marginTop: 14 }} onClick={() => downloadCalendar(t)}>
            <Icon name="calendar" />
            Add to calendar
          </button>
        </section>
      )}
    </>
  );
}
