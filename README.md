# UGA Football Dashboard

A Georgia Bulldogs dashboard with no build step: open `index.html` in a browser or serve the folder with GitHub Pages.

## What's inside

| Tab | Features |
|---|---|
| **Game Day** | Live scorebug (score, quarter, clock, possession, down and distance, red zone, timeouts, last play). On game day it refreshes every 15 seconds. Also: win-probability chart, field-position graphic, team stat bars, leaders with headshots, scoring timeline, a countdown with the betting line, ESPN FPI odds and TV channel, a kickoff weather forecast, series history against the opponent, the AP/CFP Top 25, an SEC score ticker, and opt-in **score alerts** (browser notification plus a bulldog bark). |
| **Seasons** | Every season from 1980 to now: record, SEC record, points per game, bowl result, scoring-margin chart, Elo-through-the-season chart, quarter-by-quarter results, crowd and venue. Live seasons also show the spread and against-the-spread result. Click any game for a box score. |
| **History** | Totals since 1980, national and SEC titles, wins per season with coach eras shaded, game-by-game Elo, coach comparison cards, points per game, scoring by quarter, offense and defense EPA per play, and home attendance. |
| **Map** | Every stadium Georgia has played in since 1980. Bubble size is games played and color is win %. Click a bubble for the games played there. **Season road trip** draws a season's travel in order (with a "Play the season" animation) and counts travel miles. |
| **Rivals** | Spotlight cards for Florida, Auburn, Georgia Tech, Tennessee, South Carolina and Alabama with year-by-year results strips. Below them, a searchable, sortable head-to-head table against every opponent. |
| **Records & Fun** | On this day in Georgia history, streaks, a Scorigami grid of every final score, biggest wins, upsets (by pregame Elo), most exciting games, biggest crowds, heartbreakers, and record by day and month. |

There's also a light/dark theme toggle, and Alt+←/→ switches tabs.

## Data

- **1980–2024**: `data/history.js` is bundled with every game: scores, quarter-by-quarter line scores, attendance, venue, Elo ratings, excitement index, and team box scores from 2004 on. It comes from the [CollegeFootballData](https://collegefootballdata.com) starter-pack CSVs, mirrored at [semmertime/cfb_historical_games](https://github.com/semmertime/cfb_historical_games).
- **2025 → today**: loaded live in the browser from ESPN's public site API and merged into the same views.
- Weather comes from [Open-Meteo](https://open-meteo.com) (no key). Map tiles are © OpenStreetMap contributors, drawn with Leaflet (`vendor/leaflet`).

To rebuild the bundled history (for example, to move 2025 into the bundle once the dataset has it):

```sh
git clone --depth 1 https://github.com/semmertime/cfb_historical_games /tmp/cfb
python3 scripts/build_history.py /tmp/cfb     # edit LAST in the script first
```
