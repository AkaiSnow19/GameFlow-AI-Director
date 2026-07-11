# GameFlow AI Director — Project Kickoff

## Product

GameFlow AI Director is a local-first creative workspace for game growth teams and game artists.

The immediate competition focus is Creative Variant Generator:

```text
Winning game marketing theme
-> on-brand channel and market variants
-> copy + concept briefs + production notes
-> A/B-ready creative pack
```

The product should help teams turn winning UA themes into localized, channel-specific creative variants faster than a manual creative pipeline.

It helps artists create, edit, decompose, preview, and organize:

* UA creative variants
* Channel-specific copy
* Localized concept briefs
* A/B test packs
* Characters
* Skins and cosmetics
* Props and weapons
* Environments
* Image-editing outputs
* Masks and layers
* Materials
* 3D previews and blockouts

The product must not be designed only for characters.

For the hackathon, the product must not present itself as only a game asset generator. The primary demo must show creative variant generation for growth, UA, and marketing.

## Core experience

The artist talks to an AI Director.

The AI Director:

1. Understands the request.
2. Selects from approved creative modules.
3. Proposes a plan.
4. Shows editable parameters.
5. Waits for confirmation.
6. Runs the selected workflows locally.
7. Saves outputs as reusable project assets.

The AI Director must not generate arbitrary ComfyUI graphs or execute unknown tools.

For the Creative Variant Generator workflow, the AI Director should:

1. Read the winning theme.
2. Apply brand and creative guidelines.
3. Apply channel constraints.
4. Apply market and localization constraints.
5. Generate structured variants.
6. Include production notes for image generation, 3D render direction, and ComfyUI prompts.
7. Save each variant pack with provenance.

## Experience direction

The product should feel like a modern creative workspace, not a technical AI dashboard.

The desired workflow is:

```text
Artist intent
-> AI Director plan
-> editable parameters
-> user confirmation
-> local workflow execution
-> reusable project asset
```

The UI should make approved workflows feel simple and direct while keeping local runtime details, model loading, and technical errors behind clear application-level messages.

Local execution must remain efficient. The application should assume that large AI models, segmentation workflows, diffusion workflows, and 3D workflows may compete for the same machine resources.

The main workspace should eventually combine project assets, visual workflow progress, and the AI Director's proposed plan in one coherent production view. See `docs/UI_DIRECTION.md` for the working UI direction.

## ComfyUI strategy

ComfyUI is only an internal workflow runtime.

Do not rebuild the full ComfyUI backend or frontend.

We will:

1. Build and test a workflow in ComfyUI.
2. Export that tested workflow.
3. Wrap it as one clean application module.
4. Expose only useful artist-facing inputs and outputs.
5. Hide internal nodes, loaders, samplers, and model complexity.

Examples:

```text
Complex ComfyUI workflow
→ Generate Concept module
```

```text
SAM workflow
→ Select Part module
```

```text
Pixal3D workflow
→ Create 3D Preview module
```

Only integrate workflows that are actually needed.

## Generic asset system

Use generic asset types such as:

* image
* mask
* depth
* material
* mesh
* splat
* scene
* metadata

Use tags for meaning, such as:

* character
* armor
* cosmetic
* prop
* environment
* vegetation

Do not hard-code the shared architecture around armor, hair, characters, or environments.

## Initial modules

Hackathon-focused modules:

1. Generate Creative Variants
2. Localize Variant Pack
3. Generate Concept Frame
4. Export A/B Test Pack

Broader game-asset modules may include:

1. Generate Concept
2. Select Part
3. Image Edit
4. Create 3D Preview

The first real 3D module may wrap the existing working Pixal3D GGUF ComfyUI workflow.

Do not rewrite Pixal3D, GGUF loading, FlashAttention, CUDA kernels, or ComfyUI memory handling.

## Technology direction

Frontend:

* React
* TypeScript

3D preview:

* Three.js or React Three Fiber

Local runtime:

* Python
* Only the required ComfyUI workflows and dependencies

Desktop packaging can be considered later.

## 3D scope

The 3D viewport only needs to:

* Load GLB or GLTF
* Orbit, pan, and zoom
* Move, rotate, and scale assets
* Place several assets
* Display 2D image planes when useful
* Save transforms
* Export later

Do not build modeling, sculpting, rigging, UV editing, physics, or a Blender replacement.

## Engineering principles

Prioritize:

* Clean architecture
* Small focused modules
* Typed inputs and outputs
* Replaceable backends
* Clear error handling
* Minimal dependencies
* Testable code
* No duplicated execution paths
* No unnecessary abstraction

The manual UI and AI Director must call the same workflow execution service.

## First milestone

Do not build the full application yet.

First implement only:

1. Create or open a project.
2. Import an image.
3. Store it as a project asset.
4. Display it in the workspace.
5. Register one mock workflow module.
6. Run the mock workflow.
7. Save the output as a new versioned asset.
8. Reload the project and recover both assets.

After this works, we will integrate one real ComfyUI workflow.

## First task

Before writing major code:

1. Inspect the repository.
2. Identify the current stack and package manager.
3. Propose a minimal architecture.
4. Show the proposed folder structure.
5. List assumptions and open questions.
6. Wait for approval before implementing.
