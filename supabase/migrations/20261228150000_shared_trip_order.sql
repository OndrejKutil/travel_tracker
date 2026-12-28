-- The shared page puts each day in its owner's order, so what it gets now says that order, and how each place was
-- reached. What was written about a car ("rental or own") may be private and is left out.
-- Everything else is as before: no booking codes, prices, links, notes, seats or people.
create or replace function public.travel_shared(p_token text) returns jsonb
language sql stable security definer set search_path = ''
as $$
    select jsonb_build_object(
        'name', t.name, 'start', t.start_on, 'end', t.end_on,
        'stops', (select coalesce(jsonb_agg(jsonb_build_object('country', s.country, 'city', s.city, 'lat', s.lat, 'lon', s.lon,
                'kind', s.kind, 'area', s.area, 'arrived_by', s.arrived_by, 'arrived', s.arrived_on, 'left', s.left_on)
                order by s.position, s.id), '[]'::jsonb)
            from travel.stops s where s.trip_id = t.id and s.deleted_at is null),
        'items', (select coalesce(jsonb_agg(jsonb_build_object('day', i.day, 'position', i.position, 'title', i.title, 'kind', i.kind,
                'area', i.area, 'lat', i.lat, 'lon', i.lon, 'at', i.at) order by i.day, i.position, i.id), '[]'::jsonb)
            from travel.plan_items i where i.trip_id = t.id and i.deleted_at is null and i.day is not null),
        'stays', (select coalesce(jsonb_agg(jsonb_build_object('name', y.name, 'check_in', y.check_in, 'check_out', y.check_out,
                'place', y.place, 'lat', y.lat, 'lon', y.lon) order by y.check_in, y.id), '[]'::jsonb)
            from travel.stays y where y.trip_id = t.id and y.deleted_at is null and y.status <> 'option'),
        'transport', (select coalesce(jsonb_agg(jsonb_build_object('position', r.position, 'way', r.way, 'from_name', r.from_name, 'to_name', r.to_name,
                'from_lat', r.from_lat, 'from_lon', r.from_lon, 'to_lat', r.to_lat, 'to_lon', r.to_lon,
                'number', case when r.way = 'car' then '' else r.number end,
                'leaves_on', r.leaves_on, 'leaves_at', r.leaves_at, 'arrives_on', r.arrives_on, 'arrives_at', r.arrives_at)
                order by r.leaves_on, r.position, r.id), '[]'::jsonb)
            from travel.transport r where r.trip_id = t.id and r.deleted_at is null))
    from travel.shares h join travel.trips t on t.id = h.trip_id
    where h.token = p_token and t.deleted_at is null
$$;
revoke all on function public.travel_shared(text) from public;
grant execute on function public.travel_shared(text) to anon, authenticated;
