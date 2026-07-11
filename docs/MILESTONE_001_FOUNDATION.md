# Milestone 001: Foundation Loop

Status: implemented as an initial browser-local foundation.

## Purpose

Prove the smallest useful local workflow before adding real AI models or ComfyUI.

This milestone should answer one question:

Can the app create a project, import an asset, run an approved module, save a versioned result, and reload everything correctly?

## User Story

As an artist, I can create a local project, import an image, run a simple approved operation, and see both the original and generated result after reopening the project.

## Scope

Build only:

1. Create or open a local project.
2. Import one image file.
3. Store it as a generic `image` asset.
4. Display the asset in the workspace.
5. Register one mock workflow module.
6. Run the mock workflow module.
7. Save the output as a new versioned asset.
8. Reload the project and recover both assets.

## Out of Scope

- Real AI generation.
- ComfyUI integration.
- 3D viewport.
- Desktop packaging.
- Authentication.
- Cloud sync.
- Arbitrary workflow import.
- Full AI Director chat behavior.

## Suggested Dependencies

Production:

- `react`
- `react-dom`
- `zod`

Development:

- `typescript`
- `vite`
- `@vitejs/plugin-react`
- `vitest`
- `@testing-library/react`
- `jsdom`
- `playwright`

## Acceptance Tests

- A project can be created.
- An image can be imported.
- Imported asset metadata is saved.
- A mock workflow module is registered.
- The mock module validates required inputs.
- Running the mock module creates a new asset version.
- The generated asset records parent asset ID, module ID, module version, parameters, timestamp, and status.
- Reloading the project restores the original and generated assets.
- The workspace displays both assets.
- The workspace stores persistent flow nodes and edges.
- Dragged node positions are saved.
- Running the mock module records output asset IDs on the module node.

## Implementation Notes

- Use a real module contract even for the mock workflow.
- Store provenance from the beginning.
- Do not overwrite source assets.
- Keep UI terminology artist-friendly.
- Keep runtime details out of UI components.

## Current Limitation

Project data is currently stored in browser IndexedDB for the first milestone. This is enough to prove reload behavior, asset metadata, module execution, and provenance with more room than local storage.

A later milestone should move project persistence to a real local project folder before integrating large assets, ComfyUI outputs, or desktop packaging.

Flow data is now stored in the project record, but large binary assets are still not stored as real project files yet.
