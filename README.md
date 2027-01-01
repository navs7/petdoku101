# Petdoku: daily pet region puzzle

**Play it:** https://petdoku101.web.app (https://petdoku-101.web.app redirects to it)

Mobile-first logic puzzle in the style of Meowdoku / Queens. Place one pet in every colour region:

- exactly **one pet per colour region**, **one per row** and **one per column**
- pets **can't touch**, not even diagonally
- tap once for a white ✕ note (tap again to remove it); **double-tap to place a pet**. A right pet stays (it bounces in with a flash, a ring, flying sparks and a word of praise; the sparks become snowflakes or confetti in the seasonal themes, and the last pet starts the finale instead), a wrong one becomes a red ✕. Both are final; Undo and Clear only remove white ✕ notes
- **Hint** shows the next single logical step on the board (cross out these squares, or the one square left for a pet) with an Apply button. It never guesses and never shows more than one pet. On Easy, Moderate and 8×8 Time Attack boards the hints stick to steps you can see on the board (from 22 November 2026; older boards may still need a look-ahead step). Crossing out around pets you already placed is free; other hints cost 75 points in Score Attack or 30 seconds in Time Attack, charged at most once per pet. `npm test` solves every stored puzzle with hints alone to check each step is sound
- **solving a board** sets off a short finale: the board ripples from corner to corner, the pets hop row by row, a "Puzzle solved!" badge drops in and a shower bursts; the result sheet opens 1.6 seconds after the last pet (up to 5 seconds later if saving to the leaderboard is slow). A result that does not reach the server (offline, app closed too soon) is sent again when the app is next opened in the same browser, within about a day. The sheet shows your rank for the day in a highlighted box (gold for the top three) and, when the solve earned any, the new badges it unlocked. Under the three figures it lists how the result was built (base, speed bonus, wrong pets, hints; for Time Attack the time penalties). Tapping a player's row on the Easy, Moderate, Hard or Time leaderboard shows the same list
- the back gesture/button steps back inside the app (game, sheet, tab) instead of leaving it
- **only you stop the clock**: the large timer button at the top pauses and resumes, and pausing hides the whole board. Opening Rules or going Back also stops it. Switching apps, locking the phone, closing the app or reading a hint does not: that time counts
- you have **3 lives**: each wrong pet costs one, and losing all three ends that game for the day (no leaderboard entry; past days can be retried as practice)
- solving on **10 days in a row in a season** gives an **extra life** the next day, that day only: a 4th life in every Petdoku game, or a free first wrong answer in every Mystery case. Each game counts its own days, and a banner on its home screen tells the player. Everyone sees the reward announced there on the first three days of a season, and their progress towards it on the **Me** tab
- a nine-slide **how-to** opens on first launch: the three placement rules, three lives, tap controls, the two daily modes (Score Attack and Time Attack, including that the clock keeps running until you pause), hints with their cost in each mode, the seasons, and how to keep your progress with Google

Everyone gets the same board each day.

- **Two daily modes** with 365 fixed puzzles each (puzzle number = day of year, Dec 31 in leap years reuses 365):
  - **Score Attack**: three levels every day, **Easy 6×6**, **Moderate 8×8** and **Hard 10×10** (each has its own 365 boards). You can play all three; each is its own game with its own 3 lives, saved progress, result and leaderboard. Ranked by score: a board starts at 300 / 550 / 800 points, a fast solve adds up to 200, each wrong pet costs 50 and each hint 75.
  - **Time Attack**: one race a day on an 8×8 or a 10×10 board, picked at random for each day (the same board for everyone). Ranked by time (+15 s per wrong pet, +30 s per hint).
- **Profiles** with unique usernames (claimed atomically in Firestore), an animal avatar, streaks and all-time points. The **Me** tab is a small game of its own: a level ring around your pet (level L starts at 400 x (L-1)^2 total points, so level 8 runs from 19,600 to 25,600; the text shows total points against the next level's start, and a rank title runs from Pet Pal to Pet Master), a compact streak card with a seven-day paw strip, the season card (see below), one row of badges and one row of stats, each with a **More** button that opens the full list in a sheet (32 badges, tap one for how to earn it and your progress, a dot marks a newly earned one; totals, results by game and this season's numbers), and a large How to play card. Badges use ranked results saved on the device. The level also shows as a small "Lv N" tag next to every name on the leaderboards (read from each player's total points). Nine animals (cat, dog, rabbit, fox, panda, bear, pig, mouse, frog) are selectable as avatar and as the board piece.
- **Keep your progress with Google** (optional): players start anonymous, and the Me tab links the account to Google (same player, same username and stats). After clearing site data or on a new device, "Already played? Sign in with Google" on the first screen restores the profile and rebuilds the results history from the ranked results. Boards in progress, practice results and out-of-lives markers are not restored. Until 9 December 2026 the result sheet after a solve also asks players who have not linked yet. If a browser blocks the popup the app falls back to a redirect; inside in-app browsers (Instagram, Facebook...) Google refuses sign-in, so the app asks the player to open Chrome or Safari.
- **Leaderboards** per day/mode, plus weekly, monthly, season, yearly and all-time points under **More** (points from every game added up, with arrows to earlier periods). Pick the day with the arrows, the swipeable day strip (recent days) or the date button, which opens a month calendar for any day back to 1 November 2026. Score Attack has a separate leaderboard for each level (the Easy, Moderate and Hard chips, next to Time Attack and All-time); each row shows the solve time, hearts left and, if any were used, the hint count. Time Attack rows show hearts left and hints used. Results from before levels existed (one fixed-size board a day, up to 21 November 2026) are listed under the level closest to that day's size, marked "old 7×7 board" and so on.
- **Your season**: the Me tab shows the day of the season, days left, points, a stamp for each day played and three goals that restart every season (solve on 20 days, 10 solves without a mistake or hint, 5 Hard boards). Twelve badges belong to seasons, one of them for each season. When a season ends, a recap with a message to share is offered for seven days (after the last season, until the next one starts). Both games have this, each with its own results.
- **Champions**: for three days after a month, a season or a year ends, a banner on the home screen shows its top three on a podium, by points: for each level, and for the year all games added up.
- **Banners**: winners and news sit in one row at the top of the home screen. The row goes round in a circle, to the next banner every 4 seconds, or by a swipe or a tap on a dot.
- **Compare with any player**: leaderboards are public, so there is no friend list. Open a leaderboard row (or tap a row on the All-time tab) and choose "Compare with @name" for a head-to-head: a split header with the boards-won score and a tug-of-war bar, recent form (last 12 shared boards), wins by game (Easy, Moderate, Hard, Time), a six-axis play-style radar, a scoreboard of nine stats with mirrored bars and categories won, and a points-per-day chart for the last 14 days (touch it to compare a day; gold dots mark each player's best day). It is built from boards both players played in the last 30 days, matched by day and game, and reads only public ranked results.
- Tap a leaderboard row to see how the score was built; the same panel has a Compare button for every player except you.
- While a leaderboard is loading, pets hop across a lane above a progress bar (shown only if the scores take longer than 150 ms; static when the device asks for reduced motion).
- **Share**: tapping share copies the message to the clipboard straight away and opens a sheet showing it, with **Share via…** (the device share menu, where the browser has one) and **Copy message**. Every game shares its own result from its result sheet or out-of-lives sheet. The share icon on the Score Attack home card sends a summary of that day's three levels with the total; the one on the Time Attack card sends that result. The message is plain text with emoji: puzzle number and date, mode and board size, stars with score or time, solve time, hearts left, hints used (plus the time penalty in Time Attack), "Perfect run" for no wrong pets and no hints, and a link to the game.
- **Calendar** runs from 1 November 2026; past days are playable as unranked practice.
- **Seasonal themes**, by the player's local date, every year:
  - **Seven seasons of 50 days from 2 January**: Frost, Blossom, Mango summer, Monsoon, Jungle, Harvest and Lanterns, each with its own colours, pet outfits and light decoration. The first starts on 2 January 2027.
  - **Christmas, after the last season (18 December, or 17 in a leap year) to 27 December**: red and green colours, every pet in a Santa hat and green scarf, falling snow and a string of lights, "Merry Christmas" on the home screen.
  - **New Year, 28 December to 1 January**: purple and gold colours, every pet in a party hat and bow tie, confetti and fireworks, "Happy New Year" with the year on the home screen.
  - The solve shower uses the season's colours instead of stars. The moving decoration is hidden while a board is open, and switched off when the device asks for reduced motion. Puzzle colours do not change.
  - To preview a theme on any day, add `?season=` and its name to the address: `frost`, `blossom`, `mango`, `monsoon`, `jungle`, `harvest`, `lanterns`, `christmas`, `newyear` or `off`.
- Boards come from a seeded generator (`public/js/puzzle.js`) and every one has a unique solution. They are pre-built into `public/puzzles.json` with `npm run build:puzzles`, and `npm test` verifies all of them (365 × Easy, Moderate, Hard and Time Attack, plus the 83 older boards kept for 1 to 21 November 2026).
- **Levels differ by the reasoning they need, not only by size.** `public/js/grade.js` solves each candidate board and the generator keeps trying seeds until a board fits its level:
  - **Easy** and **Moderate** can be solved by eye: every step is something you can see on the board, never "what would happen if a pet went here". The visible steps are (1) a colour, row or column with one square left, so the pet goes there; (2) a colour whose open squares all sit in one row or column, so the rest of that line is out; (3) a row or column whose open squares are all one colour, so the rest of that colour is out.
  - **Easy**: steps 1 and 2 only, with at most two of step 2 and at most one of them before the first pet. 220 of the 365 Easy boards are a chain of step 1 alone.
  - **Moderate**: steps 1 to 3, needing three to eight of steps 2 and 3.
  - **Hard**: needs look-ahead and two or three colours locked into as many rows or columns.
  - Grading started on 21 November 2026 and the by-eye rule for Easy and Moderate on 22 November; earlier days keep the boards they were played on.
  - No level uses a board the hint engine cannot finish by logic alone.
  - **Time Attack** uses the same bands: its 8×8 boards are graded as Moderate (solvable by eye) and its 10×10 boards as Hard. Before 21 November 2026 its size cycled from 6×6 to 10×10 and was not graded; those days keep their boards.

## Petdoku Mystery

A second daily game at `/mystery`, opened from the link at the bottom of Petdoku's home screen, and until 10 January 2027 also from a banner at its top: **who took the treats?** (Live from 1 January 2027, 6:00 IST. Until then the
banner says it is coming soon and collects hearts from all players.)

- Every pet was in one square of the house, one per row and column. Tables, shelves, plants and boxes block a square; rugs, cushions and baskets do not. Each pet has one clue. The owner of the treats is always your own pet, and shared a room with exactly one other pet: the thief.
- Three cases a day: **Easy 6×6**, **Moderate 7×7**, **Hard 9×9**, each with its own leaderboard. Boards start on 25 December 2026; past days are practice.
- Tap a clue to select a pet, tap a square for a note, double tap to place. Tap a placed pet and then Remove to take it off. Undo covers every change.
- Place all pets, then submit. A wrong answer costs 75 points and does not say which pet is wrong. A hint shows the next logical step, or points out a misplaced pet, and costs 75. Base 300 / 550 / 800 plus up to 200 for speed, never below 50. Give up shows the answer without points and ends that case for the day.
- Same username as Petdoku, but its own streak, points and All-time list.
- The Me page shows a detective level, the season card, 28 badges and stats per level. Tap a player on the All-time list, or Compare in an opened leaderboard row, for a head-to-head of the last 30 days.
- The first visit opens with a short animated story; Skip ends it.
- Every board has one solution and can be solved by logic. `npm run build:mystery` builds `public/mystery.json`; `npm test` checks all 1,095 boards.

## Run locally

```powershell
npm run dev      # http://localhost:5173  (add ?demo to the URL to force offline mode with localStorage)
npm test         # check the season calendar, verify every stored puzzle (unique, matches the generator, fits its level), then solve each one with hints only
```

## Go online with Firebase

1. Create a project at https://console.firebase.google.com and add a **Web app**.
2. **Authentication → Sign-in method → enable Anonymous and Google** (Google needs a project support email). Add your hosting domain under Authentication → Settings → Authorized domains, and `https://<your domain>/__/auth/handler` as an authorised redirect URI of the auto-created web OAuth client (Google Cloud console → APIs & Services → Credentials).
3. **Firestore Database → create** (production mode).
4. Paste the web-app config into `public/js/firebase-config.js` and your project id into `.firebaserc`.
5. Deploy:

```powershell
npm i -g firebase-tools
firebase login
firebase deploy
```

This publishes hosting, `firestore.rules` and indexes. `firebase.json` lists two hosting sites in the `petdoku-101` project: `petdoku101` (the app) and `petdoku-101`, which only redirects to it. For your own project, replace them with your site id. The composite indexes in `firestore.indexes.json` serve Compare and the period leaderboards; the `entries.uid` collection-group field override is what the Google sign-in restore uses.

## About the Firebase API key in this repo

`public/js/firebase-config.js` contains a Firebase **web API key** (`AIzaSy…`). That is intentional and **not a secret**: it only identifies the project, it is shipped inside the JavaScript of every Firebase web app, and anyone can already read it from the deployed site. GitHub secret scanning flags every Google API key, so an alert on this file is expected and is a false positive. Rotating the key or rewriting git history would not make it private.

What actually protects the data is `firestore.rules`. To harden the key itself, restrict it in Google Cloud Console (APIs & Services → Credentials → the Browser key):

- **Application restrictions:** Websites, allowing every hosting URL (here `petdoku101.web.app/*` and `petdoku-101.web.app/*`), `<project-id>.firebaseapp.com/*` and `localhost/*`.
- **API restrictions:** Identity Toolkit, Cloud Firestore and Token Service only.

Never commit real secrets (service-account JSON files, admin SDK keys, server-side API keys). Keep those in environment variables or a secret manager.

## Data model

| Path | Purpose |
| --- | --- |
| `usernames/{name}` | uniqueness registry (create-only) |
| `users/{uid}` | profile, streak, totalPoints |
| `days/{YYYY-MM-DD_level_easy\|level_moderate\|level_hard\|time}/entries/{uid}` | one create-only result per player per board; `sortKey` ascending = rank |

## Security

Players sign in anonymously, so anyone can talk to Firestore directly with their own sign-in. Two layers deal with that:

- **`firestore.rules`** (checked by `npm run test:rules`, 51 cases against the Firestore emulator):
  - usernames are 3–16 characters of `a–z`, `0–9`, `_`; one per account, claimed together with the profile, never changed or freed
  - a profile starts at zero and can only change its avatar, or its stats together with a new result (exactly that result's score, one more solve, streak up by at most one)
  - a result is create-only, only known fields with number types, only for the server's date give or take a day, and its score, adjusted time and rank key must be values the scoring formula can produce
- **The app** rebuilds every record it reads for display from known, typed fields (`cleanEntry`, `cleanUser` in `backend.js`), so stored data can never reach the page as markup.
- **App Check** (reCAPTCHA Enterprise) is enforced for Cloud Firestore, so only requests coming from the hosted sites are accepted; a direct call to the Firestore API without an App Check token gets 403. `startAppCheck` in `backend.js` starts it before Auth and Firestore, using the public site key in `public/js/firebase-config.js` (`appCheck`).

```powershell
npm run test:rules   # needs Java 17+; downloads the Firestore emulator on first run
```

### App Check setup (for your own project)

1. Google Cloud console → reCAPTCHA: create a **Website**, score-based key for your hosting domains (here `petdoku101.web.app`, `petdoku-101.web.app`, `petdoku-101.firebaseapp.com`).
2. Firebase console → App Check → Apps: register the web app with **reCAPTCHA Enterprise** and that key.
3. Put the key in `appCheck.siteKey` in `public/js/firebase-config.js` and deploy.
4. When App Check → APIs shows verified Firestore requests, click **Enforce** for Cloud Firestore. Enforcing before the deployed app sends tokens locks every player out.

Local development against real Firebase (`npm run dev` without `?demo`) needs a debug token: the app turns on debug mode on localhost, the browser console prints a token, and you add it under App Check → Apps → Manage debug tokens. `?demo` mode needs nothing. Adding a new hosting domain means adding it to the reCAPTCHA key as well.

## Known limits

- Scores are computed client-side and the solutions ship with the app, so a determined player can still submit a fake result, as long as it is one the formula could produce (for example a very fast clean solve). For competitive integrity, move result validation into a Cloud Function.
- App Check is enforced for Cloud Firestore only. Scripts can still create empty anonymous accounts (they cannot read or write data); enforcing App Check on Authentication as well needs the Identity Platform upgrade.
- Anonymous auth is tied to the browser. Players can link their account to Google (Me tab, `linkWithPopup`, uid unchanged) and sign in with it on onboarding after clearing site data; their ranked results are read back with a collection-group query on `entries.uid` (needs `firestore.indexes.json` deployed). Enable the Google provider under Authentication → Sign-in method; if a browser blocks the popup the app falls back to a redirect, which needs `https://<each hosting domain>/__/auth/handler` in the OAuth client's authorised redirect URIs (Google Cloud console → APIs & Services → Credentials). In-progress boards, practice results and out-of-lives markers are not restored.
- Daily puzzle follows each player's local date, so players in different timezones see the new puzzle at their own midnight.
