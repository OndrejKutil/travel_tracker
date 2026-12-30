-- The calendar: public holidays, and the best dates to go away around them.

create table travel.holidays (
    user_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
    day        date not null,
    name       text not null check (length(btrim(name)) between 1 and 200),
    deleted_at timestamptz,
    primary key (user_id, day)
);

create table travel.free_dates (
    id         bigint generated always as identity primary key,
    user_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
    start_on   date not null,
    end_on     date not null,
    days_off   date[] check (cardinality(days_off) <= 100),   -- null: every working day among them
    note       text not null default '' check (length(note) <= 500),
    created_at timestamptz not null default now(),
    deleted_at timestamptz,
    check (end_on between start_on and start_on + 99)
);
create index free_dates_user on travel.free_dates (user_id);

-- Whose holidays. Null: the country of the home on the map.
alter table travel.profiles add column country text check (country ~ '^[A-Z]{2}$');

alter table travel.holidays enable row level security;
alter table travel.free_dates enable row level security;
create policy "own holidays" on travel.holidays for all to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own dates" on travel.free_dates for all to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on travel.holidays, travel.free_dates from public, anon, authenticated;
grant select, insert, update on travel.holidays, travel.free_dates to authenticated;

create trigger not_too_many after insert on travel.holidays referencing new table as added
    for each statement execute function travel.not_too_many('user_id', '3000');
create trigger not_too_many after insert on travel.free_dates referencing new table as added
    for each statement execute function travel.not_too_many('user_id', '1000');

create function public.travel_calendar() returns jsonb
language sql stable security invoker set search_path = ''
as $$
    select jsonb_build_object(
        'country', coalesce((select country from travel.profiles), (select country from travel.home)),
        'holidays', (select coalesce(jsonb_agg(jsonb_build_object('day', h.day, 'name', h.name) order by h.day), '[]'::jsonb)
            from travel.holidays h where h.deleted_at is null),
        'dates', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'start', d.start_on, 'end', d.end_on, 'note', d.note,
                'off', coalesce(to_jsonb(d.days_off), (
                    select coalesce(jsonb_agg(d.start_on + n order by n), '[]'::jsonb) from generate_series(0, d.end_on - d.start_on) n
                    where extract(isodow from d.start_on + n) < 6 and not exists (
                        select 1 from travel.holidays h where h.day = d.start_on + n and h.deleted_at is null))))
                order by d.start_on, d.id), '[]'::jsonb)
            from travel.free_dates d where d.deleted_at is null))
$$;

create function public.travel_set_country(p_country text) returns void
language sql security invoker set search_path = ''
as $$
    insert into travel.profiles (country) values (upper(p_country))
    on conflict (user_id) do update set country = excluded.country
$$;

-- p_days: [{"day": "2027-01-01", "name": "New Year's Day"}]. A day that is there already gets the new name.
create function public.travel_holidays_save(p_days jsonb) returns void
language sql security invoker set search_path = ''
as $$
    insert into travel.holidays (day, name)
    select distinct on (x.day) x.day, btrim(x.name) from jsonb_to_recordset(p_days) as x(day date, name text) order by x.day
    on conflict (user_id, day) do update set name = excluded.name, deleted_at = null
$$;

create function public.travel_holidays_set_deleted(p_days date[], p_deleted boolean) returns void
language sql security invoker set search_path = ''
as $$
    update travel.holidays set deleted_at = case when p_deleted then now() end where day = any(p_days)
$$;

-- p_id null adds. Only the keys present in p change. Without "off", or with null, the days off are the working days;
-- they are also counted anew when the dates change.
create function public.travel_dates_save(p_id bigint, p jsonb) returns bigint
language plpgsql security invoker set search_path = ''
as $$
declare
    saved travel.free_dates;
    days date[];
begin
    if jsonb_typeof(p->'off') = 'array' then
        select coalesce(array_agg(distinct x::date order by x::date), '{}') into days from jsonb_array_elements_text(p->'off') x;
    end if;
    if p_id is null then
        insert into travel.free_dates (start_on, end_on, days_off, note)
        values ((p->>'start')::date, (p->>'end')::date, days, coalesce(btrim(p->>'note'), '')) returning * into saved;
    else
        update travel.free_dates set
            start_on = coalesce((p->>'start')::date, start_on),
            end_on   = coalesce((p->>'end')::date, end_on),
            days_off = case when p ? 'off' then days
                            when coalesce((p->>'start')::date, start_on) = start_on and coalesce((p->>'end')::date, end_on) = end_on then days_off end,
            note     = case when p ? 'note' then coalesce(btrim(p->>'note'), '') else note end
        where id = p_id and deleted_at is null returning * into saved;
        if saved.id is null then raise exception 'There are no best dates %', p_id using errcode = 'P0002'; end if;
    end if;
    if exists (select 1 from unnest(saved.days_off) x where x not between saved.start_on and saved.end_on) then
        raise exception 'A day off has to be one of the dates' using errcode = '22023';
    end if;
    return saved.id;
end
$$;

create function public.travel_dates_set_deleted(p_ids bigint[], p_deleted boolean) returns void
language sql security invoker set search_path = ''
as $$
    update travel.free_dates set deleted_at = case when p_deleted then now() end where id = any(p_ids)
$$;

do $$
declare f regprocedure;
begin
    for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
        and p.proname in ('travel_calendar', 'travel_set_country', 'travel_holidays_save', 'travel_holidays_set_deleted', 'travel_dates_save', 'travel_dates_set_deleted') loop
        execute format('revoke all on function %s from public, anon', f);
        execute format('grant execute on function %s to authenticated', f);
    end loop;
end $$;
