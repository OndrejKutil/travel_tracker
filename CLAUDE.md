# Travel tracker

Page in `frontend/` (React, TypeScript, Vite), server in `backend/` (FastAPI, also the Claude connector at `/mcp`), database in `supabase/migrations/`. The plan is in `docs/PLAN.md`; keep its table current.

## Rules

- **This repo is public.** Never commit real trips, names, addresses or secret keys. The public Supabase address and publishable key are only in `render.yaml`. Tests use the made-up trips in `tests/sample.json`.
- The database is reached only through `public.travel_*` functions, which run with the caller's rights. A new table needs row-level security, no rights for `anon`, and a case in `tests/db.test.mjs` showing another account cannot reach it.
- A change to the database is a new migration file. Never edit one that is applied.
- Deleting marks rows (`deleted_at`) and the page offers Undo. A nightly job erases them after 30 days (`travel.erase_deleted`): a new table with `deleted_at` goes there and in `travel_deleted`.
- `pages/Legal.tsx` is a promise. A change to what is stored, for how long, or who gets it goes there too. The owner's name and email are there on purpose; new map, weather or code sources go in `pages/Sources.tsx` and `public/licenses.txt`.
- The browser asks only for map tiles and Photon's place search, which refuses our hosting. Every other map or weather service goes through the server, which asks one at a time.

## Design ("Dusk")

Dark slate and soft blue, Figtree. Colours are the variables at the top of `frontend/src/style.css`; add none. No orange, no pure black or white. Blue means visited, moss green means an idea or a plan, red (`--bad`) is only for removing and for what is missing. One filled button per view. Everything pressable is at least 44px. Custom calendar and menus, never the browser's own. The logo is the folded map (`components/Logo.tsx`, `public/icon.svg`): two parts seen, one still to go. Icons are Lucide's, in `lib/icons.ts`. Plain, short wording; say what a button does. Works with a keyboard, a mouse and a finger; dragging always has another way too.

## iPhone app

`ios/` is Swift around the live site: `App/` the web view and what a page cannot do, `Widget/` the widgets, `Shared/` both. It is built only on GitHub (`ios.yml`), which also takes pictures of the widgets with a made-up trip. The page tells it things through `lib/native.ts` and `lib/phone.ts`; the shape of the widgets' data is there and in `ios/Shared/Snapshot.swift`, so change both. `ios/Shared/world.json` is made by `node ios/scripts/world.mjs`.

## Checks

```bash
cd tests && npm ci && node db.test.mjs                       # the database, in memory, no account needed
cd backend && pip install -r requirements.txt pytest pytest-asyncio && pytest
cd frontend && npm ci && npm run build                       # type-checks too
cd tests && node run.mjs [name]                              # the page, in Chrome (CHROME_PATH if it is not found)
```

Every address of a page is in `frontend/src/lib/address.ts`, `render.yaml` and `backend/app/main.py`; a server test compares them.

`node run.mjs _shots` makes the landing page's pictures, the share picture and the app icons; `frontend/scripts/globe.mjs` makes the globe's countries from the map's. `frontend/scripts/regions.py` makes the Czech regions from OpenStreetMap.

`node tests/supabase.mjs 8711` starts the stand-in for Supabase; sign in with `a@b.c` / `demo`.
