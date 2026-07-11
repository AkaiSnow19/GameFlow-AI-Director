# GameFlow AI Director

GameFlow AI Director is a local-first creative workspace for game growth teams. It turns one winning UA theme into localized, channel-ready creative variants, then guides the team through review, A/B approval, layout preparation, and export.

```text
Campaign brief
→ generated variants
→ Mira-assisted review
→ human A/B approval
→ channel-ready layouts
→ exportable handoff package
```

## What it demonstrates

- A campaign brief with brand rules, markets, channels, and localized CTA constraints.
- Structured creative-variant generation across channel–market targets.
- Mira, a stage-aware creative director that can review, select, and refine candidates through chat.
- Human-controlled A/B test approval; Mira recommends but never silently approves.
- Editable layout previews for 9:16, 4:5, 1:1, and 16:9 placements.
- Clean handoff exports: campaign PDF, per-variant PDF, PNG previews, and JSON metadata.

## Tech stack

- React + TypeScript + Vite
- Local browser project storage
- Local OpenAI-compatible model support through LM Studio (optional)
- Typed workflow modules and provenance-aware assets

## Requirements

- Node.js 20 or newer
- npm 10 or newer

Optional for local Mira AI review and refinement:

- [LM Studio](https://lmstudio.ai/) running an OpenAI-compatible local model server on `http://127.0.0.1:1234`.

The app remains usable with deterministic local review fallback when a local model is unavailable.

## Install and run

```bash
git clone https://github.com/AkaiSnow19/GameFlow-AI-Director.git
cd GameFlow-AI-Director
npm install
npm run dev
```

Open the URL printed by Vite (normally `http://127.0.0.1:5173`).

To build the production bundle:

```bash
npm run build
```

## Verify the project

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

## Optional local Mira setup

1. Start LM Studio's local server on port `1234`.
2. Run `npm run dev`.
3. Open Mira's settings in the app and choose the available local model.

Vite proxies browser requests through `/lmstudio`, so no API key is required or stored by the application. See [Local model setup](docs/LOCAL_MODEL_SETUP.md) for the detailed guide.

## Public repository hygiene

This repository intentionally excludes local model weights, checkpoints, private imports, generated handoffs, environment files, logs, and build output. Do not commit credentials or campaign assets that are not cleared for public use.

## Project documents

- [Product vision](docs/PRODUCT_VISION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Hackathon track](docs/HACKATHON_TRACK.md)
- [VNGGames strategy](docs/VNGGAMES_STRATEGY.md)
- [Local model setup](docs/LOCAL_MODEL_SETUP.md)
- [Engineering guidance](AGENTS.md)

## Current scope

GameFlow is a hackathon MVP centered on creative-variant generation for UA and growth teams. It does not execute arbitrary ComfyUI graphs, download model files, or claim real ROAS/performance prediction.
