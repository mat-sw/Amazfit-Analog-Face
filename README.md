# Analog & Data: analog watchface for Amazfit T-Rex 3 Pro (Zepp OS)

Analog watchface ported from a Watchface Maker design to code (Zepp OS + Zeus CLI).

| Normal | Always on (AOD) |
|---|---|
| ![normal](docs/screenshots/main.png) | ![AOD](docs/screenshots/aod.png) |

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

- `fonts/` Barlow Condensed SemiBold/Bold (SIL OFL, from google/fonts).
- `src-svg/` SVG sources of all icons, hands, labels, buttons, edit previews. `digits.json` describes the digit sets rendered from the font.
- `config.json` accent colour (default `#e9d5a8`), second-hand/centre-cap colour, palette for the on-watch choice.
- `tools/generate.mjs` SVG -> PNG generator (Node, resvg).
- `watchface/` Zeus project. `watchface/watchface/index.js` is the face. Generated, git-ignored: `watchface/assets/t-rex-3-pro-44/gen/` (all PNG + font copies) and `watchface/watchface/generated-meta.js`.
- `docs/screenshots/` simulator screenshots of the current face (`--demo` build), cropped to the round screen.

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
`npm run generate -- --bind-test` binds the BioCharge/HRV values to battery/heart rate (the simulator has no BioCharge/HRV data) to calibrate the arc layout of the `TEXT_FONT` values. `npm run generate -- --demo` freezes the values (Zepp spec defaults: battery 75 %, heart rate 86, steps 8670, 22 deg; plus HRV 72, BioCharge 92,
18 km/h, 56 %, THU 08 FEB) and the hands (10:09:36, the spec's preview time; IMG widgets instead of `TIME_POINTER`, the simulator clock
follows the host) for reproducible screenshots;
`--preview-aod` shows the AOD layout in normal mode.
Always run a plain `npm run generate` before building for the watch.

## Install on the watch (needs your Zepp account, cannot be done for you)

1. Enable developer mode in the Zepp phone app. The official docs say: Profile -> Settings -> About, tap the Zepp icon 7 times. Some app versions have no About section; other reported variants: tap the *version number* 7 times (a "Developer mode enabled" toast appears and a Developer Options entry shows up under Profile), or open Profile -> your watch -> scroll to the bottom -> Developer Mode. If none of these exists in your app version, tell me what Settings shows and I will adapt this.
2. `npm run generate`, then in `watchface/`: `zeus login`, `zeus preview`, pick the target (T-Rex 3 Pro 44 mm). A QR code appears.
3. Zepp app: Profile -> your watch -> scroll to the bottom -> Developer Mode -> scan icon (top right, or "+" -> Scan). The watchface installs on the watch. Notes: the Zepp app and `zeus login` must use the same account; the QR is valid for 7 days; Zepp >= 10.8.5 only accepts preview builds, which is what `zeus preview` makes.

## What is drawn with what

Widgets (no bitmaps): background, ticks (one CANVAS, 56 lines), numerals 12/3/6/9 (TEXT + Barlow), arc tracks (ARC), arc fills
(ARC_PROGRESS), the four curved labels (TEXT in arc layout: `start_angle`/`end_angle`/`radius`/`mode`, not documented for watchfaces but it works), all static text and dates (TEXT + Barlow), AOD numerals.

Bitmaps, all generated from `src-svg/` and why:

| Bitmap | Why |
|---|---|
| icons (flashlight, runner, dots, card, wind, drop, steps and edit icons, alarm, Bluetooth), weather icons | no vector icon widget; CANVAS shapes would cost more than a PNG |
| hands and centre caps | TIME_POINTER only takes images |
| digit sets `d17 d21 d32 d36`, units | `TEXT_IMG` is the only widget that can show a system data type (BioCharge, HRV, wind, humidity, temperature); `TEXT` ignores `type` |
| AOD ring and red marker | CANVAS has no drawing methods in AOD mode (verified in the simulator) |
| edit frames and previews | required by `WATCHFACE_EDIT_GROUP` |

## Data

| Value | Source |
|---|---|
| battery (Power arc, AOD number inside the battery outline) | `Battery` sensor |
| heart rate (arc and "HEART RATE 89" as one arc TEXT) | `HeartRate.getLast()` (permission `data:user.hd.heart_rate`). Scale: `HeartRate.getResting()` (measured resting HR, falls back to 55) up to `220 - age` (`@zos/user getProfile()`, permission `data:user.info`; the range the HEART data type documents). **The API cannot read the resting/max HR you configured in the Zepp app**; I found no getter for them |
| steps in AOD | `Step` sensor (permission `data:user.hd.step`) |
| BioCharge arc + value, HRV arc + value | arcs: `ARC_PROGRESS` bound to `data_type.BIO_CHARGE` (API 4.2) / `HRV` (4.0). Values: **`TEXT_FONT`** (undocumented widget id 34, found by Opus in community watchfaces, e.g. novvember/amazfit-watchfaces) bound with `type` and drawn with the Barlow TTF, in the arc layout right after the word ("HRV" + "72" are two widgets on one radius). There is no JS sensor for either, so the value cannot be read in code. Verified in the simulator with HEART/BATTERY; the simulator has no BioCharge/HRV data, so check the two values on the watch |
| temperature, wind, humidity | `WEATHER_CURRENT`, `WIND_SPEED` (4.2), `HUMIDITY` data types |
| weather icon | deprecated `Weather.getForecast()` index of day 0, shown as `w_<index>` (0..28, 25 = unknown) |
| date | `Time` sensor, refreshed every minute |
| alarm, Bluetooth | like the stock face both badges are always drawn: dimmed (`alarm_off`, `bt_off`) underneath, the lit one (accent fill, black glyph) over it. Alarm: `IMG_STATUS` with `system_status.CLOCK`, the only documented signal ("alarm clock on"); `@zos/alarm.getAllAlarms()` lists only alarms created by the app itself. Bluetooth: `@zos/ble connectStatus()`, polled once a minute. The simulator shows the lit alarm even with none set, so check this on the watch |

## Taps (normal mode)

| tap on | opens | how |
| --- | --- | --- |
| POWER | battery | `IMG_CLICK` with `data_type.BATTERY` |
| weather icon / temperature, wind, humidity | weather | `IMG_CLICK` with `WEATHER_CURRENT`, `WIND_SPEED`, `HUMIDITY` |
| HEART RATE, HRV, HYBRIDCHARGE | heart rate (also for HRV), BioCharge | `IMG_CLICK` with `HEART`, `BIO_CHARGE`; `IMG_CLICK` with `HRV` did nothing on the watch |
| field A (steps, ...), field B (alarm, ...) | the app of the chosen value (alarm list for the alarm) | `IMG_CLICK` with the field's data type |
| Bluetooth badge | Settings (start screen) | no data type: transparent `BUTTON` whose `click_func` calls `launchApp({ appId: SYSTEM_APP_SETTING, native: true })` |
| date | Calendar | same with `SYSTEM_APP_CALENDAR` (a transparent FILL_RECT with a click listener got no taps on the watch) |

Opening the Bluetooth page directly is not possible from a watchface. The firmware has it (`Settings_bluetoothhomeScreen`, used by the control centre),
but `launchApp` only opens an app's start screen: with a `url` it accepts `Settings_homeScreen` and refuses every sub-page
(Bluetooth pages and also `Settings_displayBrightScreen`); `params`, `@zos/router` `push` ("Not Found") and the low-level
`hmSysApi.startApp` / `hmSysApi.launchApp` (return `false`) do not help, `hmApp` does not exist in API 3+ watchfaces, and
`zeus bridge` logs nothing when the stock face is tapped (it is native, not JS). Tested in the simulator and with the watch, 2026-12-21.

The tap areas are invisible (a transparent 16 px `tap.png`; zeus skips converting smaller PNGs). Checked on the watch: all targets open their app; HRV uses the heart rate app.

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

- All four labels are one string with their value along the arc, like the stock face. POWER and HEART RATE are one arc `TEXT` each (the value comes from JS). HRV and HYBRIDCHARGE (the stock name of BioCharge) have no JS sensor, so each is two widgets: the word (`TEXT`) and the value (`TEXT_FONT`) with the same font, size, radius and mode, the value starting one space after the word; centred as if the value had two digits, a 3-digit value runs a little further along the arc.
- Arc labels are larger than the design (size 19) and sit further in (baseline radius 178, bottom 195): `ARC` in `tools/generate.mjs`. The HYBRIDCHARGE bar is solid like the other three (the design had a dashed comb).
- Arc text is Barlow Condensed **Bold**: the firmware draws rotated glyphs without smoothing, and the SemiBold strokes looked ragged. The firmware also garbles some glyphs that sit at about 90 deg or 270 deg (an R drawn mirrored in HEART RATE, a V in HRV), so those two strings start 1.5 / 2 deg off centre.
- Larger than the design: `config.json` has `textScale` (1.3, all texts and digit sets) and `iconScale` (1.4, icons grow around their centre) because the 466 px face looked small on the wrist. Set both to 1 for the original sizes; run `npm run generate` after changing them.
- Arc ends are round (ARC and ARC_PROGRESS have no cap option); the arcs are shortened by the cap radius so the extent matches. Radius and angles match the design to about 1 px (measured on screenshots).
- The alarm (solid clock, no feet, black hands) and Bluetooth (pill-shaped badge, black glyph) icons come from the stock face photo, not from the design.
- Weather icons (`src-svg/weather/w_0..w_28.svg`, one per Zepp weather index) and the steps footprints are the official Zepp OS icons, cut as vectors out of the icon sheet PDF (https://upload-cdn.huami.com/20220330/9a68d37032809935afb34f3bea14e212.pdf) with `pdftocairo -svg` and svgo; the steps outline is recoloured to the accent (grey in AOD).
- AOD hands are white outlines (the Zepp spec wants white AOD hands; the design had grey). AOD shows no month (as in the design); the battery is a larger outline with the charge number (no %) inside it, further from the Bluetooth glyph.
- Digits are slightly narrower than the original digit PNG sets (TEXT uses font advances); steps and day use `char_space`.
- The simulator firmware reports `BIO_CHARGE` as unsupported (`checkDataType` false) and gives 0 for HRV: both arcs/numbers
  are verified only for layout in the simulator (with `--demo`), **not for live values. Check them on the watch.**

## Screenshots and icon

`docs/screenshots/main.png` and `aod.png` (466 x 466), the watch-list preview `watchface/assets/t-rex-3-pro-44/icon.png`
(314 x 314, about 67.5 % of the screen like the sizes in the Zepp watchface specification) and the store images in `docs/store/`
are simulator captures of a `--demo` build, masked to a circle. Retake them after visual changes, then run a plain `npm run generate` again.

## Publishing (Zepp store)

Store text, permissions, privacy statement and image list: `docs/store/listing_en.md`.
1. `npm run build` (plain generate, no `--demo`) -> `watchface/dist/*.zab`.
2. https://console.zepp.com/ -> Application Services -> Watchface: the item's appId must equal `app.appId` in `watchface/app.json`
   (1143017); if the console assigns another one, change `app.json` and build again.
3. Release page: upload the `.zab`, country, category, English name/details/preview, then Submit for Approval (review 1-5 working days).
   New versions: raise `version` in `app.json`, build, Update in the console.
