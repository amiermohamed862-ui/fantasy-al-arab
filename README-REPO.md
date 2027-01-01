# فانتزي العرب — repo package

Egyptian Premier League fantasy-football app: a static React site plus a Python data
pipeline that rebuilds the player pool every day. Everything here is what produced the
currently published build.

- الموقع: https://fantasy-al-arab.netlify.app
- كل يوم الساعة 07:00 بتوقيت القاهرة: GitHub Actions بيسحب البيانات، يبني، وينشر — من غير أي تدخل.

## Layout

| Path | What it is |
|---|---|
| `fz-g19/` | The app source: `src/` (React + TypeScript + `style.css`), `public/` (crests, photos, league logos, fonts), `preview.png` |
| `web/` | Standard web build: `index.html`, `manifest.webmanifest`, `icons/`, `entry.tsx`, `build.mjs` (esbuild), `instinct-files-shim.tsx` |
| `fetch_data.py` | Daily raw-data pull: 365scores standings + current/results games → updates `data-*.json` (table, clubs, games) |
| `build_live_dec26.py` | Data build: reads the JSON exports, writes `fz-g19/src/liveData.json` + `fz-g19/src/ages.json` |
| `positions_research.py` | Fills missing player positions from FilGoal club rosters (text snapshots in `fg/`), writes `ar-positions.json` |
| `squads_365.py` | Fills the positions still missing from 365scores squads (`/web/squads/`), same `ar-positions.json` |
| `ar-names-extra.json` | English → Arabic player-name dictionary used by the data build |
| `ar-positions.json` | Confirmed positions (pid → position, with source URL and date) |
| `fg/` | Last fetched FilGoal roster pages as text, one file per club appId (`nbe.txt`, `ahly.txt`, …) |
| `merged-*.json`, `data-*.json`, `export-*.json`, `liveData.dec24.json`, `liveData.orig.json` | Raw data snapshots the pipeline reads |
| `netlify.toml`, `.github/workflows/daily.yml` | Deploy config + daily workflow |
| `requirements.txt` | Empty on purpose: the Python scripts use the standard library only |

## How the app is built

The app was originally published through Instinct File hosting, which bundles `fz-g19/`
itself (no `package.json`/`index.html` needed there) and provides the `@instinct/files`
module (`FileRouter`, `useLocalState`).

To run it on any normal static host this package adds a standard build:

```
npm ci
npm run build        # -> dist/ (index.html, manifest, icons, main.js, main.css, crests/, photos/, fonts/, leagues/)
```

`web/build.mjs` bundles `web/entry.tsx` with esbuild, aliases `@instinct/files` to
`web/instinct-files-shim.tsx` (a plain `localStorage` hook + passthrough router), and copies
`fz-g19/public/` plus the manifest and icons next to the bundle. Absolute asset URLs
(`/crests/...`, `/fonts/...`) are kept as-is and served from `dist/`.

## Daily order of operations

```
python3 fetch_data.py            # 1. pull standings/results/fixtures from 365scores
python3 positions_research.py    # 2. fill missing positions from the FilGoal snapshots
python3 squads_365.py            # 2b. fill whatever is still missing from 365scores squads
python3 build_live_dec26.py      # 3. rebuild liveData.json + ages.json
npm run build                    # 4. static build -> dist/
npx netlify-cli deploy --dir=dist --prod   # 5. publish
```

`build_live_dec26.py` enforces three rules and stops the build instead of shipping bad data:

1. any coach that appears in the player pool is dropped (list read from `fz-g19/src/coachesData.ts`);
2. every Latin player name is arabized (`ar-names-extra.json`, then a phonetic fallback) —
   if one Latin character survives, the build exits with `STOP`;
3. any player whose position is still unknown is removed from the pool (no name without a position).

`fetch_data.py` never fails the run: if 365scores is unreachable for a league, that league
keeps its repo data and the build continues.

## Inputs and secrets

- The Python scripts need **no API keys** and no third-party packages (Python 3.9+).
- `fetch_data.py` reads the public 365scores web API (`webws.365scores.com`), plain JSON.
- Player photos, Transfermarkt market values and FilGoal rosters are **not** pulled
  automatically yet. FilGoal's `/teams/<id>/players` page no longer renders a squad at all
  (checked in a headless Chromium: no table, no squad XHR), so Playwright there would not
  help, and the Firebase database that used to feed those lists answers "has been disabled by
  a database owner". Treat FilGoal as a dead source: `squads_365.py` covers the same need from
  the 365scores squads endpoint instead.
  `squads_365.py --check` compares its output with the pool's current positions
  (last run: 97.8% agreement, 680/695).
- Deploy needs two GitHub Actions secrets: `NETLIFY_AUTH_TOKEN` (Netlify personal access
  token) and `NETLIFY_SITE_ID` (`199af96b-efeb-42bb-9aea-3164291d6c85`).

## Deploy on Netlify

1. The site already exists: `fantasy-al-arab` → https://fantasy-al-arab.netlify.app
   (team `amiermohamed862`, free plan).
2. Deploys are done by `.github/workflows/daily.yml` with the Netlify CLI, so no
   repo↔Netlify Git integration is needed.
3. `netlify.toml` keeps `command = "npm run build"`, `publish = "dist"` and the SPA
   redirect, in case the site is ever switched to Netlify's own build.

## App icon

Amier's own artwork lives in `web/icons/` (512/192/180/128/96/64/48/32) with
`icon-maskable-512.png` (the design inside the 80% safe zone). `web/manifest.webmanifest`
declares name «فانتزي العرب», `lang: ar`, `dir: rtl`, standalone display, theme `#08090B`,
and `/` for start_url/scope. Installing from Chrome on Android uses the icon as-is.

## نسختين من التطبيق: الفانز (v2) والملك (v1)

البيلد بيطلع نسختين من نفس الكود (`npm run build`):

- **الفانز (v2)** — `dist/index.html` + `main.<hash>.js`. مفيش فيها أي مفتاح، ولا موديل رؤية، ولا أي نداء لجوجل. فحص صور ابداع كله من سيرفر ابداع (`POST /check`)، والفلتر المحلي الوحيد اللي فاضل هو السكرين شوت والتكرار والمحظور. `npm run verify:nokey` بيفشل البيلد لو أي مفتاح أو نداء موديل رؤية دخل باندل الفانز.
- **الملك (v1)** — `dist/control.html` + `control.<hash>.js`. فيها وحدة التحكم (حالة السيرفر من `GET /health`، وتبديل المفتاح بـ`POST /key`، وقائمة «محتاج مراجعة» اللي على جهازه)، وفيها كمان المفتاح المحلي والفلتر المحلي لرفعاته هو (`control.html?app=1`).

الفرق كله محكوم من ملفين بيتنقلوا وقت البيلد: `fz-g19/src/checkmode.fan.tsx` و`fz-g19/src/checkmode.owner.tsx`، وعلم `__OWNER__` بيشيل بلوكات نسخة المالك من باندل الفانز بالكامل. القرار النهائي للصورة في النسختين من السيرفر.
