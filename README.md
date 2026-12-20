# T-Rex Analog — analog watchface for Amazfit T-Rex 3 Pro (Zepp OS)

Analog watchface rewritten from the Watchface Maker design into code
(Zepp OS + Zeus CLI). The original design package lives in `design/`
(unchanged); it is the visual reference and an emergency fallback.

## Target device and API versions

| Item | Value | Source |
|---|---|---|
| Device | Amazfit T-Rex 3 Pro **44 mm** | owner's watch |
| Screen | 466 x 466, round | docs.zepp.com device list |
| deviceSource | 10682624 (Rimo, CN), 10682625 (RimoWN), 10682627 (RimoW) | device list |
| Latest API_LEVEL (docs) | 4.2 (Zepp OS 5.0) | docs device list |
| Latest API_LEVEL (Zeus device cache, `~/.zepp/.zeus_devices`) | 5.0 (Zepp OS 6.0) | newer than the docs, they disagree |
| API level used in `app.json` | `minVersion/compatible/target = 4.0.0` | Zeus 1.10.3 `zeus create` offers at most 4.0 |
| Zeus CLI | 1.10.3 (Node v26.15.1; docs recommend LTS 24) | `npm i -g @zeppos/zeus-cli` |

The design is 480 x 480 (48 mm variant). This watch is 466 x 466, so all
positions and images are scaled by 466/480 (about 0.971). Images are
rendered at the target size by the generator in `tools/` rather than
resampled, so they stay sharp.

## Layout

- `design/` – original design package (reference PNG/HTML, assets, fonts, generator).
- `src-svg/` – SVG sources of icons and hands (stage 3).
- `tools/` – SVG -> PNG generator with accent color parameter (stage 3).
- `watchface/` – Zeus project (`app.json`, `watchface/index.js`, `assets/<target>/`).

## Setup

```sh
npm i -g @zeppos/zeus-cli
cd watchface
zeus build            # -> dist/*.zab
```

Generated PNGs go to `watchface/assets/generated/` and are git-ignored.

## Install on the watch (needs your Zepp account)

1. Zepp app: Profile -> Settings -> About, tap the Zepp logo 7 times (developer mode).
2. `cd watchface && zeus login`, then `zeus preview` and pick the target. A QR code appears.
3. Zepp app: Profile -> your watch -> Developer Mode -> scan the QR code.

## Status

Stage 1 (repo) and stage 2 (setup, empty project builds) done.
Stages 3-5 (face, accent color, editable fields) in progress.
