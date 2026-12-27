# Travel tracker

Page in `frontend/` (React, TypeScript, Vite), server in `backend/` (FastAPI, also the Claude connector at `/mcp`), database in `supabase/migrations/`. The plan is in `docs/PLAN.md`; keep its table current.

## Rules

- **This repo is public.** Never commit real trips, names, addresses or secret keys. The public Supabase address and publishable key are only in `render.yaml`. Tests use the made-up trips in `tests/sample.json`.
- The database is reached only through `public.travel_*` functions, which run with the caller's rights. A new table needs row-level security, no rights for `anon`, and a case in `tests/db.test.mjs` showing another account cannot reach it.
- A change to the database is a new migration file. Never edit one that is applied.
- Deleting marks rows (`deleted_at`) and the page offers Undo.
- No request to a map or weather service from the browser except map tiles: they go through the server, which asks one at a time.

## Design ("Dusk")

Dark slate and soft blue, Figtree. Colours are the variables at the top of `frontend/src/style.css`; add none. No orange, no pure black or white. Blue means visited, moss green means an idea or a plan, red (`--bad`) is only for removing and for what is missing. One filled button per view. Everything pressable is at least 44px. Custom calendar and menus, never the browser's own. Plain, short wording; say what a button does. Works with a keyboard, a mouse and a finger; dragging always has another way too.

## Checks

```bash
cd tests && npm ci && node db.test.mjs                       # the database, in memory, no account needed
cd backend && pip install -r requirements.txt pytest pytest-asyncio && pytest
cd frontend && npm ci && npm run build                       # type-checks too
cd tests && node run.mjs [name]                              # the page, in Chrome (CHROME_PATH if it is not found)
```

`node tests/supabase.mjs 8711` starts the stand-in for Supabase; sign in with `a@b.c` / `demo`.
