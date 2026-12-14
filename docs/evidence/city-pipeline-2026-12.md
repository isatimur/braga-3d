# City pipeline evidence, December 2026

This note measures how many days each city took from its first commit to its first verify-related commit. It reads git history only. It covers the 17 `*-3d` repos in `~/Dev` that have a `cities/` folder and a `scripts/verify.mjs`. Braga is included because it is a city repo too.

## Table

| City | First commit | First verify-related commit | Days | Last commit | Commits | Landmarks |
| --- | --- | --- | --- | --- | --- | --- |
| alcobaca | 2026-11-14 96e5be3 | 2026-11-14 2a02a93 "verify green" | 0 | 2026-12-10 6a8dcdd | 30 | 10 |
| arouca | 2026-10-26 b2febfb | 2026-10-30 8d5c64f "verify 11/11" | 4 | 2026-11-27 1bfff8b | 214 | 22 |
| barcelos | 2026-10-02 8433d39 | none | n/a | 2026-11-23 91b49be | 76 | 16 |
| batalha | 2026-11-14 8f7391b | 2026-11-14 d96cb9b "verify green" | 0 | 2026-11-22 81b781b | 31 | 12 |
| belem | 2026-11-14 16847e5 | 2026-11-14 5114d7f "verify green" | 0 | 2026-11-22 5e937a5 | 38 | 15 |
| braga | 2026-09-28 5ff6d00 | none | n/a | 2026-12-06 f7beece | 581 | 30 |
| coimbra | 2026-11-14 c8ec93b | 2026-11-14 9c8a66f "checks green" | 0 | 2026-11-22 e41edfb | 29 | 15 |
| douro | 2026-11-14 acf36e1 | 2026-11-14 3f079fc "verify green" | 0 | 2026-11-22 3317090 | 30 | 9 |
| evora | 2026-11-14 67eaaef | 2026-11-14 9ca803e "verify green" | 0 | 2026-11-22 31ce60e | 33 | 15 |
| faro | 2026-11-13 7e8ed3a | none | n/a | 2026-11-22 6a271bd | 28 | 13 |
| guimaraes | 2026-10-01 83590e0 | 2026-10-03 554d242 "record green gate (7/7)" | 2 | 2026-11-22 c5ae258 | 61 | 18 |
| lisboa | 2026-11-13 b50dc7b | 2026-11-13 ba98d91 "verify green" | 0 | 2026-11-22 7775bbe | 48 | 16 |
| madeira | 2026-11-15 ade2f92 | none | n/a | 2026-11-22 413c5de | 6 | 12 (`data/places.json`, no landmarks file) |
| ponte-de-lima | 2026-11-13 b4080ba | 2026-11-13 fff5b54 "verify green" | 0 | 2026-11-22 5dea41a | 37 | 14 |
| porto | 2026-10-02 1a77430 | 2026-10-03 3df702b "green gate" | 1 | 2026-11-27 fe6b7bd | 175 | 71 |
| sintra | 2026-11-13 eb839c5 | 2026-11-13 59c186c "verify green" | 0 | 2026-11-22 b974347 | 35 | 13 |
| tomar | 2026-11-14 3fd4f99 | 2026-11-14 fa4b784 "checks green" | 0 | 2026-11-22 ee14e12 | 36 | 13 |

Notes on the table:
- Days is the calendar-day gap between the two commit dates. Dates are git author dates (`%ad`).
- A commit counts as verify-related when its subject names a passing or green verify check, a green gate, or a verify run with a pass count. A commit that only adds a verify gate does not count. A commit that only changes how verify runs does not count.
- Hashes are short hashes from `git log`.

## Summary

Thirteen of the 17 repos have a verify-related commit. The median is 0 days from first commit to that commit. The range is 0 to 4 days. Ten of the 13 signals fall on 13 or 14 November 2026, which is one batch of forks. Porto took 1 day, Guimarães 2 and Arouca 4. Barcelos, Braga and Madeira add a verify gate but no pass commit. Faro has no verify commit at all. Most first commits copy an engine from a sibling repo, so day 0 measures the city data and content work after the copy, not the engine build. Git does not record agent hours, so these numbers do not show what a city costs in time. A commit subject is a proxy: it shows that a message says "green", not that the full verify passed on that commit.

## Sources

All commands ran with `git -C <repo>` or `node -e` against the repo paths. No command wrote to a sibling repo.

- Repo list: `ls -d /Users/timur_isachenko/Dev/*-3d`, kept when `cities/` and `scripts/verify.mjs` exist.
- First commit: `git -C <repo> log --reverse --format='%h %ad %s' --date=short | head -1`
- Commit count: `git -C <repo> rev-list --count HEAD`
- Last commit: `git -C <repo> log -1 --format='%h %ad %s' --date=short`
- Verify-related commit: `git -C <repo> log --reverse --format='%h %ad %s' --date=short`, then the subject filtered for `verify`, `green`, `green gate`, `baseline`, and pass counts. Matches were read by hand. The "verify passes --city" fix commits were excluded. Gate-creation commits were excluded.
- Landmarks: `node -e 'console.log(require("<repo>/data/landmarks.json").length)'`. Madeira uses `node -e 'console.log(require("<repo>/data/places.json").length)'`.
- Progress log: `head -20 <repo>/claude-progress.md` for the first session heading. Every listed repo has the file. The alcobaca, batalha, evora, sintra and tomar logs open with a dated "Session 001" heading that matches the first commit date.
- Plan context: `docs/plan-destination-platform-2026-12-13.md`, section 1 and D1.

## Not measured

- Agent hours. Git does not record them.
- Data steps that failed. The plan's D1 asks for them, but git history does not hold them. `scripts/city.mjs` was not read.
- Whether a green commit ran the full verify. The subject line is the only signal used.
