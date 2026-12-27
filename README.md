# Travel tracker

Remember every trip on a map, plan the next one day by day, and decide where to go after that.

- **Map and trips:** countries, cities, peaks and everything else you have been to, abroad and at home
- **Planner:** days with drag and drop, stays to compare, transport, what is still missing
- **Ideas:** places you want to go, turned into a plan with one button
- **Claude:** a connector that reads your trips and fills in plans when you ask

React and TypeScript on the page, FastAPI on the server, Postgres with row-level security on Supabase.

## Run it

1. Create a [Supabase](https://supabase.com) project and run the files in `supabase/migrations/` in order, after adding your user (Authentication > Users) and, right after the first file: `insert into private.settings values ('owner_user_id', '<your user id>');`
2. Copy `.env.example` to `.env` and fill it in.
3. `docker build -t travel . && docker run --env-file .env -p 8000:8000 travel`, then open http://localhost:8000

To connect Claude, turn on the OAuth server in Supabase (Authentication > OAuth Server) with the path `/oauth/consent` and dynamic client registration, set the Site URL to the page's address, and add `https://<server>/mcp` as a custom connector.

Tests, rules and how the code is laid out: [CLAUDE.md](CLAUDE.md). What is coming: [docs/PLAN.md](docs/PLAN.md).

## Thanks to

City names from [GeoNames](https://www.geonames.org) (CC BY 4.0). Map data and place search from [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL) through OpenFreeMap, OpenMapTiles, Photon and Nominatim. Hills from Mapzen on AWS Open Data. Weather from [Open-Meteo](https://open-meteo.com) (CC BY 4.0). Font: Figtree (OFL).
