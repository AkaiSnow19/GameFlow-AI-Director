# Architecture

This document describes the intended first architecture. It is not an implementation log.

## Goal

Build a local-first creative workspace with a modern UI and a controlled AI Director workflow.

The foundation must prove that projects, assets, workflow modules, flow nodes, and provenance work before real AI or ComfyUI integration is added.

The immediate product workflow is the Creative Variant Generator track:

```text
Winning theme
-> brand/channel/market constraints
-> creative variant generator
-> A/B-ready variant pack
```

## Layers

```text
UI
-> Application services
-> Workflow module service
-> Runtime adapters
-> External workflow runtime
```

## First Implementation Shape

```text
apps/web
  React workspace UI.

packages/core
  Shared TypeScript contracts for projects, assets, modules, validation, and provenance.

packages/local-runtime
  Local project storage, file import, metadata persistence, and mock runtime support.
```

## Core Rules

- The UI must not call ComfyUI directly.
- The AI Director must not call ComfyUI directly.
- The app must keep the AI Director behind a model-independent interface.
- Manual workflow execution and AI Director execution must use the same module service.
- Workflow modules expose stable artist-facing inputs and outputs.
- Runtime-specific details belong in adapters.
- Saved projects must not depend on ComfyUI node IDs.
- Generated assets create new versions instead of overwriting source assets.

## Local Efficiency Rules

- Heavy jobs should be scheduled through a controlled job system.
- Only one heavy GPU workflow should own the GPU at a time until proven otherwise.
- Conversation state belongs to the application, not model memory.
- Runtime adapters must release resources after success, failure, or cancellation.
- Models and file paths should be configured centrally, not scattered through UI code.

## Planned Source Structure

```text
apps/
  web/
    src/
      app/
        App.tsx
        useProjectWorkspace.ts
      workspace/
        WorkspacePage.tsx
        components/
      assets/
      modules/

packages/
  core/
    src/
      assets/
      flows/
      projects/
      modules/
      provenance/

  local-runtime/
    src/
      storage/
      persistence/
      mock-runtime/

docs/
```

## First Runtime

The first workflow runtime should use deterministic local modules only.

The active hackathon module generates structured creative variant packs from a winning theme, brand guidelines, channel, and market. This proves the application contract without needing a local LLM, ComfyUI, CUDA, or GPU setup.

## Frontend Organization

The web app separates product state from presentation:

- `app/useProjectWorkspace.ts` owns project loading, saving, asset import, module registration, and module execution.
- `workspace/WorkspacePage.tsx` composes the workspace shell, owns the active six-stage UI state, derives downstream readiness gates, and provides Mira's current stage context.
- `workspace/components/*` renders focused UI areas such as assets, editor flow, top bar, and AI Director panel.
- `workspace/components/EditorFlow.tsx` uses React Flow for draggable visual nodes only.
- `workspace/components/VariantResults.tsx` renders stage-specific Review, Approve, Layout, and Export workspaces. Review owns candidate triage; Approve owns the A/B decision; Export resolves only persisted approved candidates.
- `workspace/variantWorkflowState.ts` contains pure approval resolution and review-freshness checks shared by UI logic and tests.

This keeps future workflow adapters, AI Director planning, and local project persistence out of low-level UI markup.

React Flow is a presentation dependency. It must not become the workflow runtime, saved project schema, or ComfyUI integration layer.

The right Director panel is a conversation surface, not a second dashboard. It receives the active stage context from `WorkspacePage`, shows recent useful messages and running activity, and sends contextual requests through the workspace service. The center workspace uses six explicit stages: Brief, Variants, Review, Approve, Layout, and Export.

## Flow Records

Projects now store persistent flow records:

```text
ProjectRecord
-> assets
-> provenance
-> flow.nodes
-> flow.edges
```

Flow nodes store:

- Node ID
- Node kind
- Module ID when applicable
- Input asset IDs
- Output asset IDs
- Artist-facing parameters
- Status
- Canvas position

This lets the canvas restore node positions and execution state after reload. It also prepares the app for AI Director plans and wrapped ComfyUI modules without making React Flow or ComfyUI the project data model.

## Active Workflow Modules

Current modules:

- `growth.creative-variant-generator`: creates channel- and market-specific copy, concept briefs, production notes, and A/B hypotheses. `targetVariants` is the generation source of truth: every row is one intentional channel-market pair with its own ratio, language, copy limit, and CTA. A market may appear in several rows (for example Thailand/Facebook and Thailand/TikTok); the app does not silently create a Cartesian product. The aggregate channel and market strings remain compatible summaries for older saved projects.
- `production.prepare-visual-brief`: turns one selected variant into a visual production brief for 3D rendering or ComfyUI concept generation.
- `mock.image-version`: legacy foundation module for validating image asset versioning.

The creative variant module is the primary competition workflow. ComfyUI image-generation modules should later consume variant briefs or ComfyUI prompt directions produced by this module.

## Campaign Brief Ingestion

Campaign briefs enter through a deterministic parser in `packages/core/src/campaign/campaignBriefParser.ts`.

The parser turns pasted UA briefs into structured campaign parameters before Mira or any workflow module runs:

- winning theme
- game title and campaign phase
- protected brand elements
- flexible elements
- forbidden changes
- target channel-market variants
- player motivations
- A/B test directions

This keeps brief ingestion reusable across UI, tests, local Director prompts, and future imports. Mira may later improve or revise the parsed structure, but the app should keep the editable structured brief as the source of truth for variant generation and compliance checks.

## AI Director Model Boundary

The app now defines a model-independent `DirectorModel` contract.

Current implementations:

- Mock Director: offline, deterministic, no network calls.
- Local OpenAI-compatible Director: talks to a local server such as LM Studio or Ollama.

The app should not depend directly on a specific Gemma version, runtime, quantization format, or paid API provider.

The Director has a shared application profile in `packages/core/src/director/directorProfile.ts`.
The current named Director is Mira, the GameFlow Creative Director. This profile defines her role,
operating principles, output focus, and safety rules. Runtime adapters include this profile in model
prompts, while the UI can display the same identity without duplicating prompt text.

Mira's memory should remain application-controlled. Project context, saved plans, brand rules,
campaign briefs, and generated assets should be stored by the app and passed into each request.
Do not rely on hidden model memory for important production context.

## Approved Director Plan Execution

The Director may propose a plan, but application code decides what can run.

Current behavior:

- The UI can run an approved Director plan only after the user clicks `Run approved plan`.
- The first executable plan action is intentionally limited to `growth.creative-variant-generator`.
- The app accepts either the exact registered tool ID or a clear creative-variant plan step from Mira.
- Unknown tools, raw ComfyUI graph requests, and visual brief steps are not executed automatically.
- Visual briefs still require choosing a generated variant first.

This keeps the agentic workflow useful while preserving the approved-tool boundary.

## Director Chat And Revision

Mira now supports a stage-aware conversational loop:

```text
user message + active stage context
-> revise the brief/plan or invoke a validated review action
-> save chat message on the project
-> show the recommendation or next step
-> wait for explicit human approval where required
```

Conversation messages are stored on `ProjectRecord.directorMessages` so they reload with the
local project. The chat is not an unrestricted execution channel. Review-stage requests such as
"review these candidates" call the same validated campaign-review application action as the UI.
Mira may prepare a reversible candidate draft or recommendation, but it cannot approve the A/B plan.

Current scope:

- Keep recent user and Mira messages visible in the Director panel.
- Use the same mock or local OpenAI-compatible Director provider selected in the UI.
- Save conversation state in local project storage.
- Apply validated `campaignUpdates` only while the user is working in Brief or Generated Variants.
- Apply explicit reversible Brief commands such as changing the winning theme or
  adding `TikTok / Thailand` immediately to the saved structured brief. Natural
  generation commands invoke the same registered creative-variant module as the
  Brief button; they do not create a second execution path.
- Route recognized Review and Approve commands through the same validated
  campaign-review service used by the stage controls. Informal requests such as
  "pick 3, two from Vietnam and one from Thailand" are parsed into a bounded
  candidate count and validated per-market quotas. The compare set updates in
  project state before Mira reports success, and the response names the actual
  candidates and any quota that could not be fulfilled.
- A Mira-created Review draft is also the current recommendation while its
  selected keys still match the compare set. This removes a redundant second AI
  action in Approve. Editing the draft makes the recommendation stale; Mira must
  review the changed set again. Human approval persists only Mira's final
  selected keys, which are the only candidates eligible for Layout and Export.
- Route recognized Layout requests such as "draw the boxes" through the mounted,
  stage-scoped composition action rather than the generic planning chat. The
  action is available only while an approved creative is open in Layout, uses
  the same validated vision-analysis path as the artboard, and applies only
  editable crops and boxes. Layout command routing accepts natural action
  language such as arrange, adjust, refine, frame, crop, and draw. If the local
  vision request fails, the same action applies clearly labelled local
  safe-area boxes instead of silently doing nothing.
- Keep A/B approval, expensive modules, and irreversible actions behind explicit user confirmation.

For responsive image composition, Mira returns a validated full subject, a
separate face/upper-body focal region, and an initial crop proposal. The browser
derives exact ratio-safe crops for the remaining formats, keeps the focal region
inside every crop, and ranks model plus responsive box proposals through a final
collision-safety pass. Headline, CTA, logo, and metadata geometry cannot blindly
trust model coordinates or overlap one another. Wide 16:9 framing is allowed to
favor the hero's face, upper body, or key weapon over an unreadable full-body
frame. All accepted geometry remains editable on the artboard.

## Variant Pack Export

Approved creative test packs can be exported locally as a combined campaign
PDF, one PDF and PNG per approved creative, copied Markdown, and JSON audit data.

- PDF handoffs embed the deterministic channel-matched layout preview and
  approved copy, score, compliance, testing, localization, and production data.
- TikTok defaults to 9:16, Facebook/Instagram to 4:5, social feed to 1:1,
  and YouTube/web to 16:9 unless the campaign target matrix specifies a ratio.
- The PDF renderer is loaded only on demand. Browser canvas renders high-resolution
  report pages so localized Unicode text remains visually exact; jsPDF packages
  those pages into deterministic PDF files.
- Markdown remains available through Copy handoff.
- JSON uses the `gameflow.variant-pack.v1` schema shape from `packages/core/src/exports/variantPackExport.ts`.
- Export candidates come only from a valid `approvedTestPlan.candidateKeys` snapshot; there is no filter/all-variant fallback.
- The JSON export includes campaign fields, approved variants, asset metadata, and provenance when available.
- Export is browser-local and does not require a backend or paid API.
- Mira does not generate PDF bytes or invent export fields. Export consumes the
  current human-approved structured state and remains available without a model.

## Deterministic Creative Preview Rendering

The static creative preview renderer is browser-local and deterministic.

- Variant copy is stored as structured data.
- Template presets live in `apps/web/src/workspace/creativePreview/creativePreviewTemplates.ts`.
- Templates map to renderer controls such as text placement, box preset, backing style, typography style, and composition overrides.
- The preview/export renderer consumes template settings and layout boxes; it does not ask an image model to render final text.
- Future vision models should suggest a template ID, crop focus, protected regions, and normalized layout boxes as validated JSON.
- PixiJS, Remotion, GSAP, or SVG server rendering should be added only when the deterministic template engine needs animation, heavy interactivity, or higher-fidelity static output.
