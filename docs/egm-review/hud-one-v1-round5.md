# Goldfish Review Report — round 5 (final round at cap)

**Target:** `docs/specs/hud-one-v1.md` (Rev. 5, lines 1–2013)
**Mode:** REVIEW
**Date:** 2026-11-30
**Settled lists used:** `hud-one-v1-round{1,2,3,4}-resolution.md`

## Reviewer Status

| Reviewer | Standard | Status |
| --- | --- | --- |
| `design_critic` | feature-spec-standard | completed |
| `structural` | feature-spec-standard | completed |
| `implementation_readiness` | implementation-readiness-standard | completed |
| `codebase_details` | none (code check) | completed |

## Counts

| Severity | Open | of which REOPENED | Settled |
| --- | --- | --- | --- |
| 🔴 Blocker | 1 | 1 | 0 |
| 🟡 Major | 5 | 2 | 0 |
| 🟢 Nit | 15 | 2 | 0 |

**Clean round: NO.** One unsettled Blocker and five unsettled Majors.

No finding repeats the one CONTESTED item (structural-4-11, Strings
placement) or a recorded scope cut, Non-Goal or owner default at the same
scope. So no finding is settled.

Merges: implementation_readiness-5-3 (scroll resets) is merged into
design_critic-5-1 and design_critic-5-2. Two lenses found it on their own.

Severity triage: codebase_details-5-1 was filed as a Blocker under the
persona's "contradicts the code" rule. I moved it to Major. The spec states
the code wrongly and adds a redundant rule, but nothing breaks.

I checked these claims in the code myself:

*   `guide.js:286` builds the button label from the landmark name (ir-5-2).
*   `hud.css:186` already sets a 44 px phone-l tappable `tc` (cd-5-1).
*   `check-hud.mjs:1341` uses `nth-child` (cd-5-2).
*   Spec lines 78 and 513–517 fix F14 only by fitting the menu inside the
    viewport (ir-5-1).

## Prioritized Findings

### 🔴 Blockers

#### implementation_readiness-5-1: F14 fix does not move the walk menu off `rc`, so `--zero walk-menu-all` fails (REOPENED: design_critic-1-3)
*   **Lines:** 78, 513–517, 1693–1694, 149–154, 1981–1989.
*   **Discrepancy:** The audit's F14 row (`hud-integration.md:74`) reports
    that the walk menu popover covers the social `rc` column: 4 overlaps of
    up to 1 128 px² at phone-l. With 6–8 items it covers `rc` at every
    size. The spec's only F14 fix is `maxHeight` in JS plus
    `overflow-y: auto` (lines 513–517). That keeps the popover inside the
    viewport but leaves it over `rc`. `measure` (`check-hud.mjs:106-112`)
    has no occlusion test. Both the menu items and the `rc` buttons are
    visible targets (`social=1` is in `ALL_QUERY`). No rule hides `rc`
    while the menu is open; only `#hud[data-sheet]` does (`hud.css:261`,
    `:281`). So `walk-menu-all` reports `over`, and `--zero walk-menu-all`
    exits 1 in Phase 3 and in the Phase 8 G8 gate.
*   **Rationale and recommendation:** Pick one fix and write it into shell
    change 3 and the Phase 3 file list. Options:
    *   Hide `rc` while the menu is open, for example
        `#hud[data-menu] .hud-slot[data-slot=rc] { visibility: hidden }`,
        with the flag set in `openMenu` and `closeMenu`.
    *   Place the popover elsewhere.
    *   Exempt top-layer overlaps in `measure`.

    Then add a `walk-menu-learn` or `walk-menu-all` assertion for the fix.

### 🟡 Majors

#### design_critic-5-1: Guide sheet CSS turns `scrollDown()` into a no-op (merged: implementation_readiness-5-3)
*   **Lines:** 722–736 (`.guide-sheet .guide-log { flex: none; overflow: visible; … }`), CUJ 2 (320–330), Phase 2 gate (1572–1612).
*   **Discrepancy:** `scrollDown()` sets `log.scrollTop = log.scrollHeight`
    (`guide.js:252-254`, called at `:259`, `:269`, `:304`, `:363`). This
    works only while `.guide-log` is the scroller (legacy `guide.js:44`,
    `overflow-y: auto`). Under `hud` the log is `overflow: visible`, so
    `.hud-sheet-body` scrolls instead (`hud.css:240`) and `scrollDown()`
    does nothing. Each new question and answer pushes the newest reply and
    the input below the visible part of the sheet. Phone-p at peek and
    phone-l show this first. The Phase 2 gate uses one stub answer and
    checks only `openId`, the hash and `#callout`, so it passes anyway.
*   **Rationale and recommendation:** The sheet repeats F12 (content
    opens off view) and breaks CUJ 2. Name one scroller. Either keep
    `.guide-log` as the scroller inside the sheet (`flex: 1 1 auto;
    min-height: 0; overflow-y: auto`), or under `hud` have `scrollDown()`
    scroll `panel.closest('.hud-sheet-body')` or call
    `lastMsg.scrollIntoView({ block: 'nearest' })`. Add a gate step to
    `guide` and `map-guide` at phone-p and phone-l: after two stub
    answers, the last `.guide-a` and `.guide-input` both intersect the
    visible sheet-body rect.

#### design_critic-5-2: Calendar sheet CSS turns the list and card scroll resets into no-ops (merged: implementation_readiness-5-3)
*   **Lines:** 824–838 (`.calendar-sheet { flex: none; overflow: visible; … }`), 786–799 (`show()` under `hud`), CUJ 3, CUJ 6, Phase 4 gate (1744–1764).
*   **Discrepancy:** `renderList()` and `renderCard()` reset the scroll
    with `body.scrollTop = 0` (`calendar.js:148`, `:207`). Legacy
    `.calendar-body` is the scroller (`calendar.css:42`). Under `hud` it
    is `overflow: visible`, so `.hud-sheet-body` keeps its old, clamped
    offset. At phone-p peek (CUJ 6), a tap on a lower list item opens the
    card scrolled past "Back to list", the title and the dates. "Back to
    list" (`:175-179`) has the same fault in reverse. The gates open Natal,
    the first list item, so they never hit this case.
*   **Rationale and recommendation:** This repeats F12 in the sheet built
    to fix F6. Under `hud`, reset the real scroller at both sites, for
    example `(hud ? body.closest('.hud-sheet-body') : body).scrollTop = 0`.
    List both lines in the calendar section and the Phase 4 file list. Add
    a gate step: scroll the sheet body to its end, click the last
    `.calendar-item`, and assert that `.calendar-to-list` and the card
    `h3` sit inside the visible sheet-body rect at phone-p peek.

#### implementation_readiness-5-2: `map-guide` gate button text fails in en and ru (REOPENED: implementation_readiness-3-11)
*   **Lines:** 1603–1607.
*   **Discrepancy:** The gate clicks the button whose text is
    `` `${t('Показать на карте')}: Sé de Braga` `` and gives the en text as
    "Show on the map: Sé de Braga". `guide.js:286` builds the label from
    the localized landmark name
    (`landmarks[indexById.get(a.placeId)].name`), not from the stub.
    `i18n.js:82` localizes that name: en is "Braga Cathedral"
    (`src/locales/en.js:20`) and ru is "Собор Браги"
    (`data/landmarks.json:235`). Only pt matches.
*   **Rationale and recommendation:** The gate fails in two of three
    languages. Match the button by the prefix `t('Показать на карте')`
    inside `.guide-acts`, or build the expected text from the `se-braga`
    landmark data.

#### codebase_details-5-1: "Today `tc` is 40 px on phone-l" is wrong, and the new 44 px rule duplicates `hud.css:186` (REOPENED: design_critic-4-10; filed as Blocker, triaged to Major)
*   **Lines:** 557–560, 1885–1887.
*   **Discrepancy:** The spec says a tappable `tc` is 40 px on phone-l
    (`hud.css:178`) and adds
    `#hud .hud-slot[data-slot='tc'][role='button'] { min-height: 44px; }`
    in `@media (pointer: coarse)` in Phase 7. In the code,
    `hud.css:186` already sets
    `html[data-hud='phone-l'] #hud .hud-slot[data-slot='tc'][role='button'] { min-height: 44px; }`,
    and `:179-181` set 48 px on the other layouts. The 40 px at `:178`
    applies only to a `tc` that is not a button.
*   **Rationale and recommendation:** The "today" claim is false, and the
    Phase 7 rule adds nothing. Correct the claim, cite `hud.css:186`, and
    drop the new rule from Phase 7 and its file list. Keep the "≥ 44 px on
    touch" gate assertion as a regression check.

#### codebase_details-5-2: Phase 3 breaks the `openCadMenu` gate helper, and the spec does not list it
*   **Lines:** 493–522, 1673–1692.
*   **Discrepancy:** Phase 3 draws `<p class="hud-menu-group">` and
    `<p class="hud-menu-note">` as children of `#hud-menu`.
    `openCadMenu` (`check-hud.mjs:1338-1341`) finds the Caderneta's index
    among `#hud-menu [role^=menuitem]` nodes, then clicks
    `` `#hud-menu [role^=menuitem]:nth-child(${i + 1})` ``. `nth-child`
    counts every sibling, the new `<p>` nodes too. The caderneta and
    festas gate states run with `festas=1&unreviewed=1`, so the festas
    note and the "Play" title come before the Caderneta item. The selector
    then hits the wrong node or none, and the Phase 3 regression gate
    (Phase gates item 2) fails.
*   **Rationale and recommendation:** Add a fix to the Phase 3
    `check-hud.mjs` list: click by text, or by index into the
    `[role^=menuitem]` NodeList, not by `nth-child`.

### 🟢 Nits

#### design_critic-5-3: `createStore` does not build `known`
*   **Lines:** 1801–1803, 901.
*   **Discrepancy:** Line 1801 says "a new `known` Set (as `createStore`
    builds it)". The caller builds the Set and passes it in;
    `createStore(storage, known)` only reads it (`learn-core.js:191-205`).
*   **Rationale and recommendation:** Say "a new `known` Set built as
    `createLearn` builds it, passed to a fresh `createStore` over the same
    storage". Then the test author does not start from an empty Set.

#### implementation_readiness-5-4: Are the `--zero` lists cumulative?
*   **Lines:** 1370–1371, 1618, 1693, 1762, 1932.
*   **Discrepancy:** Each phase names only its own rows. Read literally,
    Phase 3 stops guarding `guide-all` and Phase 4 drops `walk-menu-all`.
*   **Rationale and recommendation:** Say whether each phase's `--zero`
    list includes every earlier row.

#### implementation_readiness-5-5: G3 and Phase 3 disagree on when `walk-menu-all` is zero
*   **Lines:** 117–118, 1693.
*   **Discrepancy:** G3 says "zero from Phase 7"; Phase 3 already zeroes
    it.
*   **Rationale and recommendation:** Make the two lines agree.

#### implementation_readiness-5-6: Phase 0 expects F9, which report mode cannot show
*   **Lines:** 1509, 1389, 1899–1901.
*   **Discrepancy:** Phase 0 expects F1–F9. Report mode starts the social
    server without bots, so F9 (name tags as targets) cannot appear.
*   **Rationale and recommendation:** Expect F1–F8 in Phase 0, or say that
    F9 shows only in gate mode from Phase 7.

#### implementation_readiness-5-7: Some new menu and objective styles are not given
*   **Lines:** 430, 1639–1640, 1885.
*   **Discrepancy:** `.hud-menu-group`, `.hud-menu-note` and
    `.hud-objective-more` have no font, size or colour. Only the icon rule
    is exact.
*   **Rationale and recommendation:** Give the font, size (≥ 12 px) and
    colour, as the spec does for `.hud-foot`.

#### implementation_readiness-5-8: F17 code has a wrong anchor and a missing unsubscribe
*   **Lines:** 1081–1094.
*   **Discrepancy:** "After the chat panel is built (`:307`)" points into
    the template string; `chat` is first assigned at `social.js:360`. Also,
    `hud.onLayout(edges)` is never unsubscribed.
*   **Rationale and recommendation:** Anchor the code after `:374`. Say
    whether social's `dispose` removes the `onLayout` listener.

#### implementation_readiness-5-9: The "+n" announce needs the previous state captured
*   **Lines:** 550–556.
*   **Discrepancy:** The comparison needs the previous item, text and n
    before `objShown = null` (`hud.js:303`). The spec does not name a
    local that holds them.
*   **Rationale and recommendation:** Name the local, or add the
    comparison to the snippet.

#### implementation_readiness-5-10: Phase 6 does not name the word's selector
*   **Lines:** 1863.
*   **Discrepancy:** "The word in Roboto Flex at its current size" names no
    selector or file rule (probably `.learn-word-pt` in `learn.css`).
*   **Rationale and recommendation:** Name it. This can wait, since Q9's
    spike rewrites Phase 6 in Rev. 6.

#### codebase_details-5-3: Line offsets
*   **Lines:** 655, 165, 1433, 1437, 1033, 232.
*   **Discrepancy:**
    *   The `o.el.remove()` branch is `hud.js:446` (`:445` is the `if`).
    *   The probe-roots choice is `check-hud.mjs:392`, not `:388`.
    *   The Caderneta `dispose` is `caderneta.js:290-295`, not `288-294`.
    *   The bots' 30 s re-arm is `social-dev-server.mjs:325`, not `:324`.
*   **Rationale and recommendation:** Fix the cites.

#### codebase_details-5-4: Order table, Phase 5 row leaves out Phase 2's `main.js` edits (REOPENED: structural-4-3)
*   **Lines:** 1326.
*   **Discrepancy:** The row lists `main.js` under (1, 4). Phase 2 also
    edits `main.js` (line 1565).
*   **Rationale and recommendation:** Write (1, 2, 4). The linear chain
    does not change.

#### codebase_details-5-5: `.hud-foot` specificity list is incomplete
*   **Lines:** 578–581.
*   **Discrepancy:** The list leaves out `#hud-sheets .fc-foot`
    (`caderneta.css:51`). The proposed selector still wins.
*   **Rationale and recommendation:** Add it for completeness.

#### codebase_details-5-6: `createAvatars` described in the present tense
*   **Lines:** 1069–1072.
*   **Discrepancy:** The text reads as current state. Today the code always
    creates a `<button>` (`social-avatars.js:48-53`).
*   **Rationale and recommendation:** Write "becomes" or "will key on".

#### structural-5-1: A wrapped `+` starts a nested list item
*   **Lines:** 946–947.
*   **Discrepancy:** Line 947 starts with `` + id`) ``. CommonMark reads it
    as a nested list item, which splits the `'p:' + id` code span: the key
    format of `ptKeys`.
*   **Rationale and recommendation:** Re-wrap so `'p:' + id` stays on one
    line.

#### structural-5-2: Change log Rev. 4 makes R3 unclear
*   **Lines:** 31.
*   **Discrepancy:** The row says R3 goes with D14 (name tags), then calls
    R3 and R4 "the lazy calendar chunk".
*   **Rationale and recommendation:** Say R3 = name tags (D14) and R4 =
    lazy calendar chunk.

#### structural-5-3: Order table is unclear on whether "0–7" includes 5a (REOPENED: structural-4-3)
*   **Lines:** 1329–1330.
*   **Discrepancy:** Phase 6 writes "0–5, 5a" and Phase 7 writes "0–6 (not
    5a)", but Phase 8 writes only "0–7". The rollback rule (1276–1282)
    reads this column.
*   **Rationale and recommendation:** Write "0–7 (not 5a)", or state once
    that a range never includes 5a.
