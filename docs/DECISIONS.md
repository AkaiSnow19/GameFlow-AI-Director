# Decisions

This file records architecture decisions that affect the project direction.

## 001. Prove the Foundation Before Real AI Workflows

Status: accepted

The first milestone will use a mock workflow module instead of ComfyUI or a real AI model.

Reason:

- Project creation, asset storage, module registration, execution, versioning, and reload behavior are required for every later workflow.
- Real AI integration is expensive to debug if the application foundation is not stable.
- A mock module lets the UI and workflow contract be tested quickly and locally.

## 002. Use Generic Assets

Status: accepted

Assets should use generic kinds such as `image`, `mask`, `mesh`, `material`, `scene`, and `metadata`.

Domain meaning such as `character`, `armor`, `prop`, or `environment` belongs in tags and metadata.

Reason:

- The product should support many game-art workflows, not only characters or armor.
- Generic assets make workflow modules reusable across categories.

## 003. Keep ComfyUI Behind Runtime Adapters

Status: accepted

ComfyUI will be treated as an internal workflow runtime, not the application architecture.

Reason:

- Saved projects and UI components should not depend on ComfyUI node IDs.
- Workflows should be wrapped as stable application modules with artist-facing inputs.
- The backend can change later without breaking the product model.

## 004. Start With a Web App Development Shell

Status: accepted

The first app should use React, TypeScript, and Vite.

Reason:

- This is the smallest practical stack for a modern interactive UI.
- It keeps the first milestone focused on product behavior instead of desktop packaging.
- Desktop packaging can be added later after the workflow foundation is working.

## 005. Use Browser IndexedDB for the First Foundation Pass

Status: accepted

The first implementation stores the active project in browser IndexedDB.

Reason:

- It proves create, import, execute, version, provenance, and reload behavior quickly.
- It avoids adding a backend or desktop shell before the product model is stable.
- It avoids the very small quota and synchronous failure behavior of browser local storage.
- It is still not intended for large production assets.

Future work:

- Move project persistence to real local project folders.
- Store large asset binaries as files, not JSON data URLs.
- Keep the same core project and asset contracts where possible.

## 006. Use React Flow for the Editor Canvas

Status: accepted

The center editor canvas uses `@xyflow/react` for draggable workflow nodes, edges, pan, zoom, and fit-view controls.

Reason:

- Canvas interactions are easy to get wrong when hand-rolled.
- Node dragging, viewport transforms, and edge rendering are established UI behavior.
- The app still owns workflow meaning, validation, execution, provenance, and storage.
- React Flow is only the visual canvas layer, not the workflow runtime or project data model.

Boundary:

- Workflow modules must still use the application-level module contract.
- React Flow node IDs must not become runtime workflow IDs.
- ComfyUI node IDs must not leak into this canvas model.

## 007. Pivot Immediate Product Framing To Creative Variant Generator

Status: accepted

The immediate hackathon objective is the Creative Variant Generator track.

The product should lead with:

```text
winning theme -> channel/market variants -> A/B-ready creative pack
```

Reason:

- This directly matches the competition problem.
- It gives the product a clearer business and hiring story.
- The existing module, asset, flow, and provenance foundation still applies.
- 3D, rendering, ComfyUI, and game-art workflows become production advantages behind the variant briefs.

Boundary:

- Do not turn the product into a generic ad-copy chatbot.
- Do not lead the demo with raw ComfyUI graphs or technical 3D tooling.
- Keep outputs structured and production-ready for game marketing teams.

## 008. Give The AI Director A Shared Application Profile

Status: accepted

The AI Director is named Mira and uses a shared profile owned by `packages/core`.

Reason:

- The Director identity should be consistent across UI, mock planning, and local model prompts.
- The profile gives local models stable role instructions without coupling the app to Gemma, LM Studio, or a paid API.
- Future chat memory should be project-controlled context, not hidden model memory.

Boundary:

- The profile is not a workflow executor.
- Mira must still use approved tools and wait for confirmation before expensive or irreversible actions.
- Project facts, brand rules, and campaign memory must be stored explicitly by the application.

## 009. Render Campaign Text Deterministically

Status: accepted

Creative variant key art may come from imported assets, ComfyUI workflows, or other approved image-generation modules, but final campaign text should be rendered by the application from structured copy data.

Reason:

- Image models often misspell localized marketing text, especially for Vietnamese, Thai, Indonesian, and other market-specific copy.
- Growth teams need exact, reviewable strings for headlines, CTAs, legal lines, and localized messaging.
- Deterministic rendering keeps preview, export, compliance review, and JSON metadata aligned.
- The same copy can be reused across static previews, future SVG output, and future video templates.

Boundary:

- Official logos should remain approved image or vector assets, not regenerated by an image model.
- React and canvas are sufficient for the current static preview/export pass.
- Do not add PixiJS, Remotion, GSAP, or server-side SVG rendering until the simpler typography template engine needs those capabilities.
- Any future vision model should propose layout boxes and crop guidance as validated JSON; it should not directly own final text rendering.

## 010. Separate Agent Recommendation From Human Approval

Status: accepted

Candidate review and A/B plan approval are separate workflow stages:

```text
Review draft -> Mira recommendation -> Human approval -> Layout -> Export
```

Reason:

- Mira should be agentic enough to inspect generated variants and prepare a focused draft without creating a chain of small UI buttons.
- Approval is a meaningful, reversible human decision and should not be hidden inside the Review screen.
- A recommendation must be tied to the exact candidate set it reviewed; changing that set makes the recommendation stale.
- Export must resolve candidates only from the persisted approved plan, never from filters, current selection, or an unapproved recommendation.

Boundary:

- Mira may prepare or refresh a candidate draft and recommend a plan.
- A newly applied Mira draft doubles as the current recommendation while its
  selected keys still match the editable compare set; Approve does not require
  another mandatory AI button press.
- Mira must not silently approve the A/B plan.
- Human approval snapshots Mira's final recommended candidates, which may be a
  focused subset of the reviewed compare set.
- Layout and Export remain unavailable until the current candidate set has a valid human approval.
- Future layout persistence should attach prepared deliverables to approved candidate keys and ratios rather than weakening the approval gate.

## 011. Generate Creative Handoff PDFs Deterministically

Status: accepted

Stage 6 creates presentation-ready PDF handoffs from approved structured variant
data and the deterministic layout renderer. Mira may provide reviewed rationale
and composition guidance, but it does not generate document bytes.

Reason:

- Approved copy, compliance, scores, and provenance must not be hallucinated or
  omitted during export.
- A deterministic report remains available offline when the local model is not loaded.
- Per-variant PDF and PNG files make creative handoff clearer than the previous
  three unrelated browser downloads.
- `jspdf` is loaded only at export time and provides a maintained, browser-local
  PDF container without introducing a second UI or report framework.
- High-resolution canvas pages preserve Vietnamese, Thai, Indonesian, and other
  browser-supported scripts without bundling several PDF-specific font families.

Boundary:

- Export includes only candidates captured by the current human-approved plan.
- Canvas-rendered report text is visually exact but is not selectable PDF text.
  If searchable/selectable documents become a production requirement, add
  licensed embedded Unicode fonts and a text-layout layer as a dedicated milestone.
- Layout state should eventually persist per approved candidate and ratio. The
  current export uses prepared ratio settings when available and clearly falls
  back to the campaign/channel target format.
