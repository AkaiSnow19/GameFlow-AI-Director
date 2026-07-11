# Local Model Setup

## Goal

Run the AI Director locally without paid cloud API usage.

The app now has a model-independent Director interface:

```text
DirectorModel
-> mock Director
-> local OpenAI-compatible Director
-> future cloud/API Director if explicitly chosen later
```

The current safe default is the mock Director. It costs nothing and makes no network calls.

## Recommended Path

Use this order:

1. Keep building and testing the product with the mock Director.
2. Install one local model runner.
3. Download a small or medium model.
4. Expose it through a local OpenAI-compatible server.
5. Connect the browser app through its local proxy: `http://127.0.0.1:5173/lmstudio/v1`.
6. Only consider paid APIs later if there is a clear reason and spending controls are configured.

## Good Local Runners

Choose one first:

- LM Studio: easiest UI for beginners, supports a local OpenAI-compatible server.
- Ollama: simple command-line model runner, also has OpenAI-compatible options depending on version/setup.
- llama.cpp server: powerful but more technical.

For now, LM Studio is probably the easiest.

## RTX 4080 16GB Guidance

Your RTX 4080 16GB is enough to test useful local models, but avoid starting too large.

Recommended first tests:

- 4B to 8B instruction models.
- 12B quantized models if smaller ones are working.

Avoid at first:

- 30B+ models.
- Running a large local LLM and heavy ComfyUI workflow at the same time.
- Assuming everything can stay loaded in VRAM.

## Safe Local Endpoint Shape

The app expects a local OpenAI-compatible chat endpoint:

```text
POST http://127.0.0.1:1234/v1/chat/completions
```

LM Studio still runs on port `1234`, but the browser UI should use the app proxy:

```text
http://127.0.0.1:5173/lmstudio/v1
```

The proxy avoids browser cross-origin fetch failures while keeping every request local.

Example configuration:

```json
{
  "provider": "local-openai-compatible",
  "baseUrl": "http://127.0.0.1:5173/lmstudio/v1",
  "model": "your-local-model-name",
  "temperature": 0.3
}
```

No API key is required for this local setup.

## What The Local Director Must Return

The local model is asked to return JSON only:

```json
{
  "summary": "short summary",
  "steps": [
    {
      "id": "generate-variants",
      "title": "Generate variants",
      "rationale": "why this matters",
      "toolId": "growth.creative-variant-generator",
      "parameters": {},
      "requiresConfirmation": true
    }
  ],
  "assumptions": [],
  "questions": [],
  "safetyNotes": []
}
```

Application code validates this before using it.

## What Not To Do Yet

- Do not use a paid API key until you understand billing and limits.
- Do not paste API keys into code or documentation.
- Do not connect arbitrary tools to the model.
- Do not let the model execute ComfyUI workflows directly.
- Do not claim a model works until it has been tested locally.

## What You Should Do Next

1. Install LM Studio.
2. Download one small/medium instruction model.
3. Start LM Studio's local server.
4. Tell me:
   - the local server URL
   - the model name shown by LM Studio
   - whether a simple chat works inside LM Studio
   - your VRAM usage while it runs

Then I can wire the UI settings and test the local Director connection inside the app.
