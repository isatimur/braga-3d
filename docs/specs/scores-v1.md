# Spec: Scores v1, a table and a rating under every game

Status: built, 2026-12-23. The owner asked for a tournament table and ratings under each game, live, on a Cloudflare Worker with a database, and left the design to the tech lead.

## What a player gets

- Under every scored game in the Games sheet: medals, a rating from 0 to 100 and a table.
- **Whole city**: the ten best players and the player's own place. It changes at once when someone plays.
- **Me and friends**: the player's five best results and the friends who sent a challenge link. It works with no network.
- A message after a game with the rating and the place, and one when somebody goes ahead.

The rides on the Christmas square, the café, the tile hunt and the history routes have no score, so they have no table.

## Decisions

| Decision | Why |
|---|---|
| An own Worker, `scores-worker/`, not part of `p3d-social` | the switch for chat and voice stays off and untouched |
| One SQLite Durable Object for each city holds the data and the sockets | one writer, so places are exact; the tree at xmas-tree.online uses D1 plus an object, which is two parts for the same job |
| Joining takes one tap; watching needs none | nothing leaves the device before the player agrees |
| Random names, "Raposa Verde 12" | no sign-up, no moderation, no personal data |
| The table of the climb is for one day | the route changes every day |
| The server climbs the route again, move by move | an invented climb time does not pass |
| Scores of different games are never added together | the rule of `play-mobile-v2.md` |

## Limits, stated plainly

The other games send only a number. The server checks that it is possible, not that it was played. A person with browser tools can send a false score. The owner removes a player with:

`curl -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "https://<worker>/braga/players?name=Raposa%20Verde%2012"`

It works only after `wrangler secret put ADMIN_TOKEN`. The key of that player is then refused. The same person can still join again with a new key.

## Messages

| From the page | Answer |
|---|---|
| `hello { key }`, again when another tab joined or left | `boards { day, boards, name, mine }` |
| `scores { name, runs: [{ game, n, ymd, trail }] }` | `kept { game, name, place, players, n, old, day, record }` or `refused { game, why }` |
| `here`, once a day, after a game | none; the server notes the day of the last game |
| `forget { key }`, sent on every connection until the answer comes | `forgotten { key }` |
| | `board { game, board, change: { by, n, old, place } }` to everyone, after each record and each removal (`n` is then `null`) |

A page works out its own place from `change`, so it stays right outside the top ten too.

## What the server keeps

- A hash of the random key, the random name and the day of the last game.
- The best result of each game and when it was made, and the number of players of each game.
- For one day: how many players joined and how many records came from each address, and how many records each player made. The address is hashed with a random salt, and all of it is deleted the next day. IPv6 addresses are counted twice: by their first 64 bits (the "address" below) and by their first 48 bits (the "network"), because one home or server often has many blocks of 64.
- The same hashed address beside each open page, until the page disconnects.
- The hash of a key that the owner removed, so the same key cannot join again.

An alarm runs one minute after midnight UTC and does this cleaning. A player who stays away for a year is deleted. Cloudflare's own recovery copies of the database expire within 30 days.

## Limits against floods

| What | Limit |
|---|---|
| Connections from one address | 20 a minute |
| Open pages | 40 from one address, 120 from one network, 1000 in all; each closes after midnight and connects again |
| New players | 30 a day from one address, 100 from one network, 1000 a day in all |
| Records | 100 a day from one player, 300 from one address, 1000 from one network, 8000 in all, so that the free plan (100,000 written rows a day) is not used up |
| Messages from one page | 8 at once, then one a second; more closes the line |
| Messages with scores | one every 2.5 seconds |
| A page that never says `hello` | it can lose its seat after 10 seconds |

A page past a limit tells the player that the table takes no more of their results today.

These limits stop one person, not a large attack from many networks. Then the table stops for the day and the games go on with the table on the device.

The place of a player is counted from the rows ahead and kept in memory until that table changes or the object sleeps. The free plan gives 5 million read rows a day. With about 500 players in every game, a last player who connects reads about 5,000 rows. At that size, look at the reads in the Cloudflare dashboard.

## Checks

- `node --test scripts/scores-core.test.mjs scripts/scores-league.test.mjs scripts/scores-live.test.mjs`
- `node scripts/check-scores.mjs --base <preview>` without a server
- `node scripts/check-scores.mjs --base <preview> --live ws://127.0.0.1:8790/braga/live` with `wrangler dev`
