# Travel tracker

Remember every trip on a map, plan the next one day by day, and decide where to go after that.

- **Map and trips:** countries, cities, peaks and everything else you have been to, abroad and at home
- **Planner:** days with drag and drop, stays to compare, transport, what is still missing
- **Ideas:** places you want to go, turned into a plan with one button
- **Best dates:** a calendar of holidays and days off, to see when a few days off make a long trip
- **Claude:** a connector that reads your trips and fills in plans when you ask

React and TypeScript on the page, FastAPI on the server, Postgres with row-level security on Supabase.

## Run it

1. Create a [Supabase](https://supabase.com) project, run the files in `supabase/migrations/` in order (or connect the repo under Integrations > GitHub).
2. Copy `.env.example` to `.env` and fill it in.
3. `cd frontend && npm ci && npm run build`, then `cd backend && pip install -r requirements.txt` and, with the values of `.env` in the environment, `uvicorn app.main:app`. Open http://localhost:8000: the server also serves the built page.

On Render, `render.yaml` describes the two services: the page as a static site and the server. Sign-up works without email confirmation if "Confirm email" is off in Supabase; password resets for other people need an SMTP service (Authentication > Emails).

To connect Claude, turn on the OAuth server in Supabase (Authentication > OAuth Server) with the path `/oauth/consent` and dynamic client registration, set the Site URL to the page's address, and add `https://<server>/mcp` as a custom connector.

Tests, rules and how the code is laid out: [CLAUDE.md](CLAUDE.md). What is coming: [docs/PLAN.md](docs/PLAN.md).

## Thanks to

City names from [GeoNames](https://www.geonames.org) (CC BY 4.0). Map data and place search from [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL) through OpenFreeMap, OpenMapTiles, Photon and Nominatim. Hills from Mapzen on AWS Open Data. Weather from [Open-Meteo](https://open-meteo.com) (CC BY 4.0). Public holidays from [Nager.Date](https://date.nager.at). Font: Figtree (OFL). Icons: [Lucide](https://lucide.dev) (ISC).

## Licence

The code is under the [MIT licence](LICENSE). Fonts, icons, libraries and map data keep their own: see [licenses.txt](frontend/public/licenses.txt).
