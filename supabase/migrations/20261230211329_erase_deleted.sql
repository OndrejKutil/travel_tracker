-- What was deleted is erased for good after 30 days, and a person can download all of it until then.

create function travel.erase_deleted() returns void
language plpgsql security definer set search_path = ''
as $$
declare
    t text;
    old constant timestamptz := now() - interval '30 days';
begin
    foreach t in array array['trips', 'stops', 'plan_items', 'stays', 'transport', 'list_items', 'diary', 'holidays', 'free_dates'] loop
        execute format('delete from travel.%I where deleted_at < $1', t) using old;
    end loop;
    update travel.diary set previous = null where previous is not null and updated_at < old;   -- the text before the last change
end
$$;
revoke all on function travel.erase_deleted() from public, anon, authenticated;

-- Every night. The database of the tests has no pg_cron.
do $do$
begin
    if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
        create extension if not exists pg_cron with schema pg_catalog;
        perform cron.schedule('erase-deleted', '17 3 * * *', 'select travel.erase_deleted()');
    end if;
end $do$;

-- What the account has deleted and is not erased yet, for the download.
create function public.travel_deleted() returns jsonb
language sql stable security invoker set search_path = ''
as $$
    select jsonb_build_object(
        'trips', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id' order by x.id), '[]'::jsonb) from travel.trips x where x.deleted_at is not null),
        'stops', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) from travel.stops x where x.deleted_at is not null),
        'items', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) from travel.plan_items x where x.deleted_at is not null),
        'stays', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) from travel.stays x where x.deleted_at is not null),
        'transport', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) from travel.transport x where x.deleted_at is not null),
        'lists', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id' order by x.id), '[]'::jsonb) from travel.list_items x where x.deleted_at is not null),
        'diary', (select coalesce(jsonb_agg(to_jsonb(x) order by x.trip_id, x.day), '[]'::jsonb) from travel.diary x where x.deleted_at is not null or x.previous is not null),
        'holidays', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id' order by x.day), '[]'::jsonb) from travel.holidays x where x.deleted_at is not null),
        'dates', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id' order by x.id), '[]'::jsonb) from travel.free_dates x where x.deleted_at is not null))
$$;
revoke all on function public.travel_deleted() from public, anon;
grant execute on function public.travel_deleted() to authenticated;
