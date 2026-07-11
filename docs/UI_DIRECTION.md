# UI Direction

This document captures the intended product feel for the first usable interface.

## Product Feel

GameFlow AI Director should feel like a modern creative production workspace, not a technical AI dashboard.

The interface should make advanced local workflows feel safe, visual, and direct:

```text
Project assets
-> workflow stages
-> AI Director plan
-> confirmed execution
-> reusable outputs
```

## Primary Layout

The first workspace should use a three-zone layout:

```text
Left rail: project navigation and asset groups
Center: visual workflow canvas or asset workspace
Right rail: AI Director, proposed plan, approved tools, execution status
```

The center area should be the main focus. It should show large visual previews, workflow stages, selected assets, and generated results.

## Visual Workflow

Workflow stages should be represented as clear cards or steps, for example:

```text
Concept
-> Character Sheet
-> Extract Parts
-> 3D Preview
```

The app must not hard-code this sequence. It is only an example of how approved modules may appear in a project.

Each step should show:

- Artist-facing module name.
- Main visual preview.
- Status such as ready, running, completed, failed, or cancelled.
- Minimal action controls.
- Connection to source and output assets.

## AI Director Panel

The AI Director panel should show:

- Recent artist request.
- Proposed plan.
- Editable parameters when needed.
- Clear confirmation action before expensive workflows run.
- Approved tools available for the current project.
- Human-readable errors and next steps.

The AI Director should guide execution, but application code must still validate every tool call.

## Asset Navigation

Assets should be browsed by generic kind, tags, and project meaning.

Examples:

- `image` tagged `concept`
- `image` tagged `character-sheet`
- `image` tagged `armor`
- `mesh` tagged `preview`
- `mask` tagged `selection`

Avoid foundational code types such as `CharacterArmorAsset`. The UI may display artist-friendly labels like `Armor`, but the data model should remain generic.

## Modern UI Principles

- Dark theme with strong visual hierarchy.
- Large readable previews.
- Compact side panels.
- Clear selected state.
- Visible progress and cancellation.
- Fewer panels shown at once.
- Advanced technical settings hidden by default.
- No ComfyUI node IDs or model wiring in normal UI.
- No arbitrary workflow graph editor in the MVP.

## First Milestone UI

For Milestone 001, the UI should be much smaller than the full concept.

Build only:

- Project open/create area.
- Image import action.
- Asset grid or asset strip.
- One selected asset preview.
- One mock workflow module card.
- Output asset display after running the mock module.
- Simple reload verification.

The AI Director panel can be represented by a placeholder plan panel at first. Real chat behavior should wait until project assets, modules, execution, and provenance are reliable.

## Current UI Direction

The first workspace should stay closer to a clean editor flow than a dashboard.

The center should behave like a simple canvas:

```text
Winning theme -> creative variant generator -> A/B test pack
```

Assets and AI Director controls should stay in side panels. This keeps the main area available for future visual workflow editing, branching, comparisons, masks, previews, and selected-output refinement.

The current UI is intentionally minimal and should be treated as a product shell, not the final art direction.

The current editor canvas supports draggable nodes, pan, zoom, and fit-view controls. Dragging assets from the asset panel into the canvas is not implemented yet; that should be added only after the project model defines what a dropped asset creates or changes.

The canvas nodes now represent saved project flow records, not temporary UI-only cards. This allows future AI Director plans and ComfyUI workflow modules to appear as editable, runnable nodes while keeping the actual workflow contract in application code.

For the hackathon demo, the UI should prioritize:

- Entering or selecting a winning theme.
- Showing brand/channel/market constraints.
- Running the variant generator.
- Reviewing structured variant packs.
- Exposing production notes for 3D, rendering, and ComfyUI workflows.
