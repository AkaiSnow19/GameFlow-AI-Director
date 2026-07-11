# Codex Handoff

## Current Objective

Build **GameFlow AI Director** into a clean, local-first Creative Variant Generator for the VNGGames hackathon track.

The demo should communicate this in the first 30 seconds:

```text
Winning game UA theme
-> brand/IP and channel-market constraints
-> localized creative variants
-> production-ready concept briefs
-> A/B test package
```

Primary workflow:

```text
Campaign Control Map
-> 1 Input / Brief
-> 2 Generated Variants
-> 3 Review
-> 4 Approve
-> 5 Layout
-> 6 Export
```

Mira should feel like a Creative Director on the right side. The main workspace handles campaign setup, generation coverage, review approval, layout, and export.

## Must-Read Context

Before making changes, read:

- `AGENTS.md`
- `docs/PRODUCT_VISION.md`
- `docs/VNGGAMES_STRATEGY.md`
- `docs/HACKATHON_TRACK.md`
- this file

Important: `PRODUCT_VISION.md` is long-term direction, not a sprint backlog. Current work should stay focused on the hackathon Creative Variant Generator track.

## Hackathon Positioning

This app should not present as a generic ad-copy tool or a raw ComfyUI/node tool.

The winning angle is:

```text
GameFlow turns one winning game ad theme into localized, channel-ready creative variant packs with copy, concept briefs, production notes, and A/B hypotheses.
```

For VNGGames, emphasize:

- Southeast Asia market awareness.
- Channel-specific UA formats.
- Brand/IP safety.
- Production-ready handoff for game artists, 3D/render, and ComfyUI workflows.
- Fast time-to-first-variant.
- A/B test readiness.

Avoid:

- Raw ComfyUI node language.
- Claims of real ROAS/performance prediction.
- Presenting the app as only a character/game-asset generator.
- Letting stale local-storage data or raw LM Studio errors show during demo.

## Completed Work

- Rebuilt the campaign decision path as six explicit stages: **Brief -> Variants -> Review -> Approve -> Layout -> Export**. The old comparison screen is no longer nested inside Review or reused as Export.
- Simplified Stage 3 to candidate triage: Mira can build or refresh the editable draft directly, the artist can add/remove candidates, and one `Continue to Approve` action advances the flow.
- Promoted the A/B plan to its own Stage 4 approval checkpoint. Mira compares only the current draft, stale recommendations cannot be approved, evidence remains collapsed, and human approval is still required before downstream work.
- Hard-gated Layout and Export on a current approved plan. Export now resolves candidates only from `approvedTestPlan.candidateKeys`; it never falls back to filters, all variants, or an unapproved compare set.
- Replaced the old Export comparison dashboard with a compact approved-package manifest and one primary package action. Draft and rejected variants are visibly excluded.
- Made Mira stage-aware and conversation-first. The right panel now shows a compact current-stage context, four useful recent messages, inline running activity, and a fixed composer. Asking Mira to review/pick candidates in Review or recommend a plan in Approve invokes the shared review action; approval remains explicit.
- Added pure approval/review-freshness helpers plus focused Review/Approve/Export component tests. Current validation is 21 test files / 89 tests.

- Simplified the Stage 4 Layout presentation shell: the approved creative now sits in a dedicated artboard, Mira's composition guidance is a compact adjacent panel, and output formats live in a horizontal filmstrip. The generic review filters, history, and command controls are intentionally hidden in Layout so the stage reads as a production handoff rather than another dashboard.
- Added a real local vision-composition proposal path for Stage 4:
  - `Analyze with Mira` downsizes the selected source image and sends it plus compact channel/copy context to the configured OpenAI-compatible local model.
  - The model returns a validated hero focal box plus logo, headline, and CTA safe boxes; the artist previews those outlines and explicitly applies them before editable layout state changes.
  - `google/gemma-4-e4b` was confirmed to accept the OpenAI-compatible image message format through the local LM Studio server. Its loose response variations are normalized safely by the runtime adapter.
  - The deterministic image analysis is still available and visibly labelled as a local fallback; it must not be presented as Mira vision.
- Simplified Layout edit mode: it now keeps one active artboard and the format filmstrip instead of rendering four full canvases. Less-common controls are behind an `Advanced controls` disclosure.
- Reworked Mira vision from generic cross-format boxes into a character-aware crop workflow:
  - one Gemma source inspection identifies the hero/focal subject;
  - the browser validates and derives independent aspect-correct crops for 9:16, 4:5, 1:1, and 16:9;
  - crop, text placement, and composition overrides are stored separately per format so geometry cannot leak between ratios;
  - the artist previews all four proposals and explicitly applies the crop set;
  - responsive headline/CTA geometry comes from the deterministic typography renderer, positioned opposite the cropped character;
  - Mira only provides explicit editable Logo and Meta boxes because those elements have stable dimensions.
- Disabled copy backing for the current Layout milestone. The translucent copy plate and global dark readability overlay are not rendered when backing is `none`, and the backing control is hidden until that visual treatment is revisited.
- Refined the crop policy after live visual feedback:
  - Landscape crops now prioritize the character's face and upper body when the full vertical silhouette cannot physically fit 16:9, instead of drifting down toward the legs.
  - Square and Landscape responsive copy regions are narrower and sit near an outer top edge to reduce overlap with a central hero.
  - Each applied format offers `Use default <ratio> framing`, which discards only that format's Mira crop and restores the deterministic default without affecting the other ratios.

- Pivoted the product toward Creative Variant Generator while preserving local-first workflow-module architecture.
- Added project creation/opening, image import, mock/versioned asset foundation, reload persistence.
- Added campaign brief parsing, VNG demo preset loading, channel/market/localization fields, and generated variant packs.
- Added LM Studio-compatible Director support behind a model-independent configuration.
- Added Mira chat/refinement behavior, variant scoring, compliance checks, shortlist flow, compare shortlist view, and Mira/rule review fallback.
- Added deterministic layout preview/export pipeline with ratios, templates, source backgrounds, logo selection, text placement, draggable boxes, PNG export, JSON export, and test-pack export.
- Reworked the shell into a two-column workspace: main workflow plus Mira panel.
- Added a demo-first **Campaign Control Map** entry screen.
- Added **Open VNG Demo Campaign** action from the Campaign Control Map. It loads the VNG preset and opens `1 Input / Brief`.
- Removed the old bottom `Advanced workflow map` drawer because it blocked lower brief sections and confused the UI.
- Made the workflow stepper session-oriented:
  - `1 Input / Brief` opens source image and brief/rule editing.
  - `2 Generated Variants` opens generated pack status, metrics, matrix/cards/activity, and next actions.
  - `3 Review` opens the review dashboard.
- Redesigned `1 Input / Brief` toward the reference:
  - source assets
  - readiness score
  - winning theme
  - brand rules
  - target channels/markets
  - channel-market matrix
  - A/B objective and baseline
  - collapsed paste/advanced settings
- Redesigned `2 Generated Variants` with:
  - metrics
  - Coverage Matrix
  - Variant Cards
  - Generation Activity
  - Generate fresh run
  - Regenerate failed
  - Send to Review
  - Prepare shortlist
- Completed Stage 1 demo polish:
  - VNG demo campaign summary for `Operation: Iron Pulse`
  - `Generate 12 Variants` CTA and explicit generated-output strip
  - larger selected source creative preview
  - `Reset to Fresh VNG Demo` preserves source assets while clearing generated campaign outputs
- Upgraded Stage 2 into a campaign decision surface:
  - Variant Cards are now the default view.
  - A Campaign Story panel shows the winning theme, purpose, target coverage, and A/B angles.
  - Variants are grouped into localized channel-market test families rather than shown as one undifferentiated 12-card grid.
  - `Review this variant` now opens Stage 3 with the clicked variant selected.
- Added a compact Review Campaign Decision Brief above Stage 3:
  - campaign/theme context
  - test angles being compared
  - Mira’s current verdict for the selected variant
  - shortlisted count and current leading candidate
- Clarified stage ownership across the workflow:
  - Stage 3 is now Creative Review and contains candidate decisions plus a persistent A/B Test Shortlist tray.
  - The shortlist shows target-family coverage and has explicit `Review candidates` and `Shortlist` actions.
  - Stage 4 is now a real Layout entry point and opens the deterministic layout composer.
  - Stage 5 is now a real Export entry point; handoff, JSON, and test-pack export actions only appear there.
  - Selecting `Edit layout` from a reviewed candidate carries that exact variant into Stage 4.
- Historical Review-stage work, superseded by the flexible shortlist model below:
  - Review CSS now reserves a row for every visible section, preventing filters from overlapping the review panels.
  - The former one-lead-per-channel-market shortlist behavior must not be restored.
- Completed a compactness and clarity pass:
  - The Review campaign brief and shortlist state are now one decision-progress bar with shortlist count and `Review candidates` / `Open shortlist` actions.
  - The selected variant has one primary command: `Add to Review Shortlist` or `Remove from shortlist`.
  - The top-right state is a read-only shortlist status pill.
  - Stage 2 campaign story is condensed into a desktop-friendly single-row summary so Variant Cards begin higher in the viewport.
- Reworked the workspace chrome toward the compact reference:
  - Project identity bar reduced from 68px to 52px.
  - Workspace actions and the five-stage workflow navigation now share a single 54px row.
  - Removed the redundant large workflow title from the top chrome.
  - The compact workflow row remains horizontally usable on mobile.
- Historical intermediate A/B Test Plan model, superseded below:
  - The former target-coverage gate and `Choose <channel> <market> lead` action are no longer part of the current shortlist behavior.
- Superseded the restrictive one-lead-per-target shortlist behavior:
  - Review Shortlist is now a flexible candidate basket and can include several ideas from the same or different targets.
  - Comparison begins with a concise shortlist summary.
  - The detailed final A/B Test Plan appears only after Mira reviews the shortlist.
- Refined Stage 3 shortlist comparison for normal desktop use:
  - Mira's default view is a compact verdict with up to three selected candidates.
  - Review rationale/A-B plan evidence and the detailed comparison table are expandable sections.
  - Both evidence sections reset closed when the shortlist or Mira review changes, including after hot reload.
  - Compare mode now uses a document-style center-pane scroll layout; expanded evidence and tables are reachable at normal browser zoom instead of being clipped by a fixed grid row.
  - The five-step Mira review panel is visible while review is running; after completion it becomes a single compact success line.
- Fixed the VNG target-matrix generation bug:
  - if `targetVariants` exists, generation uses those exact target pairs;
  - broad comma-separated `channel`/`market` values only cross-product when no structured target matrix exists;
  - VNG demo should now generate `4 target pairs x 3 variants = 12 variants`, not `48 variants / 36 blocked`.
- Coverage Matrix now shows off-brief cross cells as `Not requested`, not failed/blocked.
- Added Mira quick actions by stage context.
- Added Mira review state chips:
  - `Brief mode`
  - `Mira reviewing`
  - `AI reviewed`
  - `Rule fallback`
  - `Rule reviewed`
- Sanitized local-model/JSON parse errors so raw schema errors are not shown in Mira chat/status. Existing raw errors in local storage are sanitized on display.
- Redesigned the Stage 3 decision model so Mira is agentic without silently taking control:
  - the editable **Compare set** (stored in the legacy `shortlistedVariantKeys` field) is separate from Mira's recommendation;
  - **Ask Mira to prepare review** evaluates every generated variant and proposes a focused compare set without changing artist selections;
  - **Ask Mira to recommend plan** evaluates only the Compare set;
  - **Apply Mira's set** and **Approve A/B plan** are explicit artist actions;
  - approved plans are stored separately and are invalidated when the Compare set or a refined variant changes.
- Moved live Mira review progress into the right-side Mira panel, condensed chat to the three newest messages, and collapsed optional quick prompts so Review remains a decision surface rather than a status dashboard.
- Fixed completed-action cursor behavior: disabled controls now use `not-allowed`; approved plans show a completion state, not a disabled approval button.
- Made the approved-plan handoff explicit: each Mira-recommended A/B cell now has its own `Prepare layout` action, so Stage 4 receives a deliberate candidate instead of an arbitrary first item.
- Compressed Review into a decision surface: it retains the read-only creative preview and Compare-set action, but no longer exposes ratio switching, production-brief generation, layout editing, or inline refinement. The inspector starts with a compact decision snapshot; score, rationale, copy, production, and compliance details are disclosures.
- Review readability follow-up: selected creative titles have stronger hierarchy, Score details open by default, and the inspector uses normal document flow with an always-visible independent vertical scroll region. Open disclosures are no longer clipped, so all score, copy, production, and compliance details remain reachable in the fixed Review workspace.
- Started the Stage 4 composition-assistant slice without claiming an unvalidated vision model: `compositionProposal.ts` turns existing local image analysis into a typed, editable headline/CTA/logo safe-area proposal. Layout now shows its confidence, text-tone recommendation, and explanation; `Apply editable boxes` only changes the deterministic overlay controls, never source art. Two unit tests cover proposal and fallback behavior.
- Rebuilt the Stage 4 shell after live UI feedback: Layout no longer inherits pack history, Review filters, or Mira review controls. It uses a two-row dedicated workspace (compact header + compositor); default preview mode shows only the template, Preview/Edit control, score, and export. The composition proposal now lives in the right-side format rail instead of pushing into the canvas, preventing the previous text/canvas overlap.

## Exact Files Changed Recently

- `apps/web/src/workspace/WorkspacePage.tsx`
  - Main layout is `EditorFlow` plus `DirectorPanel`.
  - Persistent `AssetSidebar` is not mounted.

- `apps/web/src/workspace/components/EditorFlow.tsx`
  - Owns workflow session state: `flow`, `brief`, `generated`, `variants`.
  - Contains the Campaign Control Map, stepper, `BriefWorkspace`, and `GeneratedVariantsWorkspace`.
  - VNG demo brief text and parsed preset live here.
  - `Open VNG Demo Campaign` loads preset and jumps to brief.
  - `GeneratedVariantsWorkspace` contains Coverage Matrix, campaign story, grouped Variant Cards, and Generation Activity.
  - Keeps the selected variant key when moving from a Stage 2 card into Review.
  - Coverage Matrix supports `Not requested` cells.

- `apps/web/src/workspace/components/DirectorPanel.tsx`
  - Focused Mira chat panel.
  - Context card shows current focus and review state chip.
  - Stage-aware quick actions.
  - Sanitizes old stored raw JSON/local-model errors for display.

- `apps/web/src/app/useProjectWorkspace.ts`
  - Project/workspace orchestration.
  - `sendDirectorMessage` now uses user-safe Director error messages.
  - `autoShortlistVariantPack` stores sanitized fallback reasons.
  - Local model parse/network failures now become artist-safe messages.

- `apps/web/src/workspace/components/VariantResults.tsx`
  - Owns the Review, shortlist comparison, Layout, and Export workflow.
  - Review Shortlist is a flexible candidate basket, not one constrained lead per target.
  - Compare mode shows a compact Mira verdict and final-pick cards first; detailed rationale/A-B plan and comparison table are controlled disclosures.
  - The compare view resets disclosures after a new shortlist/review and owns vertical scrolling in the central pane.
  - Contains Mira campaign review, scorecards, layout preview, PNG/JSON/Markdown export.

- `apps/web/src/styles.css`
  - Updated shell, workflow map, brief session, generated session, matrix/cards/activity, review workspace, and Mira state styling.
  - Compare mode is document-style and scrollable; Review workspace remains a fixed-panel layout with its own internal scroll behavior.

- `apps/web/src/app/App.test.tsx`
  - Smoke tests updated for Campaign Control Map and VNG demo entry.

- `packages/core/src/modules/creativeVariantGeneratorModule.ts`
  - Generation now uses structured `targetVariants` as the generation matrix when present.
  - Manual channel-market cross-product remains for non-structured inputs.

- `packages/core/src/modules/creativeVariantGeneratorModule.test.ts`
  - Added regression test for VNG-style target matrix.

- `packages/core/src/modules/creativeVariantCompliance.test.ts`
  - Updated off-target compliance test to mutate a generated variant instead of relying on old cross-product behavior.

- `docs/VNGGAMES_STRATEGY.md`
  - VNG strategy context.

- `docs/HACKATHON_TRACK.md`
  - Track requirements and win conditions.

- `docs/CODEX_HANDOFF.md`
  - This file.

## Important Architectural Decisions

- ComfyUI remains an internal runtime only.
- UI, project files, and Director prompts must not depend on ComfyUI node IDs.
- Do not implement universal ComfyUI import or arbitrary graph execution.
- Workflow operations must go through stable app-level modules and shared services.
- UI and Mira must not call ComfyUI directly.
- The AI Director remains model-independent. Do not couple core code to one Gemma version, LM Studio detail, or tool-calling format.
- Manual execution and Mira execution must use the same workflow/module service.
- Generated outputs must be new assets/versions with provenance. Do not overwrite source assets.
- Preview/export uses deterministic UI/canvas rendering for readable localized text, not image-model text generation.
- Scores are **creative readiness** signals, not real performance or ROAS predictions.
- The node/campaign map is an entry/control surface. The demo should lead with VNG campaign flow, not generic graph tooling.

## Current UX State

### Campaign Control Map

- Default workspace entry is now the Campaign Control Map.
- It has:
  - `Open VNG Demo Campaign`
  - `Open Input / Brief`
  - `Open Generated Variants`
  - `Review variants` when a pack exists
- The graph still exists, but it should be presented as a campaign control map, not the main product value.

### 1 Input / Brief

Current structure:

- source assets
- readiness score
- winning theme
- brand rules
- target channels/markets
- channel-market matrix
- A/B objective and baseline
- collapsed paste full brief
- collapsed advanced brief settings

Known issue: still dense. It should become more preset-led and more judge-readable.

### 2 Generated Variants

Current structure:

- metrics: total, ready, needs review, blocked
- Coverage Matrix
- Variant Cards
- Generation Activity
- next actions: generate, regenerate failed, send to review, prepare shortlist

Important: After generating a fresh VNG demo pack, expected output is 12 variants, not 48.

### 3 Review

Current Review flow:

- Review is only for candidate triage; it no longer contains a nested comparison document.
- `Ask Mira to review` evaluates the generated pack and writes a reversible candidate draft directly.
- The artist may add or remove candidates before selecting `Continue to Approve`.
- Score details remain open by default, while rationale/copy/production/compliance use scrollable disclosures.

### 4 Approve

- Mira compares only the current Review draft and recommends the A/B test plan.
- If the draft changes, the recommendation becomes stale and approval is blocked until Mira refreshes it.
- The artist explicitly approves the plan; Mira never auto-approves.
- Supporting rationale and the detailed comparison table remain collapsed by default.

### 5 Layout

Layout accepts only approved candidates, includes an approved-creative switcher, and retains the focused character-aware crop/composition workspace.

### 6 Export

Export is a dedicated approved-package manifest. It includes only valid approved-plan candidates and exposes copy handoff, JSON, and one primary approved-package download action.

## Known Issues / Risks

- Repo worktree is untracked on this machine, so `git diff` is not useful. Use file reads and `rg` for inspection.
- Existing saved packs in local storage can still show old 48-variant runs. Generate fresh or reset local project for demo.
- No `format` script exists in `package.json`.
- Vite still emits a large chunk warning for the main JS bundle over 500 kB.
- Stage 3 and the new Stage 4 approval view still benefit from a live browser sanity check at normal zoom after future layout changes.
- Stage 1 and Stage 2 are demo-ready, but visual testing on a live browser remains useful before recording.
- Mira chat is intentionally compact; a future milestone can add richer structured tool-result messages without restoring the old dashboard noise.
- LM Studio may return malformed JSON; the UI now hides raw errors, but model prompting/extraction can still be improved.
- Layout settings are still React-local. Persist per-candidate layout handoffs before claiming every approved creative has a reload-safe final PNG.

## Validation Already Run

Latest validation commands:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd audit
```

Latest results:

- Typecheck passed.
- Lint passed.
- Vitest passed: 18 files, 66 tests.
- Build passed.
- Audit passed: 0 vulnerabilities.
- Build warning remains: Vite reports main JS chunk over 500 kB.
- No separate format command was run because `package.json` has no `format` script.

## Recommended Next Step

Do a short live-browser demo pass before adding another feature:

1. Open the VNG demo, generate a fresh 12-variant pack, and add 3 candidates to the Review Shortlist.
2. Run Mira review and confirm the compact compare page is readable at 100% browser zoom.
3. Expand/collapse both evidence sections and confirm the center pane scrolls to the bottom.
4. Carry one candidate into Stage 4 and export a PNG plus test pack.

Do not reintroduce fixed-height clipping in Compare mode. The center pane must remain the scroll owner.

## Next Feature Slice

Implement the vision composition assistant in Stage 4.

Goal:

```text
The judge should see that GameFlow can preserve the hero, logo, and typography while adapting one approved creative to different placements.
```

Recommended implementation:

1. Add a typed composition proposal contract: subject focal box, crop recommendation, headline-safe box, logo-safe box, CTA-safe box, explanation, and confidence.
2. Keep model output as a proposal only. Validate normalized coordinates and show them as editable overlays.
3. Use the existing deterministic preview renderer to apply the approved crop/boxes; do not let the model directly modify source art.
4. Provide a clear fallback when the local vision model is unavailable: retain the existing deterministic layout controls and show a concise status.
5. Test the full demo path in a live browser at desktop and mobile sizes before recording.

## Secondary Next Steps

After Stage 1:

1. Polish `2 Generated Variants` Variant Cards.
   - Make cards show hook, CTA, target ratio, concept brief, shot list, render direction, ComfyUI prompt direction, A/B hypothesis, readiness status.
   - Consider making Variant Cards the default generated view after a successful generation, while keeping Coverage Matrix available.

2. Strengthen Review.
   - Add baseline comparison.
   - Add A/B hypothesis panel.
   - Add pre-launch creative-readiness score.
   - Add `Approve for A/B Test` action.

3. Improve Export as a judge-facing A/B Test Package.
   - approved variant count
   - channel/market coverage
   - PNG previews
   - localized copy table/CSV
   - JSON metadata
   - concept brief
   - validation results
   - production handoff notes

4. Improve LM Studio JSON robustness.
   - stricter prompting
   - safer JSON extraction
   - more deterministic fallback metadata

## Scope Guardrails

Do not implement:

- Universal ComfyUI import.
- Arbitrary graph execution.
- Full node editor.
- Full Photoshop/layer editor.
- Full 3D modeling suite.
- Cloud collaboration/auth/marketplace.
- Real performance prediction claims.

Keep changes focused on the hackathon demo path:

```text
VNG demo campaign
-> generate target-matrix variants
-> review/select winners
-> layout preview
-> export A/B test package
```
