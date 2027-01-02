/* Looking something up in the account's own trips: names, places, people, notes, plans and the diary. */
import { nice, uniq } from './format';
import { planOf } from './planner/data';
import { textOf, written } from './planner/diary';
import { ahead, countryName, real, ideas, stopName } from './trips';
import type { Trip } from './types';

const PLAIN: Record<string, string> = { ł: 'l', ø: 'o', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ð: 'd', þ: 'th', ı: 'i' };
/** Without capitals and accents, so "malaga" finds Málaga. */
export const fold = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[łøđßæœðþı]/g, c => PLAIN[c]);

/** The part of a long text around the word. */
function around(text: string, word: string) {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= 110) return flat;
  // Folding may change the length, so the place is found letter by letter.
  let folded = '';
  const from: number[] = [];
  let i = 0;
  for (const c of flat) {
    const f = fold(c);
    for (let n = 0; n < f.length; n++) from.push(i);
    folded += f;
    i += c.length;
  }
  const at = from[folded.indexOf(word)] ?? 0;
  let start = Math.max(0, at - 40);
  if (start) start = flat.indexOf(' ', start) + 1 || start;
  if (start > at) start = at;
  const end = start + 110;
  return `${start ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

interface Line {
  /** What is looked through. */
  text: string;
  /** How it is shown under the name; the text itself when left out. */
  say?: (word: string) => string;
  /** Where it is, when not on the trip's first screen. */
  sub?: string;
}

function linesOf(t: Trip): Line[] {
  const plan = planOf(t);
  const long = (label: string, text: string, sub?: string): Line => ({
    text,
    say: word => `${label}: ${around(text, word)}`,
    sub,
  });
  return [
    { text: t.name, say: () => '' },
    ...t.stops.flatMap((s): Line[] => [
      { text: [s.city, s.area, countryName(s.country)].filter(Boolean).join(', ') },
      long(stopName(s), s.notes || ''),
    ]),
    ...(t.people || []).map((p): Line => ({ text: p, say: () => `With ${p}` })),
    long('Notes', t.notes || ''),
    { text: t.timing || '' },
    ...plan.items.map(x =>
      long('Plan', [x.title, x.area, x.notes].filter(Boolean).join(', '), x.day ? `day/${x.day}` : 'day'),
    ),
    ...plan.stays.map(x => long('Stay', uniq([x.name, x.place, x.notes]).filter(Boolean).join(', '), 'bookings')),
    ...plan.transport.map(x =>
      long(
        'Transport',
        [`${x.from_name} to ${x.to_name}`, x.number, x.code, x.notes].filter(Boolean).join(', '),
        'bookings',
      ),
    ),
    ...written(t).map(day => long(nice(day), textOf(t, day), 'diary')),
  ].filter(x => x.text);
}

export interface Found {
  trip: Trip;
  /** Why it was found, when its name does not say so. */
  why: string;
  href: string;
}

/** Trips and ideas with every word somewhere in them. Those with the words in their name come first. */
export function search(text: string): Found[] {
  const words = uniq(fold(text).split(/\s+/).filter(Boolean));
  if (!words.length) return [];
  const planned = real().filter(ahead);
  const all = [...planned, ...real().filter(t => !planned.includes(t)), ...ideas()];
  return all
    .flatMap(trip => {
      const lines = linesOf(trip).map(line => ({ line, folded: fold(line.text) }));
      // For each word the first line that has it: they go from the name to the diary.
      const hits = words.map(word => ({ word, hit: lines.find(x => x.folded.includes(word)) }));
      if (hits.some(x => !x.hit)) return [];
      const said = uniq(hits.map(({ word, hit }) => (hit!.line.say ? hit!.line.say(word) : hit!.line.text)));
      const sub = trip.idea ? undefined : hits.find(x => x.hit!.line.sub)?.hit!.line.sub;
      const named = hits.filter(x => x.hit === lines[0]).length;
      return [{ trip, why: said.filter(Boolean).join(' · '), href: `/trip/${trip.id}${sub ? `/${sub}` : ''}`, named }];
    })
    .sort((a, b) => b.named - a.named);
}
