# AGENTS.md — GameFlow AI Director

## Purpose

This file contains permanent engineering instructions for AI coding agents working on **GameFlow AI Director**.

Before planning or modifying code:

1. Read this file completely.
2. Read `docs/PRODUCT_VISION.md`.
3. Inspect the existing repository structure and conventions.
4. Understand the current milestone.
5. Implement only the requested milestone.

`docs/PRODUCT_VISION.md` describes the long-term product direction. It does not mean every feature should be implemented immediately.

---

## Product summary

GameFlow AI Director is a local-first creative production workspace for game artists.

It may support:

* Characters
* Skins and cosmetics
* Props and weapons
* Environments
* Image editing
* Masks and transparent layers
* Materials and textures
* Multiview references
* 3D previews and blockouts
* Scene assembly
* LiveOps content

The application must not be architected around only one category such as characters or armor.

Characters, environments, props, materials, cosmetics, and image-editing workflows must use the same generic asset and workflow systems.

---

## Core product behavior

The artist communicates with an AI Director using natural language.

The AI Director may:

1. Understand the artist's request.
2. Inspect the selected project assets and metadata.
3. Select registered creative modules.
4. Propose a clear plan.
5. Fill suggested parameters.
6. Ask for confirmation.
7. Execute approved modules.
8. Store results as reusable project assets.
9. Report progress and actionable errors.
10. Suggest the next step.

The AI Director must not:

* Build arbitrary ComfyUI graphs.
* Execute unregistered workflows.
* Run unknown code.
* Silently download models.
* Overwrite source assets.
* Hide workflow failures.
* Start expensive operations without confirmation.
* Make irreversible creative decisions without user approval.

---

## ComfyUI integration rules

ComfyUI is an internal workflow prototyping and execution dependency.

It is not:

* The application architecture.
* The application data model.
* The user interface.
* The project-file format.
* The workflow-module contract.

Do not rebuild or copy the complete ComfyUI backend or frontend.

Only integrate specific workflows required by the product.

The expected process is:

1. A workflow is built and tested in ComfyUI.
2. The tested workflow is exported.
3. It is wrapped as one application module.
4. Only meaningful artist-facing inputs are exposed.
5. Outputs are explicitly defined and typed.
6. Internal nodes and technical settings remain hidden by default.
7. The module is registered as an approved AI Director tool.

Examples:

```text
Complex ComfyUI graph
→ Generate Concept
```

```text
SAM workflow
→ Select Part
```

```text
Pixal3D workflow
→ Create 3D Preview
```

Do not attempt universal support for arbitrary ComfyUI workflows during the MVP.

Do not expose ComfyUI node IDs outside a workflow adapter or binding file.

UI components, project files, assets, and AI Director prompts must never depend directly on ComfyUI node IDs.

---

## Workflow modules

Every creative operation must use a stable application-level module contract.

Conceptually:

```ts
interface WorkflowModule {
  id: string;
  version: string;
  name: string;
  description: string;

  categories: string[];
  capabilities: string[];

  inputs: ModulePort[];
  outputs: ModulePort[];

  ui: ModuleUISchema;
  runtime: RuntimeBinding;
  aiTool: AIToolDefinition;

  execution: {
    confirmation: "never" | "expensive" | "always";
    supportsProgress: boolean;
    supportsCancel: boolean;
    cacheable: boolean;
  };
}
```

Adapt the exact syntax to the repository conventions, but preserve these boundaries.

A module must provide:

* Stable ID
* Semantic version
* Artist-facing name
* Clear description
* Typed inputs
* Typed outputs
* Validation
* Default values
* UI metadata
* Runtime adapter
* AI Director tool schema
* Progress reporting
* Cancellation behavior when supported
* Human-readable errors
* Output provenance

The internal implementation may later change without breaking saved projects or the visible artist tool.

---

## Generic asset system

Use generic asset kinds.

Suggested asset kinds:

```ts
type AssetKind =
  | "image"
  | "mask"
  | "depth"
  | "normal"
  | "material"
  | "video"
  | "mesh"
  | "splat"
  | "scene"
  | "text"
  | "metadata";
```

Use tags and metadata to describe meaning.

Examples:

```text
kind: image
tags: character, armor, rgba
```

```text
kind: image
tags: environment, building, concept
```

```text
kind: mesh
tags: cosmetic, helmet, preview
```

Do not create shared foundational types such as:

* CharacterArmorAsset
* CharacterHairAsset
* EnvironmentTreeAsset
* WeaponImageAsset

Domain meaning belongs in tags and metadata unless a strong technical reason requires a specialised type.

---

## Asset immutability and provenance

Generated operations must create new assets or versions.

Do not silently overwrite source assets.

Each generated asset should record:

* Asset ID
* Asset kind
* File location
* Parent asset IDs
* Module ID
* Module version
* Workflow version or hash
* Input parameters
* Prompt
* Seed when available
* Model identifiers
* Timestamp
* Execution status
* Tags
* Thumbnail or preview location

Generated results must remain traceable and reproducible where possible.

---

## Architecture boundaries

Maintain clear separation between:

```text
UI
→ Application services
→ Workflow module service
→ Runtime adapters
→ External workflow runtime
```

Rules:

* UI components must not call ComfyUI directly.
* The AI Director must not call ComfyUI directly.
* Manual execution and AI Director execution must use the same module service.
* Runtime-specific logic belongs in adapters.
* Shared models must not depend on UI frameworks.
* Project persistence must not depend on ComfyUI graph structure.
* Backend implementations must be replaceable.
* Model names and file paths must not be scattered through the codebase.

Avoid global mutable state.

Avoid giant manager or service classes.

Prefer small focused modules with explicit interfaces.

---

## AI Director architecture

Keep the Director behind a model-independent interface.

Conceptually:

```ts
interface DirectorModel {
  proposePlan(
    request: DirectorRequest
  ): Promise<DirectorPlan>;

  revisePlan(
    plan: DirectorPlan,
    feedback: string
  ): Promise<DirectorPlan>;

  interpretResult(
    context: DirectorContext,
    result: WorkflowResult
  ): Promise<DirectorDecision>;
}
```

Do not couple the core application to:

* A specific Gemma version
* A specific quantization format
* A specific inference server
* A specific tool-calling syntax

The Director receives only the context needed for the task:

* User request
* Selected asset IDs
* Relevant project metadata
* Registered tools
* Compact previews when visual inspection is necessary

All Director tool calls must be validated by application code before execution.

---

## GPU and model lifecycle

Assume local AI models may share a single GPU.

Do not assume the Director, segmentation, diffusion, and 3D models can remain loaded simultaneously.

Use a controlled job system.

Only one heavy GPU job should own the GPU at a time unless tested otherwise.

Expected lifecycle:

```text
Director proposes plan
→ application stores conversation and plan
→ Director may offload from GPU
→ selected workflow runs
→ workflow releases resources
→ Director resumes
→ result metadata is returned
```

Conversation state belongs to the application, not model memory.

Always release resources and temporary files safely after completion, cancellation, or failure.

---

## 2D and 3D scope

The product may use Three.js or React Three Fiber for a lightweight contextual 3D viewport.

Required 3D capabilities may include:

* Load GLB or GLTF
* Orbit
* Pan
* Zoom
* Select objects
* Move, rotate, and scale
* Place several assets
* Display images as planes
* Save transforms
* Export composed assets later

Do not build:

* Full modeling tools
* Sculpting
* Rigging
* UV editing
* Animation editing
* Physics
* Geometry modifiers
* A Blender replacement

The 3D viewport should load only when relevant.

Image workflows should not require the 3D viewport to remain active.

---

## UI and UX principles

The application should feel like a modern artist workspace, not a technical AI dashboard.

Use:

* Clean modern dark theme
* Clear visual hierarchy
* Contextual panels
* Progressive disclosure
* Collapsible advanced settings
* Large readable asset previews
* Human-readable workflow names
* Visible progress and cancellation
* Clear plan confirmation
* Reusable output history

Do not show every feature or panel simultaneously.

Avoid exposing terminology such as:

* Node IDs
* CLIP
* VAE
* Latents
* CUDA package names
* Sampler wiring

These may be available only in technical diagnostics or advanced developer tools when necessary.

---

## Error handling

Errors must be actionable for artists.

Do not show only raw exceptions such as:

```text
CUDA error
KeyError
Node 42 failed
```

Instead show messages such as:

```text
The 3D Preview workflow could not start because the required
Pixal3D model was not found.

Open Runtime Settings to configure the model location.
```

Technical stack traces should be recorded in logs, not used as the primary user message.

Never silently swallow errors.

Never claim success if an operation, validation, or test failed.

---

## Dependency policy

Before adding a production dependency:

1. Explain why it is necessary.
2. Check whether the repository already contains an equivalent solution.
3. Consider bundle size and runtime cost.
4. Consider maintenance and licence implications.
5. Use the smallest suitable dependency.
6. Document the decision when it affects architecture.

Do not add a framework only because it is popular.

Do not add multiple libraries that solve the same problem.

---

## Coding standards

Prioritize:

* Readability
* Typed contracts
* Explicit behavior
* Small focused files
* Clear names
* Testability
* Resource cleanup
* Replaceable implementations
* Minimal coupling
* Minimal dependencies

Avoid:

* Premature microservices
* Premature plugin systems
* Premature generic abstraction
* Copy-pasted workflow adapters
* Hard-coded absolute paths
* Deep inheritance
* Large untyped objects
* Catch-all exception handling
* Hidden side effects
* Unrelated refactoring during focused tasks

Follow existing repository conventions unless there is a clear reason to improve them.

When changing an existing public schema, provide a migration rather than silently breaking saved projects.

---

## Testing and validation

Before claiming a task is complete:

1. Run formatting.
2. Run linting.
3. Run type checks.
4. Run relevant unit tests.
5. Run relevant integration tests.
6. Review the final diff.
7. Report any tests that could not be run.
8. Report remaining assumptions or limitations.

For workflow modules, test where applicable:

* Manifest validation
* Input validation
* Binding validation
* Parameter injection
* Missing-model reporting
* Missing-node reporting
* Progress reporting
* Cancellation
* Output collection
* Asset provenance
* Module registration
* AI Director tool-schema generation

Do not claim a real workflow works unless an actual execution path or suitable fixture has been validated.

---

## Scope control

Always implement the smallest approved milestone.

Do not automatically implement future ideas mentioned in `PRODUCT_VISION.md`.

Before starting major work:

1. Restate the requested task.
2. Inspect relevant code.
3. Identify assumptions.
4. Propose a concise implementation plan.
5. List dependencies to add.
6. List tests to create.
7. Wait for approval when requested.

When a task is ambiguous, ask before making a large architectural decision.

---

## Current MVP boundaries

Initial modules may include:

* Generate Concept
* Select Part
* Image Edit
* Create 3D Preview

Do not initially implement:

* Universal ComfyUI import
* Arbitrary node graph generation
* Full node editor
* Full Photoshop layer editor
* Full 3D modeling suite
* Cloud collaboration
* Marketplace
* Authentication
* Team permissions
* Video pipeline
* Final AAA-ready automatic assets
* Multiple simultaneous heavy GPU models

Additional features must be added only after the foundation is stable.

---

## Repository documentation

Maintain these files when relevant:

```text
AGENTS.md
docs/PRODUCT_VISION.md
docs/ARCHITECTURE.md
docs/DECISIONS.md
```

Use:

* `PRODUCT_VISION.md` for long-term product direction.
* `ARCHITECTURE.md` for the current implemented architecture.
* `DECISIONS.md` for important architectural decisions and trade-offs.
* Current user prompts or task files for the active milestone.

Do not turn `PRODUCT_VISION.md` into a sprint backlog.

---

## First-development principle

Before integrating real AI workflows, prove the application foundation:

```text
Create project
→ import asset
→ store asset
→ display asset
→ run mock module
→ create versioned output
→ reload project
```

Only then integrate one tested real workflow at a time.

The goal is not to rebuild ComfyUI.

The goal is to let technical artists validate useful workflows once and make those workflows safely accessible to artists and the AI Director through clean, stable application modules.
