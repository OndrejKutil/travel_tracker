-- 1. Every trip belongs to a user. 2. Profiles, ideas to decide on, lists, a diary, sharing.

-- ---------- who owns what ----------

alter table travel.trips add column user_id uuid references auth.users (id) on delete cascade default auth.uid();
update travel.trips set user_id = (select value::uuid from private.settings where key = 'owner_user_id');
alter table travel.trips alter column user_id set not null;
create index trips_user on travel.trips (user_id);

alter table travel.home add column user_id uuid references auth.users (id) on delete cascade default auth.uid();
update travel.home set user_id = (select value::uuid from private.settings where key = 'owner_user_id');
alter table travel.home alter column user_id set not null;
alter table travel.home drop constraint home_pkey, drop column only_one, add primary key (user_id);

drop policy "owner" on travel.trips;
drop policy "owner" on travel.home;
drop policy "owner" on travel.stops;
drop policy "plan_items owner" on travel.plan_items;
drop policy "stays owner" on travel.stays;
drop policy "transport owner" on travel.transport;

create policy "own trips" on travel.trips for all to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own home" on travel.home for all to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- new tables ----------

create table travel.profiles (
    user_id    uuid primary key references auth.users (id) on delete cascade default auth.uid(),
    name       text not null default '' check (length(name) <= 100),
    currency   text not null default 'CZK' check (currency ~ '^[A-Z]{3}$'),
    created_at timestamptz not null default now()
);

-- Ideas: is it a yes, how long, and which months are good.
alter table travel.trips add column verdict text check (verdict in ('yes', 'later', 'no'));
alter table travel.trips add column length_days smallint check (length_days between 1 and 365);
alter table travel.trips add column months smallint[] not null default '{}'
    check (cardinality(months) <= 12 and months <@ array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]);

-- To-dos and packing. Without a trip it is the user's own packing list, copied into new trips on request.
create table travel.list_items (
    id         bigint generated always as identity primary key,
    user_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
    trip_id    bigint references travel.trips (id) on delete cascade,
    list       text not null check (list in ('todo', 'packing')),
    title      text not null check (length(btrim(title)) between 1 and 200),
    done       boolean not null default false,
    due        date,
    position   integer not null default 100000,
    created_at timestamptz not null default now(),
    deleted_at timestamptz,
    check (trip_id is not null or (list = 'packing' and not done and due is null))
);
create index list_items_trip on travel.list_items (trip_id);
create index list_items_user on travel.list_items (user_id);

create table travel.diary (
    trip_id    bigint not null references travel.trips (id) on delete cascade,
    day        date not null,
    text       text not null check (length(btrim(text)) between 1 and 10000),
    updated_at timestamptz not null default now(),
    primary key (trip_id, day)
);

-- A link that shows one trip to whoever has it. The token is the only key, so it is long and random.
create table travel.shares (
    trip_id    bigint primary key references travel.trips (id) on delete cascade,
    token      text not null unique check (length(token) >= 32),
    created_at timestamptz not null default now()
);

alter table travel.profiles enable row level security;
alter table travel.list_items enable row level security;
alter table travel.diary enable row level security;
alter table travel.shares enable row level security;

create policy "own profile" on travel.profiles for all to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own lists" on travel.list_items for all to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid())
        and (trip_id is null or exists (select 1 from travel.trips t where t.id = trip_id and t.user_id = (select auth.uid()))));

-- Everything inside a trip follows the trip.
do $$
declare t text;
begin
    foreach t in array array['stops', 'plan_items', 'stays', 'transport', 'diary', 'shares'] loop
        execute format('create policy "own trips" on travel.%I for all to authenticated
            using (exists (select 1 from travel.trips t where t.id = trip_id and t.user_id = (select auth.uid())))
            with check (exists (select 1 from travel.trips t where t.id = trip_id and t.user_id = (select auth.uid())))', t);
    end loop;
end $$;

revoke all on travel.profiles, travel.list_items, travel.diary, travel.shares from public, anon, authenticated;
grant select, insert, update on travel.profiles, travel.list_items to authenticated;
grant select, insert, update, delete on travel.diary, travel.shares to authenticated;

-- ---------- trips and home, now per user ----------

create or replace function public.travel_data() returns jsonb
language sql stable security invoker set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'name', t.name, 'start', t.start_on, 'end', t.end_on, 'notes', t.notes,
        'idea', t.idea, 'timing', t.timing, 'people', to_jsonb(t.people),
        'cost', t.cost, 'currency', t.currency, 'rating', t.rating,
        'verdict', t.verdict, 'length_days', t.length_days, 'months', to_jsonb(t.months),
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

create or replace function travel.months(p jsonb) returns smallint[]
language sql immutable set search_path = ''
as $$
    select coalesce(array_agg(distinct x::smallint order by x::smallint), '{}')
    from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) x
$$;
revoke all on function travel.months(jsonb) from public, anon;
grant execute on function travel.months(jsonb) to authenticated;

create or replace function public.travel_add_trip(p jsonb) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
    new_id bigint;
begin
    insert into travel.trips (name, start_on, end_on, notes, idea, timing, people, cost, currency, rating, verdict, length_days, months)
    values (btrim(p->>'name'), p->>'start', p->>'end', coalesce(p->>'notes', ''),
            coalesce((p->>'idea')::boolean, false), coalesce(btrim(p->>'timing'), ''), travel.names(p->'people'),
            (p->>'cost')::numeric, coalesce(p->>'currency', (select currency from travel.profiles), 'CZK'), (p->>'rating')::smallint,
            p->>'verdict', (p->>'length_days')::smallint, travel.months(p->'months'))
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
        rating   = case when p ? 'rating' then (p->>'rating')::smallint else rating end,
        verdict  = case when p ? 'verdict' then p->>'verdict' else verdict end,
        length_days = case when p ? 'length_days' then (p->>'length_days')::smallint else length_days end,
        months   = case when p ? 'months' then travel.months(p->'months') else months end
    where id = p_id and deleted_at is null;
    if not found then
        raise exception 'There is no trip %', p_id using errcode = 'P0002';
    end if;
end
$$;

create or replace function public.travel_set_home(p jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
    if p is null or jsonb_typeof(p) = 'null' then
        delete from travel.home where user_id = (select auth.uid());
    else
        insert into travel.home (name, country, lat, lon)
        values (btrim(p->>'name'), upper(p->>'country'), (p->>'lat')::double precision, (p->>'lon')::double precision)
        on conflict (user_id) do update set name = excluded.name, country = excluded.country, lat = excluded.lat, lon = excluded.lon;
    end if;
end
$$;

-- ---------- profile ----------

create function public.travel_profile() returns jsonb
language sql stable security invoker set search_path = ''
as $$
    select jsonb_build_object('name', coalesce(max(name), ''), 'currency', coalesce(max(currency), 'CZK')) from travel.profiles
$$;

create function public.travel_set_profile(p jsonb) returns void
language sql security invoker set search_path = ''
as $$
    insert into travel.profiles as old (name, currency)
    values (coalesce(btrim(p->>'name'), ''), coalesce(p->>'currency', 'CZK'))
    on conflict (user_id) do update set
        name = coalesce(btrim(p->>'name'), old.name), currency = coalesce(p->>'currency', old.currency)
$$;

-- Deletes the account and, through it, everything it owns. Only from the app itself: a connected
-- assistant signs in through OAuth, and its tokens carry a client_id.
create function public.travel_delete_account(p_confirm text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
    if auth.uid() is null or auth.jwt()->>'client_id' is not null then
        raise exception 'Only you can delete your account, in the app' using errcode = '42501';
    end if;
    if lower(btrim(p_confirm)) is distinct from lower(auth.jwt()->>'email') then
        raise exception 'The email does not match' using errcode = '22023';
    end if;
    delete from auth.users where id = auth.uid();
end
$$;

-- ---------- lists ----------

create function public.travel_lists() returns jsonb
language sql stable security invoker set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'trip', trip_id, 'list', list, 'title', title,
        'done', done, 'due', due) order by position, id), '[]'::jsonb)
    from travel.list_items l where deleted_at is null
        and (trip_id is null or exists (select 1 from travel.trips t where t.id = l.trip_id and t.deleted_at is null))
$$;

-- p_id null adds. Only the keys present in p change.
create function public.travel_list_save(p_id bigint, p jsonb) returns bigint
language plpgsql security invoker set search_path = ''
as $$
declare
    new_id bigint;
begin
    if p_id is null then
        insert into travel.list_items (trip_id, list, title, done, due, position)
        values ((p->>'trip')::bigint, p->>'list', btrim(p->>'title'), coalesce((p->>'done')::boolean, false), (p->>'due')::date,
            (select coalesce(max(position), 0) + 1 from travel.list_items
             where trip_id is not distinct from (p->>'trip')::bigint and list = p->>'list'))
        returning id into new_id;
    else
        update travel.list_items set
            title = case when p ? 'title' then btrim(p->>'title') else title end,
            done  = coalesce((p->>'done')::boolean, done),
            due   = case when p ? 'due' then (p->>'due')::date else due end
        where id = p_id and deleted_at is null returning id into new_id;
        if new_id is null then raise exception 'There is no item %', p_id using errcode = 'P0002'; end if;
    end if;
    return new_id;
end
$$;

create function public.travel_list_arrange(p_ids bigint[]) returns void
language sql security invoker set search_path = ''
as $$
    update travel.list_items l set position = e.n from unnest(p_ids) with ordinality as e(id, n) where l.id = e.id
$$;

create function public.travel_list_set_deleted(p_ids bigint[], p_deleted boolean) returns void
language sql security invoker set search_path = ''
as $$
    update travel.list_items set deleted_at = case when p_deleted then now() end where id = any(p_ids)
$$;

-- Copies the user's own packing list into a trip, skipping what is already there. Returns the new ids.
create function public.travel_list_fill(p_trip bigint) returns jsonb
language sql security invoker set search_path = ''
as $$
    with added as (
        insert into travel.list_items (trip_id, list, title, position)
        select p_trip, 'packing', m.title, 1000 + m.position from travel.list_items m
        where m.trip_id is null and m.list = 'packing' and m.deleted_at is null and not exists (
            select 1 from travel.list_items x where x.trip_id = p_trip and x.list = 'packing'
                and x.deleted_at is null and lower(x.title) = lower(m.title))
        order by m.position, m.id
        returning id)
    select coalesce(jsonb_agg(id), '[]'::jsonb) from added
$$;

-- ---------- diary ----------

create function public.travel_diary() returns jsonb
language sql stable security invoker set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object('trip', trip_id, 'day', day, 'text', text) order by trip_id, day), '[]'::jsonb) from travel.diary
$$;

-- Empty text removes the day.
create function public.travel_diary_save(p_trip bigint, p_day date, p_text text) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
    if btrim(coalesce(p_text, '')) = '' then
        delete from travel.diary where trip_id = p_trip and day = p_day;
    else
        insert into travel.diary (trip_id, day, text) values (p_trip, p_day, p_text)
        on conflict (trip_id, day) do update set text = excluded.text, updated_at = now();
    end if;
end
$$;

-- ---------- sharing ----------

create function public.travel_shares() returns jsonb
language sql stable security invoker set search_path = ''
as $$
    select coalesce(jsonb_object_agg(trip_id, token), '{}'::jsonb) from travel.shares
$$;

-- On: returns the link's token, the same one if it is already shared. Off: the old link stops working for good.
create function public.travel_share(p_trip bigint, p_on boolean) returns text
language plpgsql security invoker set search_path = ''
as $$
declare
    answer text;
begin
    if not p_on then
        delete from travel.shares where trip_id = p_trip;
        return null;
    end if;
    insert into travel.shares (trip_id, token)
    values (p_trip, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
    on conflict (trip_id) do nothing;
    select token into answer from travel.shares where trip_id = p_trip;
    return answer;
end
$$;

-- What someone with the link sees: the plan, without booking codes, prices, links, notes, seats or people.
create function public.travel_shared(p_token text) returns jsonb
language sql stable security definer set search_path = ''
as $$
    select jsonb_build_object(
        'name', t.name, 'start', t.start_on, 'end', t.end_on,
        'stops', (select coalesce(jsonb_agg(jsonb_build_object('country', s.country, 'city', s.city, 'lat', s.lat, 'lon', s.lon,
                'kind', s.kind, 'area', s.area, 'arrived', s.arrived_on, 'left', s.left_on) order by s.position, s.id), '[]'::jsonb)
            from travel.stops s where s.trip_id = t.id and s.deleted_at is null),
        'items', (select coalesce(jsonb_agg(jsonb_build_object('day', i.day, 'title', i.title, 'kind', i.kind, 'area', i.area,
                'lat', i.lat, 'lon', i.lon, 'at', i.at) order by i.day, i.position, i.id), '[]'::jsonb)
            from travel.plan_items i where i.trip_id = t.id and i.deleted_at is null and i.day is not null),
        'stays', (select coalesce(jsonb_agg(jsonb_build_object('name', y.name, 'check_in', y.check_in, 'check_out', y.check_out,
                'place', y.place, 'lat', y.lat, 'lon', y.lon) order by y.check_in, y.id), '[]'::jsonb)
            from travel.stays y where y.trip_id = t.id and y.deleted_at is null and y.status <> 'option'),
        'transport', (select coalesce(jsonb_agg(jsonb_build_object('way', r.way, 'from_name', r.from_name, 'to_name', r.to_name,
                'from_lat', r.from_lat, 'from_lon', r.from_lon, 'to_lat', r.to_lat, 'to_lon', r.to_lon, 'number', r.number,
                'leaves_on', r.leaves_on, 'leaves_at', r.leaves_at, 'arrives_on', r.arrives_on, 'arrives_at', r.arrives_at)
                order by r.leaves_on, r.position, r.id), '[]'::jsonb)
            from travel.transport r where r.trip_id = t.id and r.deleted_at is null))
    from travel.shares h join travel.trips t on t.id = h.trip_id
    where h.token = p_token and t.deleted_at is null
$$;

-- ---------- who may call what ----------

do $$
declare f regprocedure;
begin
    for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'travel%' loop
        execute format('revoke all on function %s from public, anon', f);
        execute format('grant execute on function %s to authenticated', f);
    end loop;
end $$;
grant execute on function public.travel_shared(text) to anon;
