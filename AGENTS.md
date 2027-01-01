# AGENTS.md — working notes for Petdoku

Reference for anyone (human or AI agent) picking this project up. The README describes the game for players
and deployers; this file describes how the code is put together and what to watch out for when changing it.

## What it is

Petdoku is a mobile-first daily region puzzle ("queens" style). Place one pet in every colour region, row
and column; pets may not touch, even diagonally. Every board has exactly one solution.

- Live: https://petdoku101.web.app (main). https://petdoku-101.web.app only redirects to it (302, path and query kept; hosting entry in `firebase.json` has no public files). Deploy it with `--only hosting:petdoku-101`; `--only hosting` does both.
- Repo: https://github.com/navs7/petdoku101 (branch `main`)
- Stack: vanilla JS ES modules, plain CSS, no build step, no framework, no dependencies. Firebase Hosting,
  Anonymous Auth and Firestore (modular SDK loaded from the CDN).

## Commands

```powershell
npm run dev            # static server on http://localhost:5173 (add ?demo to use the offline localStorage backend)
npm test               # verify-season, verify-score, verify-compare, verify-mystery (instant), verify-puzzles (about 11 minutes; add --full to the script to recheck every Hard board's earlier attempts) then verify-hints (seconds)
npm run test:rules     # firestore.rules against the emulator (Java 17+, uses firebase-tools@13 via npx)
npm run build:mystery  # regenerate public/mystery.json (about 3 minutes; never after launch without a new seed version)
npm run build:puzzles  # regenerate public/puzzles.json (several minutes on worker threads; only when seeds, sizes or difficulty bands change)
firebase deploy --project petdoku-101 --only hosting                   # both sites
firebase deploy --project petdoku-101 --only hosting,firestore:rules   # when firestore.rules changed
firebase deploy --project petdoku-101 --only firestore:indexes         # when firestore.indexes.json changed: this first, then wait until they are built, then hosting
```

Deploy rules together with hosting whenever leaderboard ids or entry fields change, otherwise new
results are rejected by the old rules.

## Files

| File | Role |
|---|---|
| `public/index.html` | Shell page; loads `js/app.js` |
| `public/mystery.html`, `public/js/mystery.js`, `public/css/mystery.css` | The second game, Petdoku Mystery, at `/mystery` (see its section) |
| `public/js/mystery-rules.js` | Mystery clue meanings, wording, deduction engine, bands, scoring; no DOM |
| `public/js/mystery-intro.js` | Mystery's first-visit story and colour surge |
| `public/js/mystery-art.js` | Mystery furniture (SVG) and floors |
| `public/mystery.json` | Mystery boards: `easy`, `moderate`, `hard`, 365 each |
| `scripts/mystery-gen.js`, `scripts/build-mystery.js`, `scripts/verify-mystery.js` | Mystery generator (not shipped), bank builder, checks |
| `public/js/ui.js` | Shared by both games: icons, toast, sheets, back-gesture layers, theme, share sheet, onboarding, how-to slides |
| `public/js/app.js` | All UI and game logic: screens, board, taps, hints UI, results, share, leaderboard, how-to |
| `public/js/puzzle.js` | Seeded generator, solver, difficulty bands (`BANDS`, `generateGraded`), daily schedule (`levelFor`), level configs (`DIFFS`, `configFor`), scoring (`scoreFor`) |
| `public/js/grade.js` | Difficulty grade of a board (`gradePuzzle`): solves it with the hint engine and counts the kinds of step needed; no DOM |
| `public/js/stats.js` | Screens both games share: Compare sheet (`compare`), Me page (`mePage`), `levelOf`, unlocked badges, Google link. Each game passes in its badges, ranks and wording |
| `public/js/compare.js` | Head-to-head maths (`h2h`, `dir`, `rel`); no DOM so `scripts/verify-compare.js` can test it |
| `public/js/hints.js` | Pure hint engine (`nextHint`, `applyHint`); no DOM so scripts can test it |
| `public/js/backend.js` | Two backends with one interface: local demo (localStorage) and Firebase |
| `public/js/pets.js` | SVG sprite for the nine animals (`dressPets` redraws it with accessories) |
| `public/js/periods.js` | Season calendar (`THEMES`, `seasonOn`) and the weeks, months, seasons and years that lists add up (`periodOf`, `justEnded`); no DOM |
| `public/js/champs.js` | Shared by both games: Ranks filter row with the More menu, period bar, cached `totals`, champions banners and podium on Home |
| `public/js/season.js` | Seasonal themes: look for a day (`seasonFor`), pet accessories, decoration layer; also the solve shower (`celebrate`, all year) |
| `public/js/firebase-config.js` | Public web config and the App Check site key (both public by design; `firestore.rules` and App Check protect the data) |
| `public/css/app.css` | All styles; colour tokens on `:root`, dark mode via `prefers-color-scheme` |
| `public/puzzles.json` | Pre-built boards: `easy`, `moderate`, `hard`, `time`, 365 each (`BANK_SETS`); `old.<set>.<puzzle number>` holds boards of earlier days that were played on an older set (1 to 21 Nov 2026) |
| `scripts/serve.js` | The local static server behind `npm run dev` |
| `scripts/build-puzzles.js` | Writes `puzzles.json` |
| `scripts/verify-puzzles.js` | Checks every stored board: size, unique solution, matches the seeded generator, inside its difficulty band |
| `scripts/verify-hints.js` | Solves every board using hints only; fails on any unsound step |
| `scripts/verify-score.js` | The score breakdown adds up to `scoreFor` |
| `scripts/verify-compare.js` | Head-to-head maths: wins, ties, run of wins, per-game tally, radar scale |
| `scripts/verify-season.js` | Season dates, leaderboard periods, champions days, a player's season (goals, badges, recap days), the indexes `totals` needs, greetings, an accessory for every pet |
| `scripts/verify-rules.js` | Allowed/denied cases for `firestore.rules`, run inside the Firestore emulator |
| `firestore.rules` | Username registry, profiles, create-only daily results |
| `firebase.json` | `hosting` is an array (one entry per site); JS/CSS are served `no-cache` |

## Game model

- **Puzzle number** = day of year (1–365; 31 Dec in a leap year reuses 365). `levelFor(dateKey)`.
- **Games per day** (each is separate: own saved state, own 3 lives, own result, own leaderboard):
  - Score Attack `easy` 6×6, `moderate` 8×8, `hard` 10×10 — ranked by score
  - Time Attack — one board, 8×8 or 10×10 chosen at random per puzzle number (size cycled 6–10 before 21 Nov 2026) — ranked by adjusted time
- In code, `mode` is `'level'` (Score Attack) or `'time'`; Score Attack also carries `diff`
  (`easy|moderate|hard`). `slot(mode, diff)` gives the storage/leaderboard name: `level_easy`,
  `level_moderate`, `level_hard`, `time`.
- **Cell values**: `0` empty, `1` white ✕ note, `2` correct pet (locked), `3` wrong pet shown as red ✕ (locked, cost a life).
  A placed pet is judged against the unique solution, never against rule conflicts.
- **Input**: single tap toggles a white ✕; a second tap on the same tile within 350 ms places a pet.
  Undo and Clear only touch white ✕ notes.
- **Clock and pause**: only the player stops the clock: the timer button (`#pb`), Rules, or Back (`quitGame` saves the game paused).
  Nothing pauses on blur, visibility change or hint view (the owner asked for this: a board seen in the recent-apps view must cost time).
  `tick()` counts `Date.now()` differences, so frozen or closed pages still count; saves carry `at` and `paused`, and `startGame` adds the
  gap to a save with `paused: false`. Call `tick()` before changing `G.paused` or finishing a game. `G.ms` is capped at 86,400,000 (rules).
  `.board.paused` hides every cell, colours included.
- `paint()` redraws every cell, so one-off animations (`pop`, `bad` shake) are tied to `G.pop`. Anything longer or larger than a cell is
  an overlay in `.board-wrap` (`sparkle`, `praise`): under 0.7 s for the sparks, no pointer events, removed when done and on pause.
  Only a pet the player places gets them, not a hint-placed one and not the last pet.
- **Finale** (`finale` in `app.js`): once `G.done` nothing repaints the board, so the solve animations live in the cells (ripple, hopping
  pets) plus a badge and `celebrate()`. Delays scale with board size to finish within `FINALE_MS` (1600), when the result sheet opens
  (timed from the solve, so the leaderboard write is not added on top). The badge goes when the sheet opens; `go()` removes a shower
  still in flight.
- **Lives**: 3 per game. Third wrong pet ends that game for the day (ranked days only; past days are practice and can be retried).
- **Extra life** (`extraLife` in `periods.js`, tested by `verify-season.js`): after every 10 days in a row with a ranked solve, inside one season, the next day has one. Nothing after day 50 (owner's decision).
  Each game counts its own days, which can be fewer than the flame number (that one also counts days before the season). Petdoku: `G.lives` is 4 (`livesOn`), scoring is unchanged,
  a win can have 3 wrong pets (`firestore.rules`), and leaderboard rows and shared messages still show three hearts. Mystery has no lives: the first wrong answer of each case is free and
  not counted (`G.free`). The strip on Home is `lifeBanner` in `stats.js`; on days 1 to 3 of a season it announces the reward to everyone. The season card on Me shows the progress
  (`lifeProgress`, `lifeRow`), hidden once too few days are left. Worked out from local results; the database does not check that it was earned.
- **Scoring** (`scoreFor`): Score Attack = base (300/550/800) + speed bonus up to 200 − 50 per wrong pet − 75 per hint, minimum 50.
  Time Attack = solve time + 15 s per wrong pet + 30 s per hint. Stars: Score Attack by wrong pets + hints (0 → 3, 1–2 → 2, else 1);
  Time Attack by adjusted time (under 1:30 → 3, under 4:00 → 2, else 1).
- **Difficulty** (`grade.js`, `BANDS` in `puzzle.js`): a level is defined by the reasoning its boards need, not only by size.
  - `eyeSolve(p, lines)` solves with visible steps only: a unit with one open square (pet); a colour whose open squares sit in one
    line (`colour`); with `lines`, a line whose open squares are one colour (`line`). No look-ahead.
    **Easy** (`easy4`) = solved by `eyeSolve(p, false)` with ≤ 2 colour steps and ≤ 1 before the first pet.
    **Moderate** (`moderate4`) = solved by `eyeSolve(p, true)` with 3–8 colour + line steps.
  - `gradePuzzle` also plays the hint engine from an empty board: `tier` (hardest step kind: single, c1, block, c2, c3, reveal), `score`
    (weighted step count), `opening`. **Hard** = tier c2 or c3, score ≥ 20. The first bands `easy` (tier ≤ c1) and `moderate` (tier block,
    score 6–18) remain only for the boards of 21 Nov 2026. No band accepts a `reveal`.
  - `generateGraded` tries seeds `<seed>-0`, `<seed>-1`, … (up to `GRADE_TRIES`) and keeps the first board in the band; the attempt
    number is stored as `a` in `puzzles.json`. Time Attack uses the band of its size (8×8 `moderate4`, 10×10 `hard`).
  - The owner's requirement: Easy and Moderate must be deducible by looking at the board, not by working out consequences.
- **Hints** (`hints.js`): one logical step at a time — `cross` (free), `single`, `confine`, `block`, rare `reveal`.
  A hint never shows more than one pet and never guesses. Charged at most once per pet.
  The app calls `nextHint` with `eye: true` on boards up to 8×8 (Easy, Moderate, 8×8 Time Attack): the visible steps (colour in one
  line, then line of one colour) are tried before anything needing look-ahead, and by-eye boards never need more (`verify-hints.js`
  checks this). The default order without `eye` is what `grade.js` measures; leave it alone.

## Petdoku Mystery (`/mystery`)

"Who took the treats?": place N pets, one per row and column, from one clue each. The treats' owner shared a room with exactly one
other pet, the thief. The idea is common to clue-placement puzzles; art, names, wording and boards are our own and must stay so.

- **Launched** on 1 January 2027, 6:00 IST. Petdoku's Home has a banner for it (`mysteryBanner` in `app.js`) until 10 January 2027 (`MYSTERY_BANNER_END`, owner's decision) and a permanent link in the footer. Boards start on 25 Dec 2026
  (`START`); days before today are practice. Leaderboards start at `LAUNCH`.
- **Levels**: Easy 6×6, Moderate 7×7, Hard 9×9. Board = `mystery.json[level][levelFor(date) - 1]`. No generator ships, so a failed
  download shows a Retry screen.
- **Never rebuild `mystery.json` with other seeds, bands or engine steps once a day has been played**; add a new seed version with a start
  date instead. Clues are stored as data, so `phrase` (wording) can change at any time.
- **Engine** (`nextStep`): tier 1 (Easy) a pet, row or column has one square left, or "the only pet on"; tier 2 (Moderate) a clue about a
  placed pet, a pet locked in one line, owner's-room steps; tier 3 (Hard) clues between unplaced pets, two pets in two lines, a line only
  one pet can use. `solveAll` is a separate plain search used to check it.
- **Look** (owner's requirement: must not feel like Petdoku): own colour tokens on `#mystery` in `mystery.css` (they outrank the seasonal ones), a night
  house on the home screen and one case folder per level (`levelCard`). The lamps animate opacity only and stop under `prefers-reduced-motion`.
- **Placements are not judged until Submit.** A wrong Submit costs 75 and never says which pet is wrong; the same answer twice costs once.
  Two pets in one row or column are turned red only after a wrong Submit, until the board changes.
  Hints compare placements with the solution first (charged once per pet and square, `badPaid`), then run the engine on the correct pets and `G.out` (what earlier
  hints ruled out), never on the player's notes; charged once per pet placed.
- **The owner is always the player's own animal** (`withOwner`, applied in `boardOf`): it swaps with the pet that had that animal. So players
  see different names on the same board; everything stored goes by pet number. Never put a pet's name in shared text.
- **Give up** (`askGiveUp`, `reveal`): shows the solution, saves no result. On a ranked day `purr:myst:quit:…` locks the case until the date
  changes (this browser only); practice can be tried again.
- **First visit** (`mystery-intro.js`, end of `mystery.css`): a 15 second story over the loading page, then circles of colour and a growing hole (`--hole`, a mask) uncover it. One CSS timeline; the surge waits for the last
  animation (`getAnimations`), so nothing in it may repeat forever. Shown once per browser (`purr:myst:seenIntro`), not under `prefers-reduced-motion`; Skip and Back end it. `?intro` replays it on test hosts. How to play opens after it, then once a popup that points to the calendar for practice (`practiceTip`).
- **Solve** (`caught`, then `resultSheet`): the animation takes `CAUGHT_MS` and the result sheet opens then, without waiting for the server. Rank and new badges fill in once the
  result was sent; a result already ranked on another device replaces the one shown; closing the sheet early redraws the tab when the sending ends.
- **Undo** restores a snapshot of pets, notes and crosses (`change()`), one per action.
- **Backend**: `createBackend(MYSTERY)`. Results in `mysteryDays/{date_level}/solves/{uid}`, stats in `mysteryStats/{uid}` (numbers and dates
  only; names come from `users`). Petdoku's totals are never touched. The results collection must not be called `entries`: Compare and
  history read every collection with that name.
- **Limits**: `MAX_WRONG` / `MAX_HINTS` (200) must match `MYSTERY.maxWrong` and `firestore.rules`. `scoreMystery` is mirrored in `validSolve`.
- **Storage**: `purr:myst:hist:<uid>`, `purr:myst:game:<uid>:<level>:<date>`, `purr:myst:quit:<uid>:<level>:<date>`, `purr:myst:seenHowTo`, `purr:myst:seenIntro`, `purr:myst:badges:<uid>`; demo only: `purr:myst:entries:<dayId>`,
  `purr:myst:stats`.
- `firebase.json` rewrites `/mystery` before the catch-all; `scripts/serve.js` does the same. The page uses absolute asset paths.
- **Me and Compare** use `stats.js`, as in Petdoku, with Mystery's own `badges`, `TITLES` and levels; both read `mysteryStats` and `solves`
  only (`entriesOf` and `profile` in `backend.js` follow the game). Badges count ranked results; keep their number a multiple of four (16 plus the 12 from `seasonBadges`).
- **Restore** (`restore`, every start): when this browser holds fewer sent ranked results than `S.me.solved`, all are fetched with
  `entriesOf` and the server's copy wins; the same happens when a result is refused because another device sent one first (`isMissing` in `compare.js`, `mergeResults` in `mystery-rules.js`, tested by `verify-mystery.js`). No Google flag is needed.
- Compare keeps results for 5 minutes; `send` in both games must call `forgetEntries`.
- The `solves` collection-group queries need their rule in `firestore.rules` and their entries in `firestore.indexes.json`. The emulator
  does not enforce indexes, and `entriesOf` hides a missing (uid, date) index by reading everything: check with `firebase firestore:indexes`.
- Not built: levels (`Lv`) in leaderboard rows.

## Screens (all in `app.js`)

- **Home** (`home`): Score Attack card (progress "N of 3 solved", day's total points) opens the level list
  (`pickLevel`); Time Attack card opens its game. `open(mode, date, diff)` routes to the result sheet,
  the out-of-lives sheet or the board.
- **Leaderboard** (`ranks`): one row of filter chips (`.filt`, `data-f`): Easy, Moderate, Hard, Time, then **More** (`filters`, `bindFilters`
  in `champs.js`): Weekly, Monthly, Season, Yearly, All-time. The More menu sits outside `.filt`, whose sideways scroll would cut it off.
  The period lists add up points from every game, with arrows to earlier periods (`S.rank.at` is a day inside the one shown).
  The three level chips set `S.rank.tab = 'level'` plus `S.rank.diff`. Date is chosen with arrows, a
  swipeable day strip (up to 60 days) or the date button, which opens a month calendar (`pickDate`).
  Lists come from `boardFor(date, mode, diff)`. Score Attack rows show solve time, hearts left and hints (only when above zero);
  Time Attack rows show hearts left and hints.
- **Period totals** (`totals` in `backend.js`): nothing is stored per period. Players with `lastDate >= from` are listed, and the server adds up
  each one's results (`getAggregateFromServer`, sum and count), so past periods work and late results count. Cost: about two reads per
  active player per list; `champs.js` keeps a list for five minutes. Each champions banner loads one to four lists per visitor a day, so past about 60
  active players it can use up the free 50,000 reads a day: store the winners or running totals then. Needs the
  (`uid`, [`diff` or `mode`,] `date`, `score`) indexes in `firestore.indexes.json`: deploy those and wait until they are built **before** hosting.
  The emulator does not enforce indexes.
- **Banners on Home** (`banners(tall, slim)`, `bindBanners` in `ui.js`, `.caro` in `app.css`): one row at the top of both Home screens. Podiums are tall (242 px), the others slim (74 px; owner's decision). On days with a
  podium every slide is tall and the slim ones are stacked in a last slide, "What's new"; otherwise one slim banner a slide. The Mystery banner is always in the first slide (owner's decision: players did not reach the third) and has two looks: with podiums and no extra-life strip it is a tall slide of its own (`.caro.tall > .mb`), else slim; "What's new" then comes first too. The height must never change while it slides, or the Play buttons move under the finger.
  It slides every 4 seconds and is a circle (owner's decisions): the slides are stacked in one grid cell and `bindBanners` moves them with `transform`, so there are no copies, also with two slides. Slides out of view are `inert`. The timer is the CSS animation that fills the active dot (`animationend`), so holding the animation holds the row; a touch starts it again, and
  choosing a level stops it until Home opens again. The row has `touch-action: pan-y`: without it a right swipe leaves the page in Chrome. Podiums show a spinner (`LOADING`) until their list arrives. Mystery's house is lower on days with a podium.
- **Champions** (`champBanners`, `bindChampions` in `champs.js`): a banner for the year, season and month that ended one to three days ago (`justEnded`), with a podium and
  level buttons, starting at the first level someone finished. The year has no buttons: one podium with every game added up, as in Ranks, Yearly (owner's decision). The day's top three are in `purr:champs:<pet|myst>:top`. No results or no connection: the banner goes.
- **Score breakdown** (`scoreParts` in `puzzle.js`, `calcHtml` in `app.js`): shown on the result sheet and under a tapped leaderboard row (not All-time). Speed bonus is derived from the stored score so lines always add up; `scripts/verify-score.js` checks that.
- **Loading state** (`runner()`): pets hopping across a lane above an indeterminate bar; on `/mystery` a magnifying glass over dark pets (`.seek`), also as its start and case loading screen. `load()` shows it
  only for a list not yet seen and only if the fetch takes longer than 150 ms, and a token guards against stale
  responses. Static under `prefers-reduced-motion`.
- **Leaderboard loading**: `rankSeen` keeps each fetched list for the page visit. A seen list is drawn at once,
  refetched, and redrawn only if it changed. Rows are drawn before `points()` returns; `tagLevels` then adds the
  `Lv` tags in place so an open score breakdown stays open. The result sheet's rank lookup does not use this cache, and submitting a result clears it.
- **Compare** (`compare` in `stats.js`, `h2h` in `compare.js`): no friend list (a friends/requests feature was built and then removed; its Firestore documents, if any, are unreachable since the rules no longer match them). Any player can be compared: an opened leaderboard row has a "Compare with @name" button (hidden on your own row) and an All-time row opens the comparison directly. `compare` loads both players' results with `S.be.entriesOf(uid, from)` through `entriesSince` (kept 5 minutes per player; a collection-group query on `uid` plus `date >= from`, so it needs the composite index in `firestore.indexes.json`; without the index it falls back to reading everything and filtering) and the other player's current profile with `S.be.profile(uid)`. `h2h` (in `public/js/compare.js`, no DOM, tested by `scripts/verify-compare.js`) does the maths: shared boards matched by date and game, compared by `sortKey`, wins, per-game tally, run of wins, per-side averages and per-day points. The sheet has an SVG radar and area chart (no libraries; motion skipped under `prefers-reduced-motion`). Everything read goes through `cleanUser` / `cleanEntry`.
- **Me** (`me`, drawn by `mePage` in `stats.js` for both games): level ring from `totalPoints` (`levelOf`: level L starts at 400 x (L-1)^2; `RANKS` names), streak card with a 7-day strip, season card, one row of four badges and one of four stats (**More** opens the rest in a sheet), How to play card. Each game passes its ranked results as `rows` (`date` and `game` added) and its words as `KIT`; all numbers are worked out in `stats.js`. Badges: 20 in `badgeList` plus 12 from `seasonBadges` (add one by adding a row; keep the number a multiple of four; the sixth field marks a season badge). A dot marks new ones, tracked in `purr:badges:<uid>`; tap shows the rule via `data-bdg`. Badges come from `hist()` (ranked only), so they depend on local history (`restoreHist` after a sign-in, and at a start where `isMissing` finds fewer sent results than `S.me.solved`). The leaderboard rows show `Lv N` from `S.be.points(uids)` (one `in` query per 30 players; the all-time tab reuses its own totals).
- **A player's season** (`periods.js`, tested by `verify-season.js`): `seasonTally`, `GOALS`, `seasonBadges`, `recapSeason`. Worked out from local results on every draw; nothing is stored or read from the server. Days count within one season of one year. The goal texts are in each game's `KIT`: change them together with `GOALS`. `seasonRecap` (`stats.js`) opens from the season card and from the season podium on Home.
- **Result sheet** (`resultSheet(mode, date, rec, fromHome, diff, fresh)`): the rank line is a highlighted box (`.rankbox`, gold for the top three); `fresh` lists badges this solve unlocked (`checkWin` compares `earnedBadges()` before and after saving the result) and shows them in a green "unlocked" box; a "Keep your progress" box for unlinked players until `SAVE_PROMO_END` (9 Dec 2026), stars with a one-line explanation (`starNote`), hearts, three facts
  (score or final time, solve time, hints used), rank, Share, See leaderboard, Other levels (Score Attack), Done.
- **Share** (`share` → `copyText` + sheet; `shareText(date, mode, diff)` builds the text): the message is copied to the
  clipboard on tap, then a sheet shows it with Share via… (only where `navigator.share` exists) and Copy message. One game per message. Score Attack without a `diff` (the home
  card's share icon) produces a summary of the day's three levels with a total.
- **How-to** (`HOW` slides, `slides` in `ui.js`): a tall `sheet()`; tap the right half to go on, the left half to go back, no Next button (owner's requirement). Nine slides (the seasons one, `SEASON_SLIDE` in `stats.js`, is shared with Mystery); update the "Four puzzles every day" and hint slides when modes or costs change, and the last one ("Keep your progress") when the Google sign-up changes.

## Seasons

- Seven seasons of 50 days from 2 January (`THEMES` in `periods.js`): Frost, Blossom, Mango summer, Monsoon, Jungle, Harvest, Lanterns. They end on
  17 December (16 in a leap year). Then Christmas to 27 Dec and New Year 28 Dec to 1 Jan. The first season starts on 2 Jan 2027. All by today's local date (not the date of the puzzle being played).
- `refreshSeason()` runs at boot, in `go()`, on visibility change and at midnight on any tab (not during a game or under a sheet); `applySeason` returns early when nothing changes.
  `?season=<id>` (any id in `SEASONS`, or `off`) overrides the date for previews.
- Colours: `:root[data-season]` token blocks at the end of `app.css` (light and dark). Board region colours never change.
- Pets: accessories are drawn inside the `#pet-N` symbols, so every pet changes at once. Each animal has a hat and neck position in
  `FIT`; shapes must stay inside the 64×64 box (symbols clip). A new animal needs a `FIT` entry.
- A season is one entry each in `THEMES`, `COSTUMES` and `BITS` (what falls), its colour blocks in `app.css` (light, dark twice) and a shape under `.fx`.
  `/mystery` keeps its own colours and takes only the accessories and decorations.
- Performance rules (owner's requirement: no heavier loading or play): no images, fonts or libraries; one decoration layer outside `#app`
  with transform and opacity animations only; hidden while a board is open (`body.playing`); it stops above `.nav` because of that bar's
  `backdrop-filter`; no animation inside board cells during play (`paint()` would restart it); off under `prefers-reduced-motion`.

## Storage

localStorage (per browser):

| Key | Content |
|---|---|
| `purr:hist:<uid>` | `{ [date]: { level_easy, level_moderate, level_hard, time } }` result records |
| `purr:g2:<uid>:<slot>:<date>` | saved in-progress game (`at` = time saved, `paused` = clock stopped) |
| `purr:lost:<uid>:<slot>:<date>` | out-of-lives marker (ranked games only) |
| `purr:settings`, `purr:seenHowTo` | preferences |
| `purr:restore` | uid that signed in with Google on `/mystery`; Petdoku runs `restoreHist` for it on its next start, then removes it |
| `purr:theme` | `light` or `dark`, set by the sun/moon chip next to the streak on Home; absent = follow the phone (`applyTheme` in `app.js` sets `data-theme` on `<html>`; the click handler wraps it in `document.startViewTransition` so the new theme spreads from the button as a growing circle, skipped under `prefers-reduced-motion` or where the API is missing; `app.css` has a `[data-theme="dark"]` copy of every dark block) |
| `purr:users`, `purr:me`, `purr:entries:<dayId>` | demo backend only |

Firestore: `usernames/{name}`, `users/{uid}`, `days/{YYYY-MM-DD_<slot>}/entries/{uid}` (create-only; `sortKey` ascending = rank).

**Legacy data.** Until 21 November 2026 Score Attack was a single fixed-size board per day, stored under plain
`level` (hist key, lost key, and `days/{date}_level`). `recOf`, `lostOf`, `boardFor` and `lvlCfg` in `app.js`
fold those into the nearest new level (`legacyDiff`) and label them with their old size. Records without a
`diff` field are legacy. Do not remove this without deciding what happens to those results.

## Security model

Sign-in is anonymous, so treat every Firestore document written by another player as hostile input.

- **Never put a remote field into `innerHTML` raw.** `backend.js` returns leaderboard rows through `cleanEntry` /
  `cleanUser`, which rebuild each record from known fields with known types and ranges. A new field must be
  added there (and to the rules) before it is displayed. `pet()` also ignores anything that is not a valid animal index.
- **`firestore.rules` mirrors the app's payloads exactly** (`keys().hasOnly`, types, ranges, the score formula).
  If you change what `checkWin` submits, what `createProfile` writes, or `scoreFor`, change the rules and
  `scripts/verify-rules.js` in the same commit, run `npm run test:rules`, and deploy rules with hosting.
- Profile stats only change in a batch with a new result; the profile's `lastGame` field names that result so the rules can check it.
- **Submitting** (`send` and `resend` in `app.js`, `submit` in `backend.js`): `submit` is a transaction that reads the profile from the server,
  so another tab or device cannot make the stats stale, and it fails rather than queues when offline. `lastDate` is the puzzle's date, not the
  send date. History records get `sent: true` once the server has them; `resend` (boot, back to the tab, back online) retries unsent ranked
  ones from the last three days, oldest first. The rules accept about one day either side of the server's date. A result sent after a newer
  day was recorded keeps `lastDate` and `streak` as they were (a streak already reset by the missing day is not repaired).
- **Google sign-up** (optional): `link()` keeps the anonymous uid; `signIn()` on onboarding returns to an existing player and `restoreHist()` rebuilds
  `purr:hist` from the player's ranked entries (`history()`, collection-group query on `uid`, so the rules have a `/{path=**}/entries/{uid}` read
  and `firestore.indexes.json` an `entries.uid` override; deploy `--only hosting,firestore`). Needs Google enabled in the console. The two hosting
  sites are separate origins, so an anonymous account does not carry between them. If a browser blocks the popup, `link`/`signIn` fall back to a redirect (flag `purr:oauth` in sessionStorage, handled in `init()` via `getRedirectResult`); `authDomain` is set to the page's own `*.web.app` host for that, so each host's `/__/auth/handler` must be an authorised redirect URI in the Google Cloud OAuth client. In-app browsers (Facebook, Instagram...) are refused by Google; the app shows a message instead. Not restored: in-progress boards, practice results, lost markers.
- Not solved: scores are client-computed and solutions ship in `puzzles.json`, so a plausible fake result is
  still possible.
- **App Check is enforced for Cloud Firestore** (reCAPTCHA Enterprise; public site key in `appCheck` in
  `firebase-config.js`). `startAppCheck` in `backend.js` must run before Auth or Firestore are used; with an
  empty `siteKey` it does nothing, which would now lock the app out of Firestore. Consequences:
  - `npm run dev` without `?demo` reaches Firestore only with a registered debug token (the console prints one
    on localhost; add it under App Check → Apps → Manage debug tokens). `?demo` and the emulator tests are unaffected.
  - A new hosting domain must be added to the reCAPTCHA key's domain list, or that site cannot load data.
  - Enforcement is a Firebase console switch (App Check → APIs). Authentication is not enforced (needs Identity Platform),
    so empty anonymous accounts can still be created by scripts.
  - To check it: a Firestore read through the app succeeds; `fetch` of the Firestore REST API without a token returns 403.

## Conventions

- User-facing words: **Score Attack**, **Time Attack**, **level** (Easy/Moderate/Hard), **Puzzle N** (the day's number),
  **wrong pets** (never "slips"), **hints**, **lives/hearts**. Internal names (`mistakes`, `mode === 'level'`) are unchanged.
- No em dashes or decorative copy in UI text; short plain sentences.
- Every overlay (game, non-home tab, sheet, hint, how-to) registers a layer with `addLayer` so the back
  gesture closes it instead of leaving the app. Use `sheet()` for bottom sheets; it registers the layer itself. The handle at its top is a Close button (the only one in the badges and stats sheets, as the owner asked). It ignores taps for its first 400 ms, so a double tap on the button below cannot press a button in the sheet (scripted tests must wait too). When the player closes it, it slides down for 0.3 s; `remove()` from code is instant, because something else opens next. It also handles swipe-down-to-close (touch events: a drag that starts while the sheet is scrolled to the top, so scrolling back up never closes it; the page behind stays still, by `html:has(.scrim)` in `app.css`; past 120 px or a quick flick closes, otherwise it springs back).
- Keep `hints.js` and `puzzle.js` free of DOM access so the scripts can import them.
- The calendar and leaderboards start on 1 November 2026 (`CAL_START`).

## Gotchas

- **Never change a puzzle seed or size for a set that is live** — it changes boards for dates already played.
  New sets get new seeds. Easy and Moderate use `petdoku-v4-<diff>-<n>-<attempt>` from `EYE_FROM` (22 Nov 2026) and `petdoku-v3-…` on
  21 Nov; Hard uses `petdoku-v3-hard-<n>-<attempt>` from `GRADED_FROM` (21 Nov 2026); earlier dates keep
  `petdoku-v2-<diff>-<n>` (`configFor(mode, level, diff, date)` picks by date: pass the date when the board itself matters, and always for Time Attack, whose size differs before and after);
  Time Attack 10×10 uses `petdoku-v2-time-<n>-<attempt>` from 21 Nov 2026, 8×8 uses `petdoku-v3-time-<n>-<attempt>` from 22 Nov
  (v2 on 21 Nov), and every date before 21 Nov uses `petdoku-v1-time-<n>`.
- **Changing `hints.js` step logic, `grade.js` weights or `BANDS` changes which boards the graded generator picks**, which is the same as
  changing live boards. If one of those must change, add a new seed version with a start date, as `GRADED_FROM` and `EYE_FROM` do
  (`configFor` returns `old: true` for the earlier dates and `build-puzzles.js` stores those boards under `old`).
- After changing `puzzle.js` generation or configs, run `npm run build:puzzles` then `npm test`.
- When patching files with a script, do not use `String.replace(str, replacement)` with replacement text that
  contains `$` (regex in `firestore.rules`, template literals in `app.js`): `$'` and `$&` are expanded.
  Use `split(old).join(new)` or a function replacement. This once corrupted `firestore.rules`.
- `firestore.rules` restricts the day-id pattern. A new game type needs the pattern updated and deployed.
- The out-of-lives lock and local history live only in the browser; Firestore's create-only entry is what
  actually prevents a second ranked result.
- Demo mode (`?demo`) exposes `window.__game()` returning the live game state, for testing only.
- To test time spent away in `?demo`, move `__game().last` back (or the saved `at`, then reopen the game). Board re-renders
  replace cell nodes, so re-query cells before each tap.

## Testing checklist for a gameplay change

1. `npm test` (or at least `node scripts/verify-hints.js` when boards are unchanged); `npm run test:rules` if rules or submitted fields changed.
2. In `?demo` at phone width: play a board to a win, lose one on purpose, resume a saved game,
   open the leaderboard for that game, share from the result sheet and from the home card. If the clock or saved games
   changed, check that time away counts while running and does not while paused, including after a page reload.
3. Check a legacy day (before 21 Nov 2026) still shows its old result under the right level.
4. If rules changed, deploy them with hosting and confirm a real solve reaches the leaderboard.

## Working preferences of the owner

- Research the logic before changing code; avoid quick patches that cause follow-up bugs.
- After each change: test locally, then commit, push and deploy when asked ("Commit and deploy").
- Keep the README (and the how-to slides, when rules or modes change) in step with the app.
