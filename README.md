# A/L Command Centre 2027

A personal planner and progress tracker for the GCE A/L examination. It runs entirely in your browser: no account, no server database, no build step, no external libraries.

## 1. Quick start on a computer
1. Unzip the folder somewhere permanent.
2. Double-click `index.html` and open it in Chrome or Edge.

This way works for daily use on that computer. Installing as an app and system notifications need option 2 or 3.
Do not move or rename the folder afterwards without exporting a backup first: the browser may treat it as a different app.

## 2. Local server (computer)
Inside the folder run `python -m http.server 8000`, then open http://localhost:8000.
Offline support switches on after the first visit.

## 3. Phone and tablet (recommended): free HTTPS hosting
1. Create a GitHub account and a new repository.
2. Upload **the contents** of this folder (index.html must be at the top level).
3. Repository Settings → Pages → Deploy from a branch → main → / (root).
4. Open the published address in Chrome on Android, wait a few seconds, then menu → **Add to Home screen / Install app**.
5. Check it: turn on airplane mode and reopen the app.

Only the app's code is published. Your study data stays inside your browser and is never uploaded.

**Each address and each device has its own separate data.** There is no sync. Pick one main device. To move data: Settings → Export, then Import on the other device and choose *Replace all*. (Opening from a file, from localhost and from GitHub Pages also count as three separate places.)

## First week checklist
- Settings: set weekly subject targets and a daily study target (they start empty).
- Settings: check the countdown time (08:30 is a placeholder, not an official exam time).
- Settings: the Saturday class is one "Mathematics and ICT" block counted as General / mixed. If you know the split, edit it and add a second entry.
- Settings: add times to your independent study days and Paper Day if you want them counted as planned hours.
- Add chapters under each subject. None are preloaded.

## Daily and weekly routine
- Morning: add tasks in Daily Missions.
- Evening: tick tasks, and open each session → set Completed / Partial / Missed.
- Sunday: record papers in Paper Day, write the reflection in Weekly Reviews, export a backup.

## How numbers are calculated
| Figure | Rule |
|---|---|
| Study hours | Minutes on completed or partial sessions, plus task minutes. Untick "count this time" on a task if a session already covers it. Class hours count unless switched off. Paper time counts only if recorded on the Paper Day session. |
| Planned hours | Sessions that have both a start and end time. |
| Mission score | Weight of completed tasks ÷ weight of all that day's tasks (3 / 2 / 1). Partial counts as not completed. |
| Carry forward | The original stays on its day as unfinished; a linked copy is created. |
| Chapter completion | Theory 40% + practice 35% + revision 25%. |
| Mastered | Theory 100%, revision ≥ 80%, last three assessments average ≥ 75% (adjustable). |
| Overall progress | Mean of the three subjects; a subject without chapters counts as 0. It rises or falls as you add chapters. |
| Completed chapter | 100% complete, or mastered. |
| Streak | Consecutive days with recorded study or a completed task. |
| Improvement | Average of newer half of papers minus average of older half. |

## Limits
- Reminders appear only while the app is open or in a background tab. A closed app cannot remind you.
- Clearing browser data deletes your records. Export weekly and keep the file elsewhere.
- Weekly review figures are calculated from current records, so editing old records changes them. Reflections are saved as written.
- Analytics periods: this week, this month, last 8 weeks, all time, or custom dates.
- Timetable edits apply to weeks not yet created. Use "Reset week" to apply them to an existing week.

## Files
`index.html` shell · `style.css` themes and layout · `db.js` IndexedDB and backup validation · `logic.js` calculations · `charts.js` SVG charts · `script.js` core, forms, saving, reminders · `core.js` animated neural core · `views.js` the twelve sections · `service-worker.js` offline cache · `manifest.json` install details · `assets/` icons

**Changed from the brief:** charts are drawn by the included `charts.js` instead of Chart.js, so there is nothing to download. `logic.js` and `views.js` are additional files to keep the code readable.

**Updating:** after editing any file, change `VERSION` in `service-worker.js`, upload, then open the app twice. Export a backup first.
