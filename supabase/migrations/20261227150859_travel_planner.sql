-- Trip planner: things to do, places to sleep and transport of a trip. Only adds; trips and stops stay as they are.
-- "day is null" means not planned yet. Prices are per person. Times are what the ticket says, local time.

create table travel.plan_items (
    id bigint generated always as identity primary key,
    trip_id bigint not null references travel.trips(id) on delete cascade,
    day date,
    position integer not null default 100000,
    title text not null check (length(btrim(title)) between 1 and 200),
    kind text not null default 'other' check (kind in ('city','peak','nature','sight','food','stay','other')),
    country text check (country ~ '^[A-Z]{2}$'),
    area text not null default '' check (length(area) <= 200),
    lat double precision check (lat between -90 and 90),
    lon double precision check (lon between -180 and 180),
    elevation integer check (elevation between -500 and 9000),
    at text check (at ~ '^([01]\d|2[0-3]):[0-5]\d$'),
    notes text not null default '' check (length(notes) <= 5000),
    with_people boolean not null default false,
    physical boolean not null default false,
    created_at timestamptz not null default now(),
    deleted_at timestamptz,
    check ((lat is null) = (lon is null))
);
create table travel.stays (
    id bigint generated always as identity primary key,
    trip_id bigint not null references travel.trips(id) on delete cascade,
    name text not null check (length(btrim(name)) between 1 and 200),
    status text not null default 'booked' check (status in ('option','chosen','booked')),
    check_in date not null,
    check_out date not null,
    check_in_at text check (check_in_at ~ '^([01]\d|2[0-3]):[0-5]\d$'),
    place text not null default '' check (length(place) <= 300),
    lat double precision check (lat between -90 and 90),
    lon double precision check (lon between -180 and 180),
    price numeric(12,2) check (price >= 0),
    currency text not null default 'CZK' check (currency ~ '^[A-Z]{3}$'),
    cancel_by date,
    link text not null default '' check (link = '' or (link ~* '^https?://' and length(link) <= 2000)),
    notes text not null default '' check (length(notes) <= 5000),
    created_at timestamptz not null default now(),
    deleted_at timestamptz,
    check (check_out > check_in),
    check ((lat is null) = (lon is null))
);
create table travel.transport (
    id bigint generated always as identity primary key,
    trip_id bigint not null references travel.trips(id) on delete cascade,
    position integer not null default 100000,
    way text not null check (way in ('plane','train','bus','car','boat')),
    status text not null default 'booked' check (status in ('open','booked','none')),
    from_name text not null check (length(btrim(from_name)) between 1 and 200),
    from_lat double precision check (from_lat between -90 and 90),
    from_lon double precision check (from_lon between -180 and 180),
    to_name text not null check (length(btrim(to_name)) between 1 and 200),
    to_lat double precision check (to_lat between -90 and 90),
    to_lon double precision check (to_lon between -180 and 180),
    leaves_on date not null,
    leaves_at text check (leaves_at ~ '^([01]\d|2[0-3]):[0-5]\d$'),
    arrives_on date,
    arrives_at text check (arrives_at ~ '^([01]\d|2[0-3]):[0-5]\d$'),
    price numeric(12,2) check (price >= 0),
    currency text not null default 'CZK' check (currency ~ '^[A-Z]{3}$'),
    number text not null default '' check (length(number) <= 100),
    baggage text not null default '' check (length(baggage) <= 200),
    seat text not null default '' check (length(seat) <= 100),
    terminal text not null default '' check (length(terminal) <= 100),
    code text not null default '' check (length(code) <= 100),
    link text not null default '' check (link = '' or (link ~* '^https?://' and length(link) <= 2000)),
    notes text not null default '' check (length(notes) <= 5000),
    created_at timestamptz not null default now(),
    deleted_at timestamptz,
    check ((from_lat is null) = (from_lon is null)),
    check ((to_lat is null) = (to_lon is null))
);
create index plan_items_trip on travel.plan_items (trip_id);
create index stays_trip on travel.stays (trip_id);
create index transport_trip on travel.transport (trip_id);

alter table travel.plan_items enable row level security;
alter table travel.stays enable row level security;
alter table travel.transport enable row level security;
create policy "plan_items owner" on travel.plan_items for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "stays owner" on travel.stays for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "transport owner" on travel.transport for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
revoke all on travel.plan_items, travel.stays, travel.transport from public, anon, authenticated;
grant select, insert, update on travel.plan_items, travel.stays, travel.transport to authenticated;

-- Every plan, one entry for each trip that has anything planned.
create function public.travel_plans() returns jsonb language sql stable set search_path to '' as $$
    select coalesce(jsonb_agg(p.plan), '[]'::jsonb) from (
        select jsonb_build_object('trip', t.id,
            'items', (select coalesce(jsonb_agg(to_jsonb(i) - '{trip_id,created_at,deleted_at}'::text[] order by i.day, i.position, i.id), '[]'::jsonb)
                      from travel.plan_items i where i.trip_id = t.id and i.deleted_at is null),
            'stays', (select coalesce(jsonb_agg(to_jsonb(s) - '{trip_id,created_at,deleted_at}'::text[] order by s.check_in, s.id), '[]'::jsonb)
                      from travel.stays s where s.trip_id = t.id and s.deleted_at is null),
            'transport', (select coalesce(jsonb_agg(to_jsonb(x) - '{trip_id,created_at,deleted_at}'::text[] order by x.leaves_on, x.leaves_at, x.id), '[]'::jsonb)
                      from travel.transport x where x.trip_id = t.id and x.deleted_at is null)) as plan
        from travel.trips t where t.deleted_at is null) p
    where p.plan->'items' <> '[]'::jsonb or p.plan->'stays' <> '[]'::jsonb or p.plan->'transport' <> '[]'::jsonb
$$;

-- Adds (no id in p) or changes one thing. Fields that are not in p stay as they are.
create function public.travel_plan_save(p_trip bigint, p_type text, p jsonb) returns bigint language plpgsql set search_path to '' as $$
declare
    rid bigint := (p->>'id')::bigint;
    d jsonb := p - '{id,trip_id,created_at,deleted_at}'::text[];
begin
    perform 1 from travel.trips where id = p_trip and deleted_at is null;
    if not found then raise exception 'There is no trip %', p_trip using errcode = 'P0002'; end if;
    if p_type = 'item' then
        if rid is null then insert into travel.plan_items (trip_id, title) values (p_trip, d->>'title') returning id into rid; end if;
        update travel.plan_items x set (day, position, title, kind, country, area, lat, lon, elevation, at, notes, with_people, physical) =
            (select r.day, r.position, btrim(r.title), r.kind, r.country, r.area, r.lat, r.lon, r.elevation, r.at, r.notes, r.with_people, r.physical
             from jsonb_populate_record(x, d) r)
        where x.id = rid and x.trip_id = p_trip and x.deleted_at is null;
    elsif p_type = 'stay' then
        if rid is null then insert into travel.stays (trip_id, name, check_in, check_out)
            values (p_trip, d->>'name', (d->>'check_in')::date, (d->>'check_out')::date) returning id into rid; end if;
        update travel.stays x set (name, status, check_in, check_out, check_in_at, place, lat, lon, price, currency, cancel_by, link, notes) =
            (select btrim(r.name), r.status, r.check_in, r.check_out, r.check_in_at, r.place, r.lat, r.lon, r.price, r.currency, r.cancel_by, r.link, r.notes
             from jsonb_populate_record(x, d) r)
        where x.id = rid and x.trip_id = p_trip and x.deleted_at is null;
    elsif p_type = 'transport' then
        if rid is null then insert into travel.transport (trip_id, way, from_name, to_name, leaves_on)
            values (p_trip, d->>'way', d->>'from_name', d->>'to_name', (d->>'leaves_on')::date) returning id into rid; end if;
        update travel.transport x set (position, way, status, from_name, from_lat, from_lon, to_name, to_lat, to_lon, leaves_on, leaves_at, arrives_on, arrives_at,
                                       price, currency, number, baggage, seat, terminal, code, link, notes) =
            (select r.position, r.way, r.status, btrim(r.from_name), r.from_lat, r.from_lon, btrim(r.to_name), r.to_lat, r.to_lon, r.leaves_on, r.leaves_at, r.arrives_on, r.arrives_at,
                    r.price, r.currency, r.number, r.baggage, r.seat, r.terminal, r.code, r.link, r.notes
             from jsonb_populate_record(x, d) r)
        where x.id = rid and x.trip_id = p_trip and x.deleted_at is null;
    else
        raise exception 'Unknown type %', p_type using errcode = '22023';
    end if;
    if not found then raise exception 'There is no % % in this trip', p_type, rid using errcode = 'P0002'; end if;
    return rid;
end $$;

-- The order of one day (null: not planned yet). p_keys: 'item:12', 'transport:3'. Things to do move to that day; transport keeps its own date.
create function public.travel_plan_arrange(p_trip bigint, p_day date, p_keys text[]) returns void language plpgsql set search_path to '' as $$
begin
    update travel.plan_items x set day = p_day, position = k.n
        from unnest(p_keys) with ordinality as k(key, n)
        where k.key = 'item:' || x.id and x.trip_id = p_trip and x.deleted_at is null;
    update travel.transport x set position = k.n
        from unnest(p_keys) with ordinality as k(key, n)
        where k.key = 'transport:' || x.id and x.trip_id = p_trip and x.deleted_at is null;
end $$;

-- The whole trip moved: its things to do move with it. Bookings have real dates and stay.
create function public.travel_plan_shift(p_trip bigint, p_days integer) returns void language sql set search_path to '' as $$
    update travel.plan_items set day = day + p_days where trip_id = p_trip and day is not null and deleted_at is null
$$;

create function public.travel_plan_set_deleted(p_type text, p_id bigint, p_deleted boolean) returns void language plpgsql set search_path to '' as $$
begin
    if p_type = 'item' then update travel.plan_items set deleted_at = case when p_deleted then now() end where id = p_id;
    elsif p_type = 'stay' then update travel.stays set deleted_at = case when p_deleted then now() end where id = p_id;
    elsif p_type = 'transport' then update travel.transport set deleted_at = case when p_deleted then now() end where id = p_id;
    else raise exception 'Unknown type %', p_type using errcode = '22023'; end if;
    if not found then raise exception 'There is no % %', p_type, p_id using errcode = 'P0002'; end if;
end $$;

revoke all on function public.travel_plans(), public.travel_plan_save(bigint, text, jsonb), public.travel_plan_arrange(bigint, date, text[]),
    public.travel_plan_shift(bigint, integer), public.travel_plan_set_deleted(text, bigint, boolean) from public, anon;
grant execute on function public.travel_plans(), public.travel_plan_save(bigint, text, jsonb), public.travel_plan_arrange(bigint, date, text[]),
    public.travel_plan_shift(bigint, integer), public.travel_plan_set_deleted(text, bigint, boolean) to authenticated, service_role;
