# Milestone 002: Creative Variant Generator

## Status

Active next milestone.

## Purpose

Pivot the first usable workflow toward the Creative Variant Generator track while preserving the local-first workflow module foundation.

## User Story

As a game growth or creative team, I can enter a winning theme, brand constraints, channel, and market, then generate structured creative variants ready for A/B testing and production.

## Scope

Build:

1. A creative variant generator module.
2. Structured inputs for winning theme, brand guidelines, channel, market, locale, seasonal moment, player motivation, tone, and variant count.
3. A deterministic local mock generator first.
4. Variant pack assets stored as project assets.
5. Flow nodes that represent theme input, variant generation, and output pack.
6. Provenance for generated variant packs.
7. Tests for variant generation and saved output metadata.

Current implementation also includes:

- Editable campaign brief fields in the AI Director panel.
- Locale, seasonal moment, and player motivation inputs.
- Generated variant cards for review.
- Copy/export affordance for the generated Markdown pack.
- A `Prepare Visual Brief` module that turns one variant into a ComfyUI-ready production brief.
- A visual production queue in the UI.

## Output Format

Each variant pack should contain:

- Hook copy.
- Primary copy.
- CTA.
- On-screen text.
- Concept brief.
- Shot list.
- 3D/render direction.
- ComfyUI prompt direction.
- Localization notes.
- A/B hypothesis.

## Out of Scope For This Milestone

- Real LLM integration.
- Real ComfyUI execution.
- Automated image generation.
- Ad platform API submission.
- Performance prediction.
- Multi-user review.

## Why This Milestone Matters

This directly addresses the hackathon track:

```text
winning theme -> on-brand channel/market variants -> A/B-ready creative pack
```

It also creates a clean place to plug in later image, ComfyUI, 3D render, and export workflows.

## Demo Priority

The demo should optimize for a publisher/growth-team audience:

1. Show time-to-first-variant.
2. Show that generated variants obey channel and market constraints.
3. Show that each variant is production-ready, not only copy.
4. Show how 3D/render/ComfyUI notes become the bridge to actual creative production.

## Next Collaboration Point

While local models and ComfyUI workflows are researched, the application should treat generated variant briefs as the source of truth for visual production.

The next real workflow should consume one selected variant and produce a concept frame or image prompt output.

The current bridge module already creates the structured input that a future ComfyUI image workflow should consume:

```text
selected variant
-> visual production brief
-> ComfyUI concept-frame workflow
-> generated image asset
```
