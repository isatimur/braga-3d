# Learn review: how to get the Portuguese checked

Every Portuguese line in `data/learn.json` has `reviewed: false`. The learn mode stays hidden on the public site until a native pt-PT speaker has read every line. This page shows how to run that review. The reviewer needs a browser and nothing else.

## 1. Export the review page

```
npm run learn:review-export
```

It writes one HTML file, `output/learn-review/<date>.html` (`output/` is gitignored). Use `-- --out <path>` for another place. The file works offline and has no network calls.

Each row shows an id, who says the line, where and when, the Portuguese, the English and Russian meaning, and the controls **OK** or **Change**. **Change** opens a box for the corrected Portuguese and a box for the reason. The page saves progress in the browser, so the reviewer can stop and return on the same computer.

## 2. Send it

Send the HTML file. Ask the reviewer to open it, answer the lines and press **Export answers**. That downloads `learn-review-answers-<date>.json`. Ask for that file back. A partial file is fine: unanswered lines stay unreviewed.

## 3. Import the answers

Look first:

```
npm run learn:review-import -- path/to/answers.json --reviewer "Ana Silva" --dry-run
```

Then apply:

```
npm run learn:review-import -- path/to/answers.json --reviewer "Ana Silva"
```

- **OK** sets that line's `reviewed: true`.
- **Change** replaces the `pt` text and sets `reviewed: true`. It adds `{ id, old, new, reason, reviewer, on }` to a top-level `review_log` array. One log in one place keeps the lines clean. It keeps the old text for the record.
- A partial import records the reviewer and the date only in the `review_log` entries of the changes. It leaves `review.reviewer` and `review.reviewed_on` as they are. The import that completes the set sets `review.status`, `review.reviewer` and `review.reviewed_on` (today).
- The import edits only the touched text. The hand layout of the file stays. The git diff shows only the review.
- It refuses the whole file, and writes nothing, in these cases. An id is unknown. The original text no longer matches (the data changed after the export). A corrected text has a control character such as a line break. A corrected text has different `{placeholders}` than the original. A line has no `reviewed` key. The data file has a duplicate key. It lists each one. Export again to fix a stale export.
- If the fingerprint in the answers file differs from the file now, the import prints a warning and goes on. Each line is still checked against its original text.
- Before it writes, the import parses the new text again and checks it. Every `pt` must equal the old one, except the changed lines. The count of `reviewed: true` lines and `review.status` must match the summary. Then it writes `learn.json.tmp` and renames it over the file.

After a **Change**, check that the English and Russian of that line still fit the new Portuguese. The import prints a reminder. Then run `npm run verify` and commit.

## The public gate

`review.status` is `reviewed` only when every line is reviewed. The app and the data tests know only `not-reviewed` and `reviewed`. `reviewed` needs all lines done. So after a partial review the status stays `not-reviewed`, and the public site stays closed. The last import that completes the set flips the status to `reviewed`.

The review page shows a line that is already `reviewed: true` as "já revista / already reviewed", and starts it as OK. A second round then exports all lines.

## Lines with a deliberate mistake

One choice in the errand shows a wrong form on purpose ("uma galão"), to teach the right one. The page marks it and shows both forms. The reviewer marks **OK** if it is a mistake a learner would really make.

## Stable ids

An id is the path of keys, using an array item's own `id` instead of its position: `errand.choices.order-right.say`, `glossary.cafe.note`, `phrases.queria-galao.line`. Reordering the file does not break an answers file. Changing the Portuguese does, on purpose (stale check).
