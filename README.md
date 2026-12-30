# Youth Football Manager Global

Open `index.html` in a modern browser.

The standalone app includes:
- Academy selection across countries and clubs, with a player database and generated youth squads
- Squad management, player profiles, training, attributes, and position development
- Advanced skills and stat upgrades, scouting, trials, shortlists, transfer windows, and deferred signings
- Club facilities, manager honours, seasonal reviews, and rival transfers
- Domestic and international youth competitions, season schedules, and progression
- Tactical setup, formations, match previews, instant results, watchable matches, and commentary
- A monthly calendar, transfer market filters, finances, and save import/export
- Injuries, national-team call-ups, mother-club requests, finances, news, and achievements
- Local browser saving and responsive desktop and mobile layouts

This is a client-side prototype, not a production multiplayer backend. Competition rules, match results, player ratings, valuations, and scouting data are simplified game data. Progress is saved in the browser's local storage.

## Files
Keep `index.html` with `style.css`, `data.js`, `logic.js`, `ui.js`, `features.js`, `career.js`, and `main.js`.

`build.py` is optional; run `python build.py` from this folder to create `..\YFM-phone.html`. The app source remains split across the files above.

Run tests from this folder with `node tests/test.js`.

Players in this world are fictional.
