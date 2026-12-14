# Analytics report and traffic collector (C6)

The product sends its own traffic counts to a store we own. A report reads them. This page says what is stored, what is not, and how to switch it on.

## How it works

1. `src/events.js` fires one `p3d:event` on `window`. It sends nothing itself.
2. `src/analytics.js` forwards each event to Vercel Web Analytics. This is unchanged.
3. `src/collect.js` sends a `page_view` once per page load, and every product event, to `POST /api/collect`. It uses `navigator.sendBeacon`, with a `fetch` keepalive fallback.
4. `api/collect.js` (a Vercel Function) cleans the message into one record and writes it to Postgres.
5. `npm run report` builds the monthly report from Postgres (`--db`) or from an NDJSON file.

The client sends nothing when the browser sets Do Not Track (`navigator.doNotTrack === '1'`) or Global Privacy Control. It sends nothing from `localhost` unless the address has `?collect=dev`. Inside the iOS app it posts to `https://braga-3d.com/api/collect`, because the app has no server of its own.

If `DATABASE_URL` or `COLLECT_SECRET` is not set, the endpoint answers 204 and drops the record. Deploying before the database exists is safe.

## What is stored

One record per event. These keys, and no others:

- `ts`: the time, rounded down to the hour, in UTC.
- `name`: the event name, from a fixed list (`page_view` plus the names in `src/events.js`).
- `city`, `route`, `stop`, `type`: short ids.
- `lang`: `pt`, `en` or `ru`.
- `utm_source`, `utm_medium`, `utm_campaign`: cleaned like `src/campaign.js` (letters, digits, `_`, `-`, `.`, 40 characters).
- `platform`: `web` or `ios-app`.
- `device`: `phone`, `tablet` or `desktop`, read from the user agent.
- `referrer`: the host only. Our own host becomes empty.
- `country`: two letters, from the `x-vercel-ip-country` header the host sets. Empty when unknown.
- `is_bot`: true when the user agent looks like a robot. We store robots, and leave them out of every report total.
- `visitor`: a daily code. It is `sha256(daily salt, day, IP, user agent)`, cut to 16 hex characters. The salt comes from `COLLECT_SECRET` and the date, so it changes every UTC day.
- `visit`: a random id made in the browser for one page load. It lives in memory only. A reload makes a new one.

## What is never stored

- The IP address.
- The user agent text.
- Cookies. The endpoint sets none and reads none.
- Anything in local storage, session storage or IndexedDB.
- A coordinate, a name, an e-mail, or any text a visitor typed.
- The path or query of a referrer.
- The `attempt` count.
- A log line. The function logs nothing. The IP and user agent feed the hash and two flags, then are gone.

Because the code changes daily, we can count unique visitors per day. We cannot count them per week or per month. This is by design, and the report says so.

## What the report shows

Visits (distinct `visit` ids), page views, unique visitors per day, places opened, routes started and finished, languages, countries, referrers, campaigns, web and app split, device split, robots left out, and dispersal.

Dispersal now works per visit: the share of visits that opened a place, of those the share that reached a lesser-known place, and the average number of different places per visit. The share of place opens that go to lesser-known places stays as before.

"Lesser-known place": any place outside the N most opened places of the month (N = 5). A city can instead set `report.headline_landmarks` in its config to a fixed list.

```
DATABASE_URL=... npm run report -- --city braga --month 2026-12 --db --out public/report/braga-2026-12.html
npm run report -- --city braga --month 2026-12 --in events.ndjson --out report.html
```

`public/report/sample-braga-2026-12.html` is built from invented data in `scripts/fixtures/`. The page says SAMPLE DATA.

## Retention

Raw events are kept 13 months, then deleted. Run once a month:

```
DATABASE_URL=... npm run analytics:prune            # deletes
DATABASE_URL=... npm run analytics:prune -- --dry-run
```

## Set up (owner)

1. Create a Postgres database, for example a Neon project in an EU region.
2. Run `db/migrations/001_events.sql` on it (Neon SQL editor, or `psql "$DATABASE_URL" -f db/migrations/001_events.sql`).
3. In the Vercel project settings, Environment Variables, add `DATABASE_URL` (the connection string) and `COLLECT_SECRET` (a long random string, for example `openssl rand -hex 32`). Keep the secret private. Rotating it only changes how the daily codes are made.
4. Deploy. Open the site, open a place, then check that a row appears in `events`.
5. Put the privacy text below on `public/privacy.html`, and change the App Store answer.

The only new dependency is `@neondatabase/serverless`. It talks to Postgres over HTTPS, which a Vercel Function needs. A plain `pg` client needs open TCP connections, which do not suit short-lived functions.

## Draft for the privacy page

Not yet on `public/privacy.html` (another PR owns that file).

**English.** We count visits to this site and to the iPhone app with our own counter. For each action we store the hour (not the minute), the action, the city, the place or route, the language, whether you came from a campaign link, the kind of device (phone, tablet or computer), the website you came from (its name only), and your country. We get the country from the server, not from your position. We also store a code that changes every day and a random code for the current page load. We cannot link them to you or follow you from one day to the next. We never store your IP address, your browser details, your exact position, or any cookie. We ignore requests from robots in our counts. We delete the data after 13 months. If your browser sends Do Not Track or Global Privacy Control, we send nothing.

**Português.** Contamos as visitas a este site e à app para iPhone com um contador nosso. Por cada ação guardamos a hora (não o minuto), a ação, a cidade, o lugar ou percurso, o idioma, se veio de uma ligação de campanha, o tipo de dispositivo (telemóvel, tablet ou computador), o site de onde veio (apenas o nome) e o país. O país vem do servidor, não da sua posição. Guardamos também um código que muda todos os dias e um código aleatório da página aberta. Não os conseguimos associar a si nem seguir-vos de um dia para o outro. Nunca guardamos o seu endereço IP, os dados do seu navegador, a sua posição exata nem cookies. Ignoramos os robôs nas nossas contagens. Apagamos os dados após 13 meses. Se o seu navegador enviar Do Not Track ou Global Privacy Control, não enviamos nada.

**Русский.** Мы считаем посещения сайта и приложения для iPhone собственным счётчиком. Для каждого действия мы храним час (без минут), само действие, город, место или маршрут, язык, пришли ли вы по ссылке кампании, тип устройства (телефон, планшет или компьютер), сайт, с которого вы пришли (только его имя), и страну. Страну мы берём у сервера, а не по вашему положению. Ещё мы храним код, который меняется каждый день, и случайный код текущей загрузки страницы. Мы не можем связать их с вами и не можем проследить вас от одного дня к другому. Мы никогда не храним ваш IP-адрес, данные вашего браузера, ваше точное положение и cookie. Роботов мы в подсчёте не учитываем. Данные удаляются через 13 месяцев. Если браузер отправляет Do Not Track или Global Privacy Control, мы ничего не отправляем.

The current page says "The iPhone app sends no analytics." That sentence is no longer true once this ships. Replace it.

## App Store privacy answer

Today the app sends no analytics, so the label should read "Data Not Collected". (`app/APP-STORE.md` does not record the current answer. Check App Store Connect.)

After this ships, answer:

- Data type: Usage Data, Product Interaction (and Other Usage Data for the page view).
- Linked to the user's identity: No.
- Used to track the user: No.
- Purpose: Analytics.

The device class and the coarse country are not an identifier and not linked to identity. Re-check the wording in App Store Connect when you submit, and note the answer in `app/APP-STORE.md`.
