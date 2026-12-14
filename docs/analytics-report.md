# Analytics report (C6)

The report builder works. The data it needs does not exist yet. This page says what is missing.

## Where events go today

`src/events.js` fires one `p3d:event` on `window`. It sends nothing itself.

`src/analytics.js` listens to it. When `cities/<id>.json` has `"analytics": "vercel"` and the host is not local, it forwards each event to Vercel Web Analytics as a custom event.

So the events go to a Vercel dashboard. There is no file, no store and no endpoint of ours that we can read. The repo has no code that reads events back, and we use no API key.

## What the events carry

`name`, `city`, `route`, `stop`, `attempt`, `type`, `lang`, and the `utm_*` tags after a campaign link.

They carry no time stamp, no visit id and no country.

- Visits: one `city_opened` per page load. This works.
- Places opened: `landmark_selected`, with `stop`. This works.
- Routes: `quest_started` and `quest_completed`, with `route`. This works.
- Languages: `lang` on `city_opened`. This works.
- Countries: not shown in this report. The events carry none, and we add no geolocation and no IP lookup. The analytics provider processes requests under its own policy.
- Dispersal: a share of place opens, not of visits. Without a visit id we cannot link an open to its visit.

## What is built

- `scripts/analytics-core.mjs`: pure counts. It reads records in the `events.js` shape plus `ts`.
- `scripts/analytics-render.mjs`: one static HTML page, tables and inline SVG bars, in pt and en.
- `npm run analytics:report -- --city braga --month 2026-12 --in events.ndjson --out public/report/braga-2026-12.html`
- `public/report/sample-braga-2026-12.html`: a demo made from invented data in `scripts/fixtures/`. It is marked as sample data on the page.

"Lesser-known place" today: any place outside the N most opened places of the month (N = 5). A city can instead set `report.headline_landmarks` in its config to a fixed list. The config has no such flag now, and the engine does not read one beyond this CLI.

## What is missing: a collector

We need a store we own, with the events and a time stamp. This is a decision for the owner.

Smallest privacy-preserving option: one Cloudflare Worker route, `POST /e`, plus one D1 table.

- Store `ts`, `name`, `city`, `route`, `stop`, `lang`. Nothing else.
- Round `ts` down to the hour.
- Never read or store the IP address, the user agent or a cookie.
- Drop any field not on that list.
- `attempt`, `type` and `utm_*` stay out unless a report needs them.
- Export the month as NDJSON and feed it to `npm run analytics:report`. Each `ts` needs a `Z` or an offset, or an epoch in ms.

`analytics.js` would send each event to it with `navigator.sendBeacon`, only for a city that sets `"analytics": "worker"`.

Two optional additions, each its own decision:

- A visit id, random per page load, kept in memory only and never stored on the device. It makes visit-level dispersal possible.
- A country. The honest way is the coarse country the host already knows at the edge, stored as two letters and never the IP. This is geolocation, so the owner must approve it first.

Vercel Web Analytics may show some of these numbers in its own dashboard. We did not check it, because that needs a login.
