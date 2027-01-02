# Plan

One place to remember trips, plan the next one day by day, and decide where to go after that.

## How it is put together

```
page (React, static files)  ── trips, with the user's token ──▶ Supabase (Postgres, row-level security, sign-in)
   │                                                                ▲
   ├── peaks, rivers, sights ──▶ Photon (OpenStreetMap)
   └── cities, weather, holidays ──▶ server (FastAPI) ── connector ──────────┘ ◀── Claude (OAuth through Supabase)
```

- **Page:** `travel.ondrejkutil.com`. Static, so it opens at once even when the server sleeps.
- **Server:** `api.travel.ondrejkutil.com`. Free on Render. It is the only service using the free hours, and Uptime Kuma calls it every 5 minutes, so it stays awake.
- For tests and local use, the server also serves the built page.

## Steps

| | Step | State |
|---|---|---|
| 1 | Own repo, separate from insis_tools, with tests on made-up trips | done |
| 2 | Every trip belongs to a user | done |
| 3 | Login, password reset, profile, delete account | done |
| 4 | Page in React, same design | done |
| 5 | Landing page, sign-up, how to connect Claude | done |
| 6 | Page and server on Render, watched by Uptime Kuma | done |
| 7 | Own domains; emails from an own address, so anyone can reset a password | domains done; emails need an email service from the owner |
| 8 | Ready for strangers: limits per account, no lost edits, clear errors, a smaller first page | done |
| 9 | New look: logo, landing page with a globe, sign-up, profile, icons | done |
| 10 | A real address for every page | done |
| 11 | Share a trip with a live link; privacy and terms pages | done |
| 12 | Lists, diary and Today on the page | done |
| 13 | Better first page, trips, places and ideas; the map does what is expected when pressed | done |
| 14 | Sign in with Google | done |
| 15 | Places that would touch on the map are one dot until there is room | done |
| 16 | Open a place or a route in Google Maps, Apple Maps or Mapy.com | done |
| 17 | Without a connection: the page opens, and lists, plans and the diary can be changed | done |
| 18 | iPhone app installed by SideStore: widgets, reminders, Face ID | done |
| 19 | Calendar with holidays and the best dates to go away, by hand or by Claude | done |
| 20 | EU rules: full privacy page and terms, deleted things erased after 30 days, a complete download, credits | done; open: an agreement with Supabase on the free plan, an email service |
| 21 | Everyday comforts: search in the trips, unfinished trip forms kept, countries ticked at once, a calendar file, the day transport arrives | done |

## Features

1. Ideas: cost, length, the good months as a strip of twelve letters, filters
2. Packing and to-do lists, with a packing list to reuse
3. Claude can fill in days, stays, transport, lists and the diary
4. Today: during a trip, what is next, where to sleep, the booking code
5. A read-only link to a trip, without codes, prices, notes or people
6. Diary by day, and a summary of each year

7. Offline: changes wait on the device and are sent in order. New trips and changes to a trip's own form need a connection.
8. Open in maps, with a choice of app each time or always the same one

9. Search: every trip and idea by place, person, note, plan or diary, on the Trips page
10. Quick start: ticked countries become trips without a date
11. A calendar file of a trip, with its transport and stays and without booking codes
12. Best dates: holidays loaded for the country, dates with their days off, the next ones on the first page

Later: photos, backup. Not planned: budget, flight tracking.

## Decided

- The iPhone app (`ios/`, guide in `docs/iphone.md`) shows the live site, so a change to the page needs no new build. It is installed by SideStore from the releases of this repo. No warning about the weekly renewal: the owner did not want one.
- Offline is a service worker (`frontend/sw.js`) for the page's files and a queue (`planner/outbox.ts`) for changes. No offline map tiles.
- Anyone can create an account. Email addresses are not confirmed.
- Emails are Supabase's own for now: a few an hour, only to the owner's team. The designed one waits in `supabase/templates/`, as it needs an own mail server.
- The calendar starts empty for everyone. Holidays come from Nager.Date (through the server, only those of the whole country), from Claude or by hand. Its changes need a connection.
- A trip form is kept in the browser while it is typed in, until it is saved or given up. The forms of a stay and of transport are not.
- Days off work follow the holidays of the calendar's country. Czech ones are known to the page, others come from Nager.Date through the server.
- The calendar file has times without a time zone, as the plan does not know them. It is a copy: later changes need a new file.
- Prices are per person. Deleting marks rows, so it can be undone for 30 days; then a nightly job erases them.
- Dates are as precise as known: a year, a month or a day.
