import { authApi, rpc } from './api';
import { today } from './format';

/** Everything the account holds, as one JSON file made in the browser. */
export async function downloadTrips() {
  const [user, profile, trips, plans, home, lists, diary, calendar, links, deleted] = await Promise.all([
    authApi('/user'), // the email, when the account was made, and what Google sent
    ...['profile', 'data', 'plans', 'home', 'lists', 'diary', 'calendar', 'shares', 'deleted'].map(name =>
      rpc(`travel_${name}`),
    ),
  ]);
  const all = {
    exported: today(),
    account: { user, profile },
    trips,
    plans,
    home,
    lists,
    diary,
    calendar,
    links,
    deleted,
  };
  saveFile(new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' }), `travel-${today()}.json`);
}

/** Hands over a file made in the browser. The iPhone app opens its share sheet with it. */
export function saveFile(file: Blob, name: string) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
