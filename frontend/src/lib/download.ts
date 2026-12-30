import { rpc } from './api';
import { today } from './format';

/** Everything the account holds, as one JSON file made in the browser. */
export async function downloadTrips() {
  const [trips, plans, home, lists, diary, calendar] = await Promise.all(
    ['travel_data', 'travel_plans', 'travel_home', 'travel_lists', 'travel_diary', 'travel_calendar'].map(name =>
      rpc(name),
    ),
  );
  const file = new Blob([JSON.stringify({ exported: today(), trips, plans, home, lists, diary, calendar }, null, 2)], {
    type: 'application/json',
  });
  const link = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(file),
    download: `travel-${today()}.json`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
