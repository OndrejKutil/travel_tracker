-- The travel tracker as it started: one owner account, named in private.settings.
-- The next migration gives every trip its own user and leaves this owner behind.
--
-- `travel` is not exposed through the API. Everything goes through the public.travel_* functions,
-- which run with the caller's rights, so row-level security decides who sees and changes what.
-- Dates are text because old trips are often only known roughly: 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD'.

create schema if not exists private;
create table if not exists private.settings (key text primary key, value text not null);
create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$
    select exists (
        select 1 from private.settings
        where key = 'owner_user_id' and value = (select auth.uid())::text
    )
$$;
grant usage on schema private to authenticated;
revoke all on function private.is_owner() from public;
grant execute on function private.is_owner() to authenticated;

create schema if not exists travel;

create or replace function travel.dates_ok(a text, b text) returns boolean
language sql immutable set search_path = ''
as $$
    select coalesce(a ~ '^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$', true)
       and coalesce(b ~ '^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$', true)
       -- compared only as precisely as both are known
       and coalesce(left(b, least(length(a), length(b))) >= left(a, least(length(a), length(b))), true)
$$;

create table if not exists travel.trips (
    id         bigint generated always as identity primary key,
    name       text not null check (length(btrim(name)) between 1 and 200),
    start_on   text,
    end_on     text,
    notes      text not null default '' check (length(notes) <= 5000),
    idea       boolean not null default false,   -- only an idea so far, not a trip
    timing     text not null default '' check (length(timing) <= 200),  -- an idea's rough "when", in words
    created_at timestamptz not null default now(),
    deleted_at timestamptz,
    check (travel.dates_ok(start_on, end_on))
);

create table if not exists travel.stops (
    id         bigint generated always as identity primary key,
    trip_id    bigint not null references travel.trips (id) on delete cascade,
    position   integer not null default 0,
    country    text not null check (country ~ '^[A-Z]{2}$'),   -- ISO 3166-1 alpha-2, XK for Kosovo
    city       text check (length(btrim(city)) between 1 and 200),  -- null: only the country is known
    lat        double precision check (lat between -90 and 90),
    lon        double precision check (lon between -180 and 180),
    arrived_on text,
    left_on    text,
    notes      text not null default '' check (length(notes) <= 5000),
    created_at timestamptz not null default now(),
    deleted_at timestamptz,
    check (travel.dates_ok(arrived_on, left_on)),
    check ((lat is null) = (lon is null)),
    check (city is null or lat is not null)
);
create index if not exists stops_trip on travel.stops (trip_id);

-- Places can be more than cities, and trips remember who came along.
-- `city` keeps its name but holds the name of any place; `kind` says what it is.
alter table travel.stops add column if not exists kind text not null default 'city'
    check (kind in ('city', 'peak', 'nature', 'sight', 'food', 'stay', 'other'));
alter table travel.stops add column if not exists area text not null default '' check (length(area) <= 200);
alter table travel.stops add column if not exists elevation integer check (elevation between -500 and 9000);
alter table travel.stops add column if not exists arrived_by text
    check (arrived_by in ('plane', 'train', 'bus', 'car', 'boat', 'bike', 'foot'));
alter table travel.stops add column if not exists favourite boolean not null default false;
alter table travel.trips add column if not exists cost numeric check (cost >= 0);
alter table travel.trips add column if not exists currency text not null default 'CZK' check (currency ~ '^[A-Z]{3}$');
alter table travel.trips add column if not exists rating smallint check (rating between 1 and 5);
alter table travel.trips add column if not exists people text[] not null default '{}' check (cardinality(people) <= 50);

create or replace function travel.names(p jsonb) returns text[]
language sql immutable set search_path = ''
as $$
    select coalesce(array_agg(left(btrim(x), 100) order by n), '{}')
    from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality as e(x, n)
    where btrim(x) <> ''
$$;
revoke all on function travel.names(jsonb) from public, anon;
grant execute on function travel.names(jsonb) to authenticated;

alter table travel.trips enable row level security;
alter table travel.stops enable row level security;
drop policy if exists "owner" on travel.trips;
create policy "owner" on travel.trips for all to authenticated
    using ((select private.is_owner())) with check ((select private.is_owner()));
drop policy if exists "owner" on travel.stops;
create policy "owner" on travel.stops for all to authenticated
    using ((select private.is_owner())) with check ((select private.is_owner()));

revoke all on schema travel from public, anon;
grant usage on schema travel to authenticated;
revoke all on all tables in schema travel from public, anon, authenticated;
-- No DELETE: removing marks rows as deleted, so a mistake can be undone.
grant select, insert, update on travel.trips, travel.stops to authenticated;

-- ---------- the API ----------

create or replace function public.travel_data() returns jsonb
language sql stable security invoker set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'name', t.name, 'start', t.start_on, 'end', t.end_on, 'notes', t.notes,
        'idea', t.idea, 'timing', t.timing, 'people', to_jsonb(t.people),
        'cost', t.cost, 'currency', t.currency, 'rating', t.rating,
        'stops', (
            select coalesce(jsonb_agg(jsonb_build_object(
                'id', s.id, 'country', s.country, 'city', s.city, 'lat', s.lat, 'lon', s.lon,
                'kind', s.kind, 'area', s.area, 'elevation', s.elevation, 'arrived_by', s.arrived_by, 'favourite', s.favourite,
                'arrived', s.arrived_on, 'left', s.left_on, 'notes', s.notes)
                order by s.position, s.id), '[]'::jsonb)
            from travel.stops s where s.trip_id = t.id and s.deleted_at is null)
        ) order by t.start_on desc nulls last, t.id desc), '[]'::jsonb)
    from travel.trips t where t.deleted_at is null
$$;

create or replace function public.travel_add_stops(p_trip bigint, p_stops jsonb) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
    base integer;
    ids jsonb;
begin
    perform 1 from travel.trips where id = p_trip and deleted_at is null for update;
    if not found then
        raise exception 'There is no trip %', p_trip using errcode = 'P0002';
    end if;
    select coalesce(max(position), 0) into base from travel.stops where trip_id = p_trip;
    with added as (
        insert into travel.stops (trip_id, position, country, city, lat, lon, arrived_on, left_on, notes, kind, area, elevation, arrived_by, favourite)
        select p_trip, base + e.n::integer, upper(e.s->>'country'), nullif(btrim(e.s->>'city'), ''),
               (e.s->>'lat')::double precision, (e.s->>'lon')::double precision,
               e.s->>'arrived', e.s->>'left', coalesce(e.s->>'notes', ''),
               coalesce(e.s->>'kind', 'city'), coalesce(btrim(e.s->>'area'), ''), (e.s->>'elevation')::integer,
               e.s->>'arrived_by', coalesce((e.s->>'favourite')::boolean, false)
        from jsonb_array_elements(p_stops) with ordinality as e(s, n)
        order by e.n
        returning id
    )
    select coalesce(jsonb_agg(id order by id), '[]'::jsonb) into ids from added;
    return ids;
end
$$;

create or replace function public.travel_add_trip(p jsonb) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
    new_id bigint;
begin
    insert into travel.trips (name, start_on, end_on, notes, idea, timing, people, cost, currency, rating)
    values (btrim(p->>'name'), p->>'start', p->>'end', coalesce(p->>'notes', ''),
            coalesce((p->>'idea')::boolean, false), coalesce(btrim(p->>'timing'), ''), travel.names(p->'people'),
            (p->>'cost')::numeric, coalesce(p->>'currency', 'CZK'), (p->>'rating')::smallint)
    returning id into new_id;
    return jsonb_build_object('trip_id', new_id,
        'stop_ids', public.travel_add_stops(new_id, coalesce(p->'stops', '[]'::jsonb)));
end
$$;

-- Only the keys present in p change; a key set to null clears that field.
create or replace function public.travel_update_trip(p_id bigint, p jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
    update travel.trips set
        name     = case when p ? 'name'  then btrim(p->>'name') else name end,
        start_on = case when p ? 'start' then p->>'start' else start_on end,
        end_on   = case when p ? 'end'   then p->>'end' else end_on end,
        notes    = case when p ? 'notes' then coalesce(p->>'notes', '') else notes end,
        idea     = coalesce((p->>'idea')::boolean, idea),
        timing   = case when p ? 'timing' then coalesce(btrim(p->>'timing'), '') else timing end,
        people   = case when p ? 'people' then travel.names(p->'people') else people end,
        cost     = case when p ? 'cost'   then (p->>'cost')::numeric else cost end,
        currency = coalesce(p->>'currency', currency),
        rating   = case when p ? 'rating' then (p->>'rating')::smallint else rating end
    where id = p_id and deleted_at is null;
    if not found then
        raise exception 'There is no trip %', p_id using errcode = 'P0002';
    end if;
end
$$;

create or replace function public.travel_update_stop(p_id bigint, p jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
    update travel.stops set
        country    = case when p ? 'country'  then upper(p->>'country') else country end,
        city       = case when p ? 'city'     then nullif(btrim(p->>'city'), '') else city end,
        lat        = case when p ? 'lat'      then (p->>'lat')::double precision else lat end,
        lon        = case when p ? 'lon'      then (p->>'lon')::double precision else lon end,
        arrived_on = case when p ? 'arrived'  then p->>'arrived' else arrived_on end,
        left_on    = case when p ? 'left'     then p->>'left' else left_on end,
        notes      = case when p ? 'notes'    then coalesce(p->>'notes', '') else notes end,
        position   = case when p ? 'position' then (p->>'position')::integer else position end,
        kind       = coalesce(p->>'kind', kind),
        area       = case when p ? 'area'       then coalesce(btrim(p->>'area'), '') else area end,
        elevation  = case when p ? 'elevation'  then (p->>'elevation')::integer else elevation end,
        arrived_by = case when p ? 'arrived_by' then p->>'arrived_by' else arrived_by end,
        favourite  = coalesce((p->>'favourite')::boolean, favourite)
    where id = p_id and deleted_at is null;
    if not found then
        raise exception 'There is no stop %', p_id using errcode = 'P0002';
    end if;
end
$$;

-- The page's form: saves a trip and its whole list of stops in one go. Stops with an id
-- are updated, new ones added, and the ones missing from the list marked as deleted.
create or replace function public.travel_save_trip(p_id bigint, p jsonb) returns bigint
language plpgsql security invoker set search_path = ''
as $$
declare
    tid bigint := p_id;
    s jsonb;
    n bigint;
    keep bigint[] := '{}';
    sid bigint;
begin
    if jsonb_typeof(p->'stops') is distinct from 'array' then
        raise exception 'stops must be a list' using errcode = '22023';
    end if;
    if tid is null then
        tid := (public.travel_add_trip(p - 'stops')->>'trip_id')::bigint;
    else
        perform public.travel_update_trip(tid, p);
    end if;
    for s, n in select e.s, e.n from jsonb_array_elements(p->'stops') with ordinality as e(s, n) order by e.n loop
        if s->>'id' is not null then
            sid := (s->>'id')::bigint;
            perform 1 from travel.stops x where x.id = sid and x.trip_id = tid and x.deleted_at is null;
            if not found then raise exception 'There is no stop % in this trip', sid using errcode = 'P0002'; end if;
            perform public.travel_update_stop(sid, s || jsonb_build_object('position', n));
        else
            sid := (public.travel_add_stops(tid, jsonb_build_array(s))->>0)::bigint;
            update travel.stops set position = n where id = sid;
        end if;
        keep := keep || sid;
    end loop;
    update travel.stops set deleted_at = now() where trip_id = tid and deleted_at is null and id <> all(keep);
    return tid;
end
$$;

create or replace function public.travel_set_deleted(p_trips bigint[], p_stops bigint[], p_deleted boolean)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
    trips integer;
    stops integer;
begin
    update travel.trips set deleted_at = case when p_deleted then now() end
        where id = any(p_trips) and (deleted_at is null) = p_deleted;
    get diagnostics trips = row_count;
    update travel.stops set deleted_at = case when p_deleted then now() end
        where id = any(p_stops) and (deleted_at is null) = p_deleted;
    get diagnostics stops = row_count;
    return jsonb_build_object('trips', trips, 'stops', stops);
end
$$;

revoke all on function travel.dates_ok(text, text) from public, anon;
revoke all on function public.travel_data(), public.travel_add_stops(bigint, jsonb), public.travel_add_trip(jsonb),
    public.travel_update_trip(bigint, jsonb), public.travel_update_stop(bigint, jsonb),
    public.travel_save_trip(bigint, jsonb),
    public.travel_set_deleted(bigint[], bigint[], boolean) from public, anon;
grant execute on function travel.dates_ok(text, text), public.travel_data(), public.travel_add_stops(bigint, jsonb),
    public.travel_add_trip(jsonb), public.travel_update_trip(bigint, jsonb), public.travel_update_stop(bigint, jsonb),
    public.travel_save_trip(bigint, jsonb),
    public.travel_set_deleted(bigint[], bigint[], boolean) to authenticated;

-- Where home is: at most one row.
create table if not exists travel.home (
    only_one boolean primary key default true check (only_one),
    name text not null check (length(btrim(name)) between 1 and 200),
    country char(2) not null check (country ~ '^[A-Z]{2}$'),
    lat double precision not null check (lat between -90 and 90),
    lon double precision not null check (lon between -180 and 180)
);
alter table travel.home enable row level security;
drop policy if exists "owner" on travel.home;
create policy "owner" on travel.home for all to authenticated
    using ((select private.is_owner())) with check ((select private.is_owner()));
revoke all on travel.home from public, anon, authenticated;
grant select, insert, update, delete on travel.home to authenticated;

create or replace function public.travel_home() returns jsonb
language sql stable security invoker set search_path = ''
as $$ select jsonb_build_object('name', name, 'country', country, 'lat', lat, 'lon', lon) from travel.home $$;

-- null takes the marker away
create or replace function public.travel_set_home(p jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
    if p is null or jsonb_typeof(p) = 'null' then
        delete from travel.home where only_one;
    else
        insert into travel.home (name, country, lat, lon)
        values (btrim(p->>'name'), upper(p->>'country'), (p->>'lat')::double precision, (p->>'lon')::double precision)
        on conflict (only_one) do update set name = excluded.name, country = excluded.country, lat = excluded.lat, lon = excluded.lon;
    end if;
end
$$;
revoke all on function public.travel_home(), public.travel_set_home(jsonb) from public, anon;
grant execute on function public.travel_home(), public.travel_set_home(jsonb) to authenticated;
