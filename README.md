# Min-Max 4x — phone gym logger

Offline-first web app for Jeff Nippard's Min-Max Program 4x, pre-loaded with all
12 weeks / 48 workouts / 564 sets, your exercise swaps, and 11 starting weights
imported from FitNotes.

No rest timer (use your watch). No weight suggestions. No rest-day or warm-up tracking.

## Deploy (Netlify Drop — 2 minutes)

1. Open <https://app.netlify.com/drop>
2. Drag this whole `minmax-app` folder onto the page
3. Wait for the URL (looks like `https://random-name.netlify.app`)
4. Open that URL on your Android phone in Chrome
5. Chrome menu (⋮) → **Add to Home screen**
6. Launch it from your home screen — it runs fullscreen like an app

The site is static; no build step, no server, no account required.

## Using it

- **Home** — pick the week (tap the week number for a full 12-week grid), then tap a workout
- **Exercise list** — every exercise in that day at a glance, with sets, rep range,
  RIR targets and rest time. Ticked rows are complete. Tap any row to log it.
- **The tick on the left** marks that exercise's whole set group done (like a todo
  item). It stays in the list; tap it again to clear.
- **Technique banner** — on weeks 8–12 the last-set intensity technique shows under
  the exercise name without opening anything. Tap it for the full definition.
- **Warm-up and rest** — the program's suggested warm-up sets and rest time appear
  under the targets on both the list and the workout screen.
- **Workout** — one exercise at a time. `−` / `+` to adjust weight and reps,
  tap the number to type an exact value. Tick the box when the set is done.
  Set 2 copies Set 1 automatically the moment you tick Set 1.
- **Last week** — each set shows what you did for that same set, same day, in
  the most recent earlier week, with an arrow if you went up or down.
- **ⓘ** — shows program notes and any special technique for that week.
- **Swipe** left/right to move between exercises inside a workout.
- **Back** from an exercise returns to that day's exercise list. The phone's back
  gesture does the same thing: Workout → Exercise list → Home; open sheets close
  first. Back on Home exits the app normally.
- **This week** — summary and **Export**.

## Cycles

When you reach the end of week 12, Home shows **Finish cycle 1 → start cycle 2**.
Starting a new cycle keeps every previous log and resets you to Week 1. Week 1 of
the new cycle uses your final week of the previous cycle as the "last" reference, so
you can see whether you are beating last run. A `Cycle 2` badge appears in the header.

## Changing an exercise

**Tap** any row in the exercise list to go straight into logging it.
**Hold** a row for about half a second (or right-click on desktop) to open the
options: **Log this exercise** / **Replace exercise…** / **Reset to program**.

A one-time tip appears the first time you open an exercise list. Rows that are
already swapped show a small **⋯** button, so you always have a visible way back.

- A swap takes effect **from the week you make it onward**. Earlier weeks keep exactly
  what you did — nothing in the past is rewritten.
- The slot keeps its sets, rep range, RIR and rest; only the exercise name changes.
- Swaps are silent in the interface — a swapped row simply shows the new exercise name
  with a `⋯` button on the row. There is no "swapped" label.
- 67 exercises are available in the picker, with a filter box.
- Logs are stored under the exercise you actually did, so switching back later restores
  the original history.
- Swapping to an exercise **already in that workout** is blocked — the picker greys it
  out as "already in this workout".
- Swaps apply to the current cycle only; a new cycle starts from the program as written.
- **Reset to program** returns to the original from the current week onward.

## Exporting to Google Sheets

Tap **⇩** → **Download CSV**, then in Google Sheets:
**File → Import → Upload** the CSV, choosing *Insert new sheet(s)*.

CSV columns: `Cycle, Week, Day, Exercise, Set, Weight, Reps, Seconds, Failure, Done`

A JSON backup is also available for restoring later.

## Exercise swaps baked in

- Squat (Your Choice) → **Belt Squat**
- Machine Chest Press → **Smith Machine Bench Press**
- Machine Lateral Raise → **High-Cable Lateral Raise**

High-Cable Lateral Raise appears twice per week (Upper and Arms/Delts) and is
tracked independently in each slot.

## Input types

- **Loaded** (23 exercises) — weight + reps
- **Bodyweight** (Pull-Up) — reps + optional added weight
- **Timed** (Dead Hang) — seconds + optional added weight

## Files

| File | Purpose |
|---|---|
| `index.html` | app shell |
| `app.css` | dark gym theme |
| `app.js` | state, steppers, deltas, export |
| `data.js` | generated program data — do not edit by hand |
| `sw.js` | service worker, offline cache |
| `manifest.webmanifest` | install metadata |
| `icons/` | app icons |

## Data storage

Everything lives in the browser's `localStorage` on your phone. Nothing is sent
anywhere. Clearing browser data or uninstalling the app will erase your logs — so
**export a CSV now and then** as a backup.

## Regenerating the program data

`data.js` is generated from the spreadsheet plus the FitNotes export. If the
program changes, regenerate rather than editing `data.js`.

## Notes

- Updates: the service worker is network-first, so when you open the app with a
  connection it picks up any new deployed version immediately.
- Offline: once loaded, it works with no signal at all — including a cold start.
