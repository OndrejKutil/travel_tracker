// A throwaway Postgres (PGlite, in memory) with the real migrations and just enough of Supabase around them.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = new URL('../supabase/migrations/', import.meta.url);
export const OWNER = { id: '00000000-0000-4000-8000-000000000001', email: 'a@b.c' };
export const OTHER = { id: '00000000-0000-4000-8000-000000000002', email: 'other@b.c' };

export async function database() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    alter default privileges in schema public grant all on functions to anon, authenticated;
    insert into auth.users values ('${OWNER.id}', '${OWNER.email}'), ('${OTHER.id}', '${OTHER.email}');`);
  const files = readdirSync(DIR).filter(f => f.endsWith('.sql')).sort();
  await db.exec(readFileSync(new URL(files[0], DIR), 'utf8'));
  await db.exec(`insert into private.settings values ('owner_user_id', '${OWNER.id}');
    insert into travel.trips (name) values ('from before accounts'); insert into travel.home (name, country, lat, lon) values ('Brno', 'CZ', 49.195, 16.608);`);
  for (const f of files.slice(1)) await db.exec(readFileSync(new URL(f, DIR), 'utf8'));
  return db;
}

// Calls a function the way Supabase's API does: as that user, arguments by name.
export async function rpc(db, user, name, args = {}, claims = {}) {
  return db.transaction(async tx => {
    const { rows: [f] } = await tx.query(
      `select proretset, prorettype::regtype::text ret, proargnames names, array(select t::regtype::text from unnest(proargtypes) t) types
       from pg_proc where pronamespace = 'public'::regnamespace and proname = $1`, [name]);
    if (!f) throw new Error(`no function ${name}`);
    const keys = Object.keys(args), type = k => f.types[(f.names || []).indexOf(k)];
    for (const k of keys) if (!type(k)) throw new Error(`${name} has no argument ${k}`);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [user ? JSON.stringify({ sub: user.id, email: user.email, ...claims }) : '']);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    const { rows } = await tx.query(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}::${type(k)}`).join(', ')}) as out`,
      keys.map(k => args[k] === null || args[k] === undefined ? null : type(k) === 'jsonb' ? JSON.stringify(args[k]) : args[k]));
    const out = rows[0]?.out;
    return f.ret === 'void' ? null : f.ret === 'bigint' && out != null ? Number(out) : out ?? null;
  });
}

// The made-up trips the page is tested with. Ids stay the same as in the file.
export async function sample(db) {
  const { trips, plans, home } = JSON.parse(readFileSync(new URL('sample.json', import.meta.url), 'utf8'));
  await db.exec(`delete from travel.trips; delete from travel.home;`);
  await rpc(db, OWNER, 'travel_set_home', { p: home });
  for (const t of trips) {
    const { trip_id } = await rpc(db, OWNER, 'travel_add_trip', { p: { ...t, stops: t.stops.map(({ id, ...s }) => s) } });
    await db.query('alter table travel.stops drop constraint if exists stops_trip_id_fkey');
    await db.query('update travel.trips set id = default where false');
    await db.exec(`alter table travel.trips alter column id drop identity if exists; update travel.trips set id = ${-t.id} where id = ${trip_id}; update travel.stops set trip_id = ${-t.id} where trip_id = ${trip_id};
      alter table travel.trips alter column id add generated always as identity (start with ${100000 + t.id});`);
  }
  await db.exec(`alter table travel.trips alter column id drop identity; update travel.trips set id = -id; update travel.stops set trip_id = -trip_id;
    alter table travel.trips alter column id add generated always as identity (start with 1000);
    alter table travel.stops add constraint stops_trip_id_fkey foreign key (trip_id) references travel.trips (id) on delete cascade;`);
  const table = { items: ['item', 'plan_items'], stays: ['stay', 'stays'], transport: ['transport', 'transport'] };
  for (const [trip, plan] of Object.entries(plans)) for (const [list, [type, name]] of Object.entries(table)) {
    for (const { id, ...x } of plan[list]) {
      const got = await rpc(db, OWNER, 'travel_plan_save', { p_trip: Number(trip), p_type: type, p: x });
      await db.exec(`alter table travel.${name} alter column id drop identity; update travel.${name} set id = ${-id} where id = ${got}; alter table travel.${name} alter column id add generated always as identity (start with ${100000 + id});`);
    }
    await db.exec(`alter table travel.${name} alter column id drop identity; update travel.${name} set id = -id where id < 0; alter table travel.${name} alter column id add generated always as identity (start with 1000);`);
  }
}
