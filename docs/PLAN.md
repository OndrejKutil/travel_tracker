# Plan

One place to remember trips, plan the next one day by day, and decide where to go after that.

## How it is put together

```
page (React, static files)  ── trips, with the user's token ──▶ Supabase (Postgres, row-level security, sign-in)
   │                                                                ▲
   └── place search, weather ──▶ server (FastAPI) ── connector ─────┘ ◀── Claude (OAuth through Supabase)
```

- **Page:** `travel.ondrejkutil.com`. Static, so it opens at once even when the server sleeps.
- **Server:** `api.travel.ondrejkutil.com`. Free on Render, sleeps when idle, so the first search or Claude question can take up to a minute.
- **Until the page has its own host**, the server serves it too, so one service is enough.

## Steps

| | Step | State |
|---|---|---|
| 1 | Own repo, separate from insis_tools, with tests on made-up trips | done |
| 2 | Every trip belongs to a user | done |
| 3 | Login, password reset, profile, delete account | in progress |
| 4 | Page in React, same design | in progress |
| 5 | Server on Render, watched by Uptime Kuma | next |
| 6 | Page on its own host, own domains | needs the owner: a Render account and DNS |

## Features

1. Ideas: cost, length, best months, yes / later / no, filters
2. Packing and to-do lists, with a packing list to reuse
3. Claude can fill in days, stays, transport, lists and the diary
4. Today: during a trip, what is next, where to sleep, the booking code
5. A read-only link to a trip, without codes, prices, notes or people
6. Diary by day, and a summary of each year

Later: photos, mobile app (Capacitor, like the budgeting dashboard), offline, backup. Not planned: budget, flight tracking.

## Decided

- Sign-up is closed for now. The database is ready for more people; opening it is a switch in Supabase.
- Prices are per person. Deleting marks rows, so it can be undone.
- Dates are as precise as known: a year, a month or a day.
