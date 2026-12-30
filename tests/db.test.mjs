// The database: what each function does, and that nobody reaches anyone else's trips. node db.test.mjs
import assert from 'node:assert/strict';
import { database, rpc, sample, OWNER, OTHER } from './database.mjs';

const db = await database(), me = (f, a, c) => rpc(db, OWNER, f, a, c), them = (f, a) => rpc(db, OTHER, f, a), nobody = (f, a) => rpc(db, null, f, a);
const no = (p, why) => assert.rejects(p, why), ok = m => console.log('ok ', m);

assert.equal((await me('travel_data'))[0].name, 'from before accounts'); assert.equal((await me('travel_home')).name, 'Brno');
assert.deepEqual(await them('travel_data'), []); assert.equal(await them('travel_home'), null); ok('trips from before accounts belong to the owner');

const trip = (await me('travel_add_trip', { p: { name: 'Alps', start: '2027-07-01', end: '2027-07-04', people: ['Eva'], stops: [{ country: 'SI', city: 'Bled', lat: 46.37, lon: 14.11 }] } })).trip_id;
const stop = (await me('travel_data')).find(t => t.id === trip).stops[0].id;
const item = await me('travel_plan_save', { p_trip: trip, p_type: 'item', p: { title: 'Triglav', day: '2027-07-02', notes: 'secret note' } });
await me('travel_plan_save', { p_trip: trip, p_type: 'item', p: { title: 'Maybe later' } });
const stay = await me('travel_plan_save', { p_trip: trip, p_type: 'stay', p: { name: 'Hut', check_in: '2027-07-01', check_out: '2027-07-02', price: 900, link: 'https://example.com/hut', notes: 'door code' } });
await me('travel_plan_save', { p_trip: trip, p_type: 'stay', p: { name: 'Only an option', status: 'option', check_in: '2027-07-02', check_out: '2027-07-03' } });
const ride = await me('travel_plan_save', { p_trip: trip, p_type: 'transport', p: { way: 'train', from_name: 'Brno', to_name: 'Bled', leaves_on: '2027-07-01', code: 'ABC123', seat: '61', price: 500 } });
const todo = await me('travel_list_save', { p_id: null, p: { trip, list: 'todo', title: 'Buy insurance', due: '2027-06-20' } });
await me('travel_diary_save', { p_trip: trip, p_day: '2027-07-01', p_text: 'Rain.' });
const token = await me('travel_share', { p_trip: trip, p_on: true });

for (const [f, a] of [['travel_update_trip', { p_id: trip, p: { name: 'x' } }], ['travel_update_stop', { p_id: stop, p: { notes: 'x' } }], ['travel_add_stops', { p_trip: trip, p_stops: [{ country: 'SI' }] }],
  ['travel_save_trip', { p_id: trip, p: { name: 'x', stops: [] } }], ['travel_plan_save', { p_trip: trip, p_type: 'item', p: { title: 'x' } }], ['travel_plan_set_deleted', { p_type: 'stay', p_id: stay, p_deleted: true }],
  ['travel_list_save', { p_id: todo, p: { title: 'x' } }], ['travel_list_save', { p_id: null, p: { trip, list: 'todo', title: 'x' } }], ['travel_diary_save', { p_trip: trip, p_day: '2027-07-02', p_text: 'x' }], ['travel_share', { p_trip: trip, p_on: true }]]) await no(them(f, a), undefined, f);
await them('travel_set_deleted', { p_trips: [trip], p_stops: [stop], p_deleted: true }); await them('travel_plan_arrange', { p_trip: trip, p_day: '2027-07-03', p_keys: [`item:${item}`] });
await them('travel_plan_shift', { p_trip: trip, p_days: 3 }); await them('travel_list_set_deleted', { p_ids: [todo], p_deleted: true }); await them('travel_list_arrange', { p_ids: [todo] }); await them('travel_share', { p_trip: trip, p_on: false });
for (const f of ['travel_data', 'travel_plans', 'travel_lists', 'travel_diary']) assert.deepEqual(await them(f), [], f);
assert.deepEqual(await them('travel_shares'), {});
const mine = (await me('travel_data')).find(t => t.id === trip), plan = (await me('travel_plans')).find(p => p.trip === trip);
assert.equal(mine.name, 'Alps'); assert.equal(mine.stops.length, 1); assert.equal(plan.items.find(i => i.id === item).day, '2027-07-02'); assert.equal(plan.stays.length, 2);
assert.equal((await me('travel_lists')).length, 1); assert.equal((await me('travel_shares'))[trip], token); ok('another account sees nothing and changes nothing');

const { rows } = await db.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'travel%' order by 1`);
for (const { proname } of rows) assert.equal((await db.query(`select has_function_privilege('anon', oid, 'execute') x from pg_proc where proname = $1`, [proname])).rows[0].x, proname === 'travel_shared', proname);
await no(nobody('travel_data'), /permission denied/); ok(`without signing in only the shared link works (${rows.length} functions)`);
for (const [who, role] of [['anon', 'anon'], ['a user', 'authenticated']]) for (const t of ['trips', 'stops', 'home', 'plan_items', 'stays', 'transport', 'profiles', 'list_items', 'diary', 'shares', 'holidays', 'free_dates'])
  await no(db.transaction(async tx => { await tx.exec(`set local role ${role}`); await tx.query(role === 'anon' ? `select * from travel.${t}` : `truncate travel.${t}`); }), /permission denied/, who);
assert.equal((await db.query(`select count(*)::int n from pg_class where relnamespace = 'travel'::regnamespace and relkind = 'r' and not relrowsecurity`)).rows[0].n, 0); ok('every table is locked');

const seen = await nobody('travel_shared', { p_token: token }), text = JSON.stringify(seen);
assert.equal(seen.name, 'Alps'); assert.equal(seen.items.length, 1); assert.equal(seen.stays.length, 1); assert.equal(seen.transport.length, 1);
for (const hidden of ['ABC123', 'secret note', 'door code', 'example.com', '900', '500', 'Eva', 'insurance', 'Rain.', 'Maybe later', 'Only an option', '"61"', '"id"']) assert(!text.includes(hidden), hidden);
assert.equal(await me('travel_share', { p_trip: trip, p_on: true }), token); assert.equal(await nobody('travel_shared', { p_token: 'x'.repeat(64) }), null);
await me('travel_share', { p_trip: trip, p_on: false }); assert.equal(await nobody('travel_shared', { p_token: token }), null);
assert.notEqual(await me('travel_share', { p_trip: trip, p_on: true }), token); ok('a shared trip hides codes, prices, notes and people, and stops when turned off');

{ // field by field: what the Share panel promises. Something new here has to be written there too.
  const own = await me('travel_share', { p_trip: trip, p_on: true }), look = () => nobody('travel_shared', { p_token: own }), fields = x => Object.keys(x).sort().join(' ');
  const rental = await me('travel_plan_save', { p_trip: trip, p_type: 'transport', p: { way: 'car', from_name: 'Bled', to_name: 'Bohinj', leaves_on: '2027-07-02', number: 'Rental, 1AB 2345' } });
  await me('travel_plan_save', { p_trip: trip, p_type: 'transport', p: { id: ride, number: 'EC 151', terminal: 'Platform 9', baggage: 'Two bags' } });
  await me('travel_plan_arrange', { p_trip: trip, p_day: '2027-07-02', p_keys: [`transport:${rental}`, `item:${item}`] });
  const now = await look();
  assert.equal(fields(now), 'end items name start stays stops transport');
  assert.equal(fields(now.stops[0]), 'area arrived arrived_by city country kind lat left lon');
  assert.equal(fields(now.items[0]), 'area at day kind lat lon position title');
  assert.equal(fields(now.stays[0]), 'check_in check_out lat lon name place');
  assert.equal(fields(now.transport[0]), 'arrives_at arrives_on from_lat from_lon from_name leaves_at leaves_on number position to_lat to_lon to_name way');
  assert.deepEqual(now.transport.map(x => x.number), ['EC 151', '']); assert(now.transport[1].position < now.items[0].position);
  for (const hidden of ['1AB', 'Platform 9', 'Two bags']) assert(!JSON.stringify(now).includes(hidden), hidden);
  await me('travel_set_deleted', { p_trips: [trip], p_stops: [], p_deleted: true }); assert.equal(await look(), null);
  await me('travel_set_deleted', { p_trips: [trip], p_stops: [], p_deleted: false }); assert.equal((await look()).name, 'Alps');
  await me('travel_plan_set_deleted', { p_type: 'transport', p_id: rental, p_deleted: true }); assert.equal((await look()).transport.length, 1);
  ok('a shared trip shows the fields it promises and no other, in the order of the plan, and not while deleted');
}

await me('travel_update_trip', { p_id: trip, p: { verdict: 'yes', months: [9, 5, 5], length_days: 4 } });
assert.deepEqual((({ verdict, months, length_days }) => [verdict, months, length_days])((await me('travel_data')).find(t => t.id === trip)), ['yes', [5, 9], 4]);
await no(me('travel_update_trip', { p_id: trip, p: { months: [13] } })); await no(me('travel_update_trip', { p_id: trip, p: { verdict: 'maybe' } }));
await me('travel_update_trip', { p_id: trip, p: { verdict: null } }); ok('ideas: verdict, months, length');

for (const title of ['Passport', 'Charger', 'Socks']) await me('travel_list_save', { p_id: null, p: { list: 'packing', title } });
await me('travel_list_save', { p_id: null, p: { trip, list: 'packing', title: 'passport' } });
assert.equal((await me('travel_list_fill', { p_trip: trip })).length, 2); assert.equal((await me('travel_list_fill', { p_trip: trip })).length, 0); await no(them('travel_list_fill', { p_trip: 999 }).then(x => { if (!x.length) throw new Error('nothing'); }));
let packing = (await me('travel_lists')).filter(x => x.trip === trip && x.list === 'packing'); assert.deepEqual(packing.map(x => x.title), ['passport', 'Charger', 'Socks']);
await me('travel_list_arrange', { p_ids: packing.map(x => x.id).reverse() }); await me('travel_list_save', { p_id: packing[1].id, p: { done: true } });
packing = (await me('travel_lists')).filter(x => x.trip === trip && x.list === 'packing'); assert.deepEqual(packing.map(x => [x.title, x.done]), [['Socks', false], ['Charger', true], ['passport', false]]);
await me('travel_list_set_deleted', { p_ids: [packing[0].id], p_deleted: true }); assert.equal((await me('travel_lists')).filter(x => x.trip === trip && x.list === 'packing').length, 2); ok('lists: fill from my own, order, tick, delete');

await me('travel_diary_save', { p_trip: trip, p_day: '2027-07-01', p_text: 'Sun.' }); assert.deepEqual(await me('travel_diary'), [{ trip, day: '2027-07-01', text: 'Sun.' }]);
assert.equal(await me('travel_diary_save', { p_trip: trip, p_day: '2027-07-01', p_text: ' ' }), 'Sun.'); assert.deepEqual(await me('travel_diary'), []);
assert.deepEqual((await db.query(`select text, previous from travel.diary where trip_id = ${trip}`)).rows, [{ text: 'Sun.', previous: 'Rain.' }]);
assert.equal(await me('travel_diary_save', { p_trip: trip, p_day: '2027-07-01', p_text: 'Back.' }), null); assert.equal((await me('travel_diary'))[0].text, 'Back.'); ok('diary, with the text before kept');

const form = (await me('travel_data')).find(t => t.id === trip), known = form.stops.map(x => x.id); // the form is open while Claude adds a place
const [added] = await me('travel_add_stops', { p_trip: trip, p_stops: [{ country: 'AT' }] }), ids = async () => (await me('travel_data')).find(t => t.id === trip).stops.map(x => x.id);
await me('travel_save_trip', { p_id: trip, p: { name: 'Alps', known, stops: form.stops } }); assert.deepEqual(new Set(await ids()), new Set([...known, added]));
await me('travel_save_trip', { p_id: trip, p: { name: 'Alps', known: [...known, added], stops: form.stops } }); assert.deepEqual(await ids(), known); ok('a form removes only the places it knew about');

await no(me('travel_add_stops', { p_trip: trip, p_stops: Array(1001).fill({ country: 'SI' }) }), /too many/); assert.deepEqual(await ids(), known);
await no(me('travel_update_trip', { p_id: trip, p: { cost: '1e100' } })); await no(me('travel_update_trip', { p_id: trip, p: { cost: 'NaN' } }));
for (const t of ['trips', 'stops', 'plan_items', 'stays', 'transport', 'list_items', 'diary', 'holidays', 'free_dates']) assert.equal((await db.query(`select count(*)::int n from pg_trigger where tgrelid = 'travel.${t}'::regclass and tgname = 'not_too_many'`)).rows[0].n, 1, t); ok('one account cannot fill the database');
await no(me('travel_share', { p_trip: trip, p_on: true }, { client_id: 'claude' }), /Only you/); ok('an assistant cannot make a public link');

{ // the calendar: 25 September 2027 is a Saturday, 28 a Tuesday
  const cal = () => me('travel_calendar'), dates = async () => (await cal()).dates;
  assert.deepEqual(await cal(), { country: 'CZ', holidays: [], dates: [] });
  await me('travel_holidays_save', { p_days: [{ day: '2027-09-28', name: 'Statehood' }, { day: '2027-09-28', name: 'Statehood' }, { day: '2027-01-01', name: 'New Year' }] });
  const id = await me('travel_dates_save', { p_id: null, p: { start: '2027-09-25', end: '2027-09-28', note: ' Sea ' } });
  assert.deepEqual(await dates(), [{ id, start: '2027-09-25', end: '2027-09-28', off: ['2027-09-27'], note: 'Sea' }]);
  await me('travel_holidays_set_deleted', { p_days: ['2027-09-28'], p_deleted: true }); assert.deepEqual((await dates())[0].off, ['2027-09-27', '2027-09-28'], 'counted from the holidays there are now');
  await me('travel_holidays_save', { p_days: [{ day: '2027-09-28', name: 'Back' }] }); assert.deepEqual((await cal()).holidays, [{ day: '2027-01-01', name: 'New Year' }, { day: '2027-09-28', name: 'Back' }]);
  await me('travel_dates_save', { p_id: id, p: { off: [] } }); await me('travel_dates_save', { p_id: id, p: { note: 'Hills' } }); assert.deepEqual((await dates())[0], { id, start: '2027-09-25', end: '2027-09-28', off: [], note: 'Hills' });
  await me('travel_dates_save', { p_id: id, p: { end: '2027-09-29' } }); assert.deepEqual((await dates())[0].off, ['2027-09-27', '2027-09-29']);
  await no(me('travel_dates_save', { p_id: id, p: { off: ['2027-10-10'] } }), /one of the dates/); await no(me('travel_dates_save', { p_id: null, p: { start: '2027-09-25', end: '2027-09-20' } })); await no(me('travel_dates_save', { p_id: null, p: { start: '2027-01-01', end: '2027-12-31' } }));
  await no(them('travel_dates_save', { p_id: id, p: { note: 'x' } }), /no best dates/); await them('travel_dates_set_deleted', { p_ids: [id], p_deleted: true }); await them('travel_holidays_set_deleted', { p_days: ['2027-09-28'], p_deleted: true });
  await them('travel_holidays_save', { p_days: [{ day: '2027-09-28', name: 'Theirs' }] }); await them('travel_set_country', { p_country: 'de' });
  assert.deepEqual(await them('travel_calendar'), { country: 'DE', holidays: [{ day: '2027-09-28', name: 'Theirs' }], dates: [] });
  assert.equal((await cal()).holidays[1].name, 'Back'); assert.equal((await dates()).length, 1); assert.equal((await cal()).country, 'CZ');
  await me('travel_dates_set_deleted', { p_ids: [id], p_deleted: true }); assert.deepEqual(await dates(), []); await me('travel_dates_set_deleted', { p_ids: [id], p_deleted: false }); assert.equal((await dates()).length, 1);
  await no(me('travel_set_country', { p_country: 'Czechia' })); ok('the calendar: holidays, days off, and nobody else reaches it');
}

{ // erased 30 days after deleting, not before
  const age = (t, days) => db.query(`update travel.${t} set deleted_at = now() - interval '${days} days' where deleted_at is not null`), left = async t => (await db.query(`select count(*)::int n from travel.${t} where deleted_at is not null`)).rows[0].n;
  const { trip_id: gone } = await me('travel_add_trip', { p: { name: 'Wrong one', stops: [{ country: 'FR' }] } }); await me('travel_set_deleted', { p_trips: [gone], p_stops: [], p_deleted: true });
  await me('travel_holidays_set_deleted', { p_days: ['2027-01-01'], p_deleted: true });
  const mine = await me('travel_deleted'); assert(mine.trips.some(t => t.name === 'Wrong one')); assert.equal(mine.holidays[0].name, 'New Year'); assert(mine.diary.some(d => d.previous === 'Sun.')); assert(!JSON.stringify(mine).includes('user_id'));
  assert(Object.values(await them('travel_deleted')).every(x => !x.length)); await no(nobody('travel_deleted'), /permission denied/);
  for (const t of ['trips', 'holidays']) await age(t, 29); await db.query('select travel.erase_deleted()'); assert.equal(await left('trips'), 1); assert.equal(await left('holidays'), 1);
  const before = (await me('travel_data')).length, tables = ['trips', 'stops', 'plan_items', 'stays', 'transport', 'list_items', 'diary', 'holidays', 'free_dates'];
  for (const t of tables) await age(t, 31); await db.query(`update travel.diary set updated_at = now() - interval '31 days'`); await db.query('select travel.erase_deleted()');
  for (const t of tables) assert.equal(await left(t), 0, t);
  assert.equal((await me('travel_data')).length, before); assert.equal((await db.query(`select count(*)::int n from travel.stops where trip_id = ${gone}`)).rows[0].n, 0);
  assert.equal((await me('travel_diary'))[0].text, 'Back.'); assert((await me('travel_deleted')).diary.every(d => !d.previous));
  await no(db.transaction(async tx => { await tx.exec('set local role authenticated'); await tx.query('select travel.erase_deleted()'); }), /permission denied/); ok('deleted things can be downloaded for 30 days, then are gone, and nothing else is');
}

await me('travel_set_profile', { p: { name: 'Eva', currency: 'EUR' } }); await me('travel_set_profile', { p: { name: 'Eva N' } }); assert.deepEqual(await me('travel_profile'), { name: 'Eva N', currency: 'EUR' });
assert.deepEqual(await them('travel_profile'), { name: '', currency: 'CZK' }); await no(me('travel_set_profile', { p: { currency: 'euro' } }));
await them('travel_set_home', { p: { name: 'Oslo', country: 'no', lat: 59.9, lon: 10.7 } }); await them('travel_set_home', { p: null }); assert.equal((await me('travel_home')).name, 'Brno'); ok('profile and home are separate');

await no(them('travel_delete_account', { p_confirm: 'wrong@b.c' }), /email/); await no(rpc(db, OTHER, 'travel_delete_account', { p_confirm: OTHER.email }, { client_id: 'claude' }), /Only you/);
await them('travel_add_trip', { p: { name: 'Gone soon' } }); await them('travel_delete_account', { p_confirm: 'Other@b.c' });
assert.equal((await db.query('select count(*)::int n from auth.users')).rows[0].n, 1); assert.equal((await db.query(`select count(*)::int n from travel.trips where name = 'Gone soon'`)).rows[0].n, 0);
assert((await me('travel_data')).length >= 2); ok('deleting an account removes only its own data, and never through an assistant');

await sample(db); const all = await me('travel_data'); assert(all.length > 10); assert(all.find(t => t.id === 130)); assert((await me('travel_plans')).find(p => p.trip === 130)); ok(`sample trips load (${all.length})`);
console.log('ALL PASSED');
