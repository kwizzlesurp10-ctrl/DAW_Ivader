<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# DOOM DAW — IRKEN Audio Lab

A modern, in-browser DAW with AI-assisted generation, step sequencer, and full project persistence.

View in AI Studio: https://ai.studio/apps/drive/192C7PIV_QPpDtFu0SvAQfXqq0dFpmYqp

---

## Features

- **Free-form workspace**: every panel (visualiser, sequencer, drum pads, sampler, parameter control, loop library, creative engine) is its own window — drag the title bar to move, drag the corner to resize, minimize/maximize it, or double-click the title bar. Arrangements snap to an 8px grid, survive reloads, and reset with **LAYOUT**. Narrow screens stack the panels instead.
- **Sequencer**: 8/16/32-step grid, click steps to add/remove notes, per-track mute/solo
- **Tracks**: Add, remove, duplicate, reorder; synth/bass/drums + **audio** (generated clips); per-track volume, pan, ADSR, filter, waveform
- **Playback**: Play / Pause / Stop, BPM 1–999, swing 0–100%, optional metronome, master volume
- **Generate (text-to-audio)**: Type a description and press **Generate**. Uses **Stability AI Stable Audio 2.5** via **Replicate** to create an audio clip and adds it as a track; plays from the start of each loop.
- **Persistence**: Save/load in browser (localStorage), export/import JSON
- **Undo/Redo**: Full history for all song edits
- **Keyboard**: Space = play/pause, S = stop

---

## Quick start (production)

**Prerequisites:** Node.js 18+ (20+ recommended for best compatibility)

```bash
# 1. Install
pnpm install

# 2. Environment (required for Generate / text-to-audio)
cp .env.example .env.local
# Edit .env.local: set REPLICATE_API_TOKEN=your_token  (required for Generate)
# (Optional: OPEN_ROUTER_API_KEY for AI song structure)

# 3. Verify
pnpm run test
pnpm run build

# 4. Run locally
pnpm run dev
# → http://localhost:3000
# For Generate (text-to-audio) locally, use instead: pnpm run dev:full  (runs vercel dev so /api/generate-audio is available)
```

**Production build & serve**

```bash
pnpm run build
pnpm run preview
# → http://localhost:4173 (serves dist/ only — API routes not available; use pnpm run dev:full or deploy to Vercel)
pnpm start
# → http://localhost:3000 (serves dist/ + /api/generate-audio)
```

**Deploy to Vercel** (recommended)

```bash
npx vercel login
npx vercel --prod
```

Set **`REPLICATE_API_TOKEN`** in Vercel project Settings → Environment Variables (required for Generate). See [DEPLOY.md](./DEPLOY.md) for full instructions, deployment checklist, and custom domain setup.

---

## Generate audio setup

The **Generate** button uses **Stability AI Stable Audio 2.5** via **Replicate**. Set `REPLICATE_API_TOKEN` to enable audio generation.

### Replicate setup

1. **Get a Replicate token**  
   Go to [replicate.com/account/api-tokens](https://replicate.com/account/api-tokens), sign in, and create an API token.

2. **Local** — In `.env.local` add:
   ```bash
   REPLICATE_API_TOKEN=your_token
   ```
   Generate only works when the API route is reachable:
   - **Option A:** Run with **`pnpm run dev:full`** or **`vercel dev`** (Vercel CLI)
   - **Option B:** Deploy to Vercel and use the deployed URL

3. **Vercel (production)**  
   In the Vercel project: **Settings → Environment Variables** add **`REPLICATE_API_TOKEN`** with your token, then redeploy.

---

## Run locally (dev)

1. **Install:** `pnpm install`
2. **Env:** Set `REPLICATE_API_TOKEN` in `.env.local` for Generate.
   - Get a token at [replicate.com/account/api-tokens](https://replicate.com/account/api-tokens)
3. **Run:** For Generate to work locally, use **`pnpm run dev:full`** (or `vercel dev`). Plain `pnpm run dev` only serves the frontend and does not expose `/api/generate-audio`. Otherwise use the deployed app.
