# T-Rex Analog: analog watchface for Amazfit T-Rex 3 Pro (Zepp OS)

Analog watchface ported from the Watchface Maker design to code (Zepp OS + Zeus CLI).
The original design package is kept untouched in `design/` and is the visual reference
(`design/reference/preview_main.png`, `preview_aod.png`).

## Target and API versions

| Item | Value | Source |
|---|---|---|
| Device | Amazfit T-Rex 3 Pro **44 mm**, round, **466 x 466** | owner's watch; docs device list |
| deviceSource | 10682624 (Rimo, CN), 10682625 (RimoWN), 10682627 (RimoW) | docs device list |
| API_LEVEL | docs: latest 4.2 (Zepp OS 5.0); Zeus device cache `~/.zepp/.zeus_devices`: 5.0 (Zepp OS 6.0). The two disagree | |
| `app.json` apiVersion | `minVersion/compatible 4.0.0`, `target 4.2.0` (`HRV` needs 4.0, `BIO_CHARGE` needs 4.2) | |
| Zeus CLI | 1.10.3 (`npm i -g @zeppos/zeus-cli`), Node v26 (docs recommend LTS 24; no problems seen) | |
| Simulator | Zepp OS Simulator 2.1.3, device "T-Rex 3 Pro (44mm)" | |

The design is 480 x 480 (48 mm). All positions are scaled by 466/480 and bitmaps are rendered
at the target size by the generator, not resampled.

## Layout

- `design/` original package, unchanged. Its `fonts/*.ttf` are 736-byte error messages, not fonts (see `fonts/`).
- `fonts/` Barlow Condensed SemiBold/Bold (SIL OFL, from google/fonts).
- `src-svg/` SVG sources of all icons, hands, labels, buttons, edit previews. `digits.json` describes the digit sets rendered from the font.
- `config.json` accent colour (default `#e9d5a8`), second-hand/centre-cap colour, palette for the on-watch choice.
- `tools/generate.mjs` SVG -> PNG generator (Node, resvg). `tools/compare.mjs` reference/screenshot/diff image.
- `watchface/` Zeus project. `watchface/watchface/index.js` is the face. Generated, git-ignored: `watchface/assets/t-rex-3-pro-44/gen/` (all PNG + font copies) and `watchface/watchface/generated-meta.js`.
- `docs/screenshots/` simulator screenshots compared with the reference.

## Build

```sh
npm install                 # once, generator dependencies
npm run generate            # SVG -> PNG (accent from config.json)
npm run build               # generate + zeus build -> watchface/dist/*.zab
```

Change the colour: edit `config.json` (`accent`) or `npm run generate -- --accent '#f2b632'`, then `generate`, `build`, `preview`.
Palette from the design: `#e9d5a8` (default), `#f2b632`, `#7fd1c7`, `#ffffff`. The arcs use the colour as a widget colour;
the accent-coloured bitmaps are generated once per palette colour (`gen/p0..p3`) so the face can switch at run time (see below).

Development: `cd watchface && zeus dev` (simulator must run, "Device Simulator" on), `zeus build` for a package.
`npm run generate -- --demo` freezes the values of the design preview (89 %, 92, 72, 26 deg, 18 km/h, 56 %, 8432, THU 08 FEB) to compare with
`design/reference/preview_main.png`; `--preview-aod` shows the AOD layout in normal mode to compare with `preview_aod.png`.
Always run a plain `npm run generate` before building for the watch.

## Install on the watch (needs your Zepp account, cannot be done for you)

1. Zepp app: Profile -> Settings -> About, tap the Zepp logo 7 times (developer mode).
2. `npm run generate`, then in `watchface/`: `zeus login`, `zeus preview`, pick the target (T-Rex 3 Pro 44 mm). A QR code appears.
3. Zepp app: Profile -> your watch -> Developer Mode -> scan the QR code. The watchface installs on the watch.

## What is drawn with what

Widgets (no bitmaps): background, ticks (one CANVAS, 56 lines), numerals 12/3/6/9 (TEXT + Barlow), arc tracks (ARC), arc fills
(ARC_PROGRESS), all static text and dates (TEXT + Barlow), AOD numerals, selection frames come from PNG only because the API needs images.

Bitmaps, all generated from `src-svg/` and why:

| Bitmap | Why |
|---|---|
| curved labels POWER / HEART RATE / BIOCHARGE / HRV | text on an arc: TEXT has `start_angle`/`radius` layout params but they are undocumented; not attempted |
| icons (flashlight, runner, dots, card, wind, drop, steps and edit icons, alarm, Bluetooth), weather icons | no vector icon widget; CANVAS shapes would cost more than a PNG |
| hands and centre caps | TIME_POINTER only takes images |
| BioCharge comb `bio_mask` | dashed arc: ARC has no dash style, so a black comb is laid over the solid arc (as in the design) |
| digit sets `d17 d21 d32 d36`, units | `TEXT_IMG` is the only widget that can show a system data type (BioCharge, HRV, wind, humidity, temperature); `TEXT` ignores `type` |
| AOD ring and red marker | CANVAS has no drawing methods in AOD mode (verified in the simulator) |
| edit frames and previews | required by `WATCHFACE_EDIT_GROUP` |

## Data

| Value | Source |
|---|---|
| battery (Power arc, AOD %) | `Battery` sensor |
| heart rate (arc) | `HeartRate.getLast()` (permission `data:user.hd.heart_rate`); arc scale 40..180 bpm is my choice, the design's 60 % was arbitrary. The number is the system `HEART` type |
| steps in AOD | `Step` sensor (permission `data:user.hd.step`) |
| BioCharge arc + number, HRV arc + number | `ARC_PROGRESS`/`TEXT_IMG` bound to `data_type.BIO_CHARGE` (API 4.2) and `HRV` (4.0): there is no sensor API for them, so values cannot be read in JS |
| temperature, wind, humidity | `WEATHER_CURRENT`, `WIND_SPEED` (4.2), `HUMIDITY` data types |
| weather icon | deprecated `Weather.getForecast()` index of day 0, mapped with the 29-entry table in `index.js` |
| date | `Time` sensor, refreshed every minute |
| alarm | `IMG_STATUS` with `system_status.CLOCK` (shows only when an alarm is set) |
| Bluetooth | `@zos/ble connectStatus()`, polled once a minute (no change event found) |

## Editable fields (long press the face, then edit)

| Field | edit_id | Options |
|---|---|---|
| A, left (steps) | 101 | steps (default), calories, distance, stress, SpO2, PAI, floors, sunrise (filtered with `checkDataType`) |
| B, small, bottom left (alarm) | 102 | alarm (default), battery, sunrise, sunset |
| second hand | 103 | red (default), accent colour, off |
| accent colour (experimental) | 104 | the 4 palette colours of `config.json` |

Tap a frame in edit mode to step through its options. The accent choice uses custom edit types (>= 100000) and a run-time
palette index; it works in the simulator (arcs, icons, weekday recolour), the choice persists, and the face rebuilds after editing.
The date block on the right and the arcs stay fixed, as designed.
Not done: field C (wind/humidity row). Two values do not fit one group, so the proposal is two small groups
(wind: wind / altitude / UV, humidity: humidity / pressure / sunset) with new icons. The notification option for field B has
no edit type in the API list. Bluetooth is a status, not a data slot, and is not editable.

## Differences from the design

- Arc ends are round (ARC and ARC_PROGRESS have no cap option); the arcs are shortened by the cap radius so the extent matches. Radius and angles match the reference to about 1 px (measured on screenshots).
- The `Main.dc.html` shows "06:30" next to the alarm and Bluetooth at a different x; I followed `preview_main.png` and `tools/layout.json`.
- AOD shows no month (as in `preview_aod.png`), battery icon is an outline.
- Digits are slightly narrower than the original digit PNG sets (TEXT uses font advances); steps and day use `char_space`.
- The simulator firmware reports `BIO_CHARGE` as unsupported (`checkDataType` false) and gives 0 for HRV: both arcs/numbers
  are verified only for layout in the simulator (with `--demo`), **not for live values. Check them on the watch.**

## Verification

Screenshots in `docs/screenshots/` (left: design reference, middle: simulator, right: difference):
`normal-vs-reference.png`, `aod-vs-reference.png`, `edit-mode.png`, `accent-selected.png`.
