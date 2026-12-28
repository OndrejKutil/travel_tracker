-- Before anyone can sign up: how much one account may store, and saves that cannot lose anything.

-- ---------- limits ----------

-- numeric alone takes numbers with thousands of digits, and NaN.
alter table travel.trips add constraint trips_cost_size check (cost < 1e10);

-- Counts deleted rows too: they are kept, so they take up the same room.
create function travel.not_too_many() returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare
    most integer := tg_argv[1]::integer;
    over boolean;
begin
    execute format('select exists (select 1 from (select distinct %1$I as owner from added) a
        where (select count(*) from travel.%2$I x where x.%1$I = a.owner) > $1)', tg_argv[0], tg_table_name)
        into over using most;
    if over then
        raise exception 'That is too many: at most % % here', most, replace(tg_table_name, '_', ' ') using errcode = '54000';
    end if;
    return null;
end
$$;
revoke all on function travel.not_too_many() from public, anon;

create trigger not_too_many after insert on travel.trips referencing new table as added
    for each statement execute function travel.not_too_many('user_id', '2000');
create trigger not_too_many after insert on travel.list_items referencing new table as added
    for each statement execute function travel.not_too_many('user_id', '10000');
create trigger not_too_many after insert on travel.stops referencing new table as added
    for each statement execute function travel.not_too_many('trip_id', '1000');
create trigger not_too_many after insert on travel.plan_items referencing new table as added
    for each statement execute function travel.not_too_many('trip_id', '2000');
create trigger not_too_many after insert on travel.stays referencing new table as added
    for each statement execute function travel.not_too_many('trip_id', '500');
create trigger not_too_many after insert on travel.transport referencing new table as added
    for each statement execute function travel.not_too_many('trip_id', '500');
create trigger not_too_many after insert on travel.diary referencing new table as added
    for each statement execute function travel.not_too_many('trip_id', '1000');

-- ---------- the trip form ----------

-- As before, but p.known lists the stops the form was opened with. A stop missing from the list is only
-- removed when the form knew about it: one added meanwhile, by Claude or in another tab, stays.
create or replace function public.travel_save_trip(p_id bigint, p jsonb) returns bigint
language plpgsql security invoker set search_path = ''
as $$
declare
    tid bigint := p_id;
    s jsonb;
    n bigint;
    keep bigint[] := '{}';
    known bigint[];
    sid bigint;
begin
    if jsonb_typeof(p->'stops') is distinct from 'array' then
        raise exception 'stops must be a list' using errcode = '22023';
    end if;
    if jsonb_typeof(p->'known') = 'array' then
        select coalesce(array_agg(x::bigint), '{}') into known from jsonb_array_elements_text(p->'known') x;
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
    update travel.stops set deleted_at = now()
    where trip_id = tid and deleted_at is null and id <> all(keep) and (known is null or id = any(known));
    return tid;
end
$$;

-- ---------- diary ----------

-- The text a save replaced or removed is kept, one step back.
alter table travel.diary add column previous text, add column deleted_at timestamptz;

create or replace function public.travel_diary() returns jsonb
language sql stable security invoker set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object('trip', trip_id, 'day', day, 'text', text) order by trip_id, day), '[]'::jsonb)
    from travel.diary where deleted_at is null
$$;

-- Empty text removes the day. Returns what was there before.
drop function public.travel_diary_save(bigint, date, text);
create function public.travel_diary_save(p_trip bigint, p_day date, p_text text) returns text
language plpgsql security invoker set search_path = ''
as $$
declare
    before text;
begin
    select text into before from travel.diary where trip_id = p_trip and day = p_day and deleted_at is null for update;
    if btrim(coalesce(p_text, '')) = '' then
        update travel.diary set deleted_at = now(), updated_at = now() where trip_id = p_trip and day = p_day and deleted_at is null;
    else
        insert into travel.diary as d (trip_id, day, text) values (p_trip, p_day, p_text)
        on conflict (trip_id, day) do update set previous = d.text, text = excluded.text, updated_at = now(), deleted_at = null;
    end if;
    return before;
end
$$;
revoke all on function public.travel_diary_save(bigint, date, text) from public, anon;
grant execute on function public.travel_diary_save(bigint, date, text) to authenticated;
revoke delete on travel.diary from authenticated;

-- ---------- sharing ----------

-- A public link is made in the app only: a connected assistant's tokens carry a client_id.
create or replace function public.travel_share(p_trip bigint, p_on boolean) returns text
language plpgsql security invoker set search_path = ''
as $$
declare
    answer text;
begin
    if not p_on then
        delete from travel.shares where trip_id = p_trip;
        return null;
    end if;
    if auth.jwt()->>'client_id' is not null then
        raise exception 'Only you can share a trip, in the app' using errcode = '42501';
    end if;
    insert into travel.shares (trip_id, token)
    values (p_trip, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
    on conflict (trip_id) do nothing;
    select token into answer from travel.shares where trip_id = p_trip;
    return answer;
end
$$;
