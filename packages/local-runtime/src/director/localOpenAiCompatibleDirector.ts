import {
  creativeVariantSchema,
  directorModelConfigSchema,
  createDirectorProfilePrompt,
  gameflowDirectorProfile,
  directorCampaignReviewRequestSchema,
  directorCampaignReviewSchema,
  directorCompositionAnalysisRequestSchema,
  directorCompositionAnalysisSchema,
  directorPlanSchema,
  directorVariantRevisionRequestSchema,
  directorVariantRevisionSchema,
  directorRevisionRequestSchema,
  directorRequestSchema,
  type CreativeVariant,
  type DirectorCampaignReview,
  type DirectorCampaignReviewRequest,
  type DirectorCompositionAnalysis,
  type DirectorCompositionAnalysisRequest,
  type DirectorModel,
  type DirectorModelConfig,
  type DirectorPlan,
  type DirectorRequest,
  type DirectorRevisionRequest,
  type DirectorVariantRevision,
  type DirectorVariantRevisionRequest,
} from "@gameflow/core";

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

export type LocalModelInfo = {
  id: string;
};

type ModelsResponse = {
  data?: LocalModelInfo[];
};

type CompactCampaignReviewCandidate = {
  id: number;
  key: string;
  name: string;
  channel: string;
  market: string;
  angle: string;
  hook: string;
  cta: string;
  score: string;
  compliance: string;
  ruleReason: string;
};

type CompactCampaignReviewRequest = {
  task: "select_final_ab_test_pack";
  maxSelected: number;
  campaign: {
    winningTheme?: string;
    gameGenre?: string;
    brandGuidelines?: string;
    baselineCreativeNotes?: string;
    channels: string[];
    markets: string[];
    locale?: string;
    playerMotivation?: string;
    tone?: string;
  };
  candidates: CompactCampaignReviewCandidate[];
  outputContract: {
    selectedVariantKeys: string;
    decisions: string;
  };
};

export async function listLocalOpenAiCompatibleModels(
  baseUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<LocalModelInfo[]> {
  const response = await fetchLocal(fetcher, `${trimSlash(baseUrl)}/models`);

  if (!response.ok) {
    throw new Error(
      `Local model list failed with HTTP ${response.status}. Is your local model server running?`,
    );
  }

  const payload = (await response.json()) as ModelsResponse;

  return payload.data ?? [];
}

export function createLocalOpenAiCompatibleDirector(
  config: DirectorModelConfig,
  fetcher: typeof fetch = fetch,
): DirectorModel {
  const parsedConfig = directorModelConfigSchema.parse(config);

  if (parsedConfig.provider !== "local-openai-compatible") {
    throw new Error("Local Director requires a local OpenAI-compatible provider.");
  }

  if (!parsedConfig.baseUrl) {
    throw new Error("Local Director requires a base URL.");
  }

  if (!parsedConfig.model) {
    throw new Error("Local Director requires a model name.");
  }
  const baseUrl = parsedConfig.baseUrl;
  const model = parsedConfig.model;

  return {
    async proposePlan(request: DirectorRequest): Promise<DirectorPlan> {
      const parsedRequest = directorRequestSchema.parse(request);
      return requestPlan(
        fetcher,
        baseUrl,
        model,
        parsedConfig.temperature,
        JSON.stringify(parsedRequest, null, 2),
      );
    },
    async revisePlan(request: DirectorRevisionRequest): Promise<DirectorPlan> {
      const parsedRequest = directorRevisionRequestSchema.parse(request);
      return requestPlan(
        fetcher,
        baseUrl,
        model,
        parsedConfig.temperature,
        JSON.stringify(
          {
            instruction:
              "Revise the current Director plan using the user feedback. Keep only safe approved-tool steps and return the full revised plan JSON.",
            currentPlan: parsedRequest.currentPlan,
            feedback: parsedRequest.feedback,
            context: parsedRequest.context,
          },
          null,
          2,
        ),
      );
    },
    async reviseVariant(
      request: DirectorVariantRevisionRequest,
    ): Promise<DirectorVariantRevision> {
      const parsedRequest = directorVariantRevisionRequestSchema.parse(request);

      return requestVariantRevision(
        fetcher,
        baseUrl,
        model,
        parsedConfig.temperature,
        parsedRequest,
      );
    },
    async reviewCampaign(
      request: DirectorCampaignReviewRequest,
    ): Promise<DirectorCampaignReview> {
      const parsedRequest = directorCampaignReviewRequestSchema.parse(request);

      return requestCampaignReview(
        fetcher,
        baseUrl,
        model,
        parsedConfig.temperature,
        parsedRequest,
      );
    },
    async analyzeComposition(
      request: DirectorCompositionAnalysisRequest,
    ): Promise<DirectorCompositionAnalysis> {
      const parsedRequest = directorCompositionAnalysisRequestSchema.parse(request);

      return requestCompositionAnalysis(
        fetcher,
        baseUrl,
        model,
        parsedConfig.temperature,
        parsedRequest,
      );
    },
  };
}

async function requestPlan(
  fetcher: typeof fetch,
  baseUrl: string,
  model: string,
  temperature: number,
  userContent: string,
): Promise<DirectorPlan> {
  const response = await fetchLocal(
    fetcher,
    `${trimSlash(baseUrl)}/chat/completions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature,
        messages: [
          {
            role: "system",
            content: createSystemPrompt(),
          },
          {
            role: "user",
            content: userContent,
          },
        ],
      }),
    },
  );

  if (!response.ok) {
    throw new Error(
      `Local Director request failed with HTTP ${response.status}. Is your local model server running?`,
    );
  }

  const payload = (await response.json()) as ChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Local Director returned an empty response.");
  }

  return parseDirectorPlan(content);
}

async function requestVariantRevision(
  fetcher: typeof fetch,
  baseUrl: string,
  model: string,
  temperature: number,
  request: DirectorVariantRevisionRequest,
): Promise<DirectorVariantRevision> {
  const response = await fetchLocal(
    fetcher,
    `${trimSlash(baseUrl)}/chat/completions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature,
        messages: [
          {
            role: "system",
            content: createVariantRevisionSystemPrompt(),
          },
          {
            role: "user",
            content: JSON.stringify(
              {
                instruction: request.instruction,
                selectedVariant: request.variant,
                context: request.context,
              },
              null,
              2,
            ),
          },
        ],
      }),
    },
  );

  if (!response.ok) {
    throw new Error(
      `Local variant refinement failed with HTTP ${response.status}. Is your local model server running?`,
    );
  }

  const payload = (await response.json()) as ChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Local Director returned an empty variant refinement response.");
  }

  return parseVariantRevision(content, request.variant);
}

async function requestCampaignReview(
  fetcher: typeof fetch,
  baseUrl: string,
  model: string,
  temperature: number,
  request: DirectorCampaignReviewRequest,
): Promise<DirectorCampaignReview> {
  const compactRequest = createCompactCampaignReviewRequest(request);
  const response = await fetchLocal(
    fetcher,
    `${trimSlash(baseUrl)}/chat/completions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature,
        messages: [
          {
            role: "system",
            content: createCampaignReviewSystemPrompt(),
          },
          {
            role: "user",
            content: JSON.stringify(compactRequest, null, 2),
          },
        ],
      }),
    },
  );

  if (!response.ok) {
    throw new Error(
      response.status === 400
        ? "Local campaign review was rejected by the model server. Try reviewing fewer shortlisted variants, confirm the selected model name, or check LM Studio's server log."
        : `Local campaign review failed with HTTP ${response.status}. Confirm LM Studio is running and the selected model is loaded.`,
    );
  }

  const payload = (await response.json()) as ChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Local Director returned an empty campaign review response.");
  }

  return parseCampaignReview(content);
}

async function requestCompositionAnalysis(
  fetcher: typeof fetch,
  baseUrl: string,
  model: string,
  temperature: number,
  request: DirectorCompositionAnalysisRequest,
): Promise<DirectorCompositionAnalysis> {
  const response = await fetchLocal(
    fetcher,
    `${trimSlash(baseUrl)}/chat/completions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: 1200,
        messages: [
          {
            role: "system",
            content: createCompositionAnalysisSystemPrompt(),
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: JSON.stringify(createCompactCompositionRequest(request)),
              },
              {
                type: "image_url",
                image_url: {
                  url: request.imageDataUrl,
                },
              },
            ],
          },
        ],
      }),
    },
  );

  if (!response.ok) {
    throw new Error(
      response.status === 400
        ? "Mira's vision request was rejected. Confirm that the selected local model supports image input."
        : `Mira could not analyze the source image (HTTP ${response.status}). Confirm LM Studio is running and the selected vision model is loaded.`,
    );
  }

  const payload = (await response.json()) as ChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error(
      "Mira's vision model returned no composition proposal. Try again or use the local layout suggestion.",
    );
  }

  return parseCompositionAnalysis(content);
}

function createSystemPrompt(): string {
  return `${createDirectorProfilePrompt(gameflowDirectorProfile)}

Return only valid JSON. Do not wrap it in markdown.

The JSON must match this shape:
{
  "summary": "short summary",
  "campaignUpdates": {
    "winningTheme": "optional updated winning theme",
    "gameGenre": "optional updated game genre",
    "brandGuidelines": "optional updated brand rules",
    "baselineCreativeNotes": "optional updated baseline notes",
    "channel": "optional updated channel",
    "market": "optional updated market",
    "locale": "optional updated locale",
    "seasonalMoment": "optional updated seasonal moment, or empty string to remove it",
    "playerMotivation": "optional updated player motivation",
    "tone": "optional updated tone",
    "variantCount": 3
  },
  "steps": [
    {
      "id": "kebab-case-id",
      "title": "artist-facing step title",
      "rationale": "why this step matters",
      "toolId": "optional registered tool id",
      "parameters": {},
      "requiresConfirmation": true
    }
  ],
  "assumptions": [],
  "questions": [],
  "safetyNotes": []
}

Use campaignUpdates when the user asks to change campaign brief fields such as market,
locale, channel, tone, player motivation, variant count, or seasonal moment.
For example, if the user asks for Vietnam market, set "market": "Vietnam" and an appropriate locale.
If the user asks for less Halloween or non-seasonal output, set "seasonalMoment": "".
If the user asks for multiple channels, set "channel" to a comma-separated list such as
"TikTok, Facebook, Instagram".
Only include fields that should change.

Prioritize the Creative Variant Generator track:
winning theme -> brand/channel/market constraints -> A/B-ready variant pack -> visual production brief.

Never propose arbitrary code execution, unknown tools, or raw ComfyUI graph generation.`;
}

function createVariantRevisionSystemPrompt(): string {
  return `${createDirectorProfilePrompt(gameflowDirectorProfile)}

You refine one selected game UA creative variant.

Return only valid JSON. Do not wrap it in markdown.

The JSON must match this shape:
{
  "summary": "short explanation of what changed",
  "revisedVariant": {
    "name": "same or lightly updated variant name",
    "channel": "same channel unless the user explicitly asks otherwise",
    "market": "same market unless the user explicitly asks otherwise",
    "angle": "same or revised angle",
    "hook": "revised hook",
    "primaryCopy": "revised primary copy",
    "cta": "same or revised CTA",
    "onScreenText": ["1-3 short overlay lines"],
    "overlayEyebrow": "1-4 word label for the image layout",
    "overlayHeadline": "3-7 word headline for the rendered ad image",
    "overlaySubline": "optional short supporting line for the rendered ad image",
    "layoutTemplate": "hero-bottom, copy-right, copy-left, or offer-bottom",
    "conceptBrief": "revised concept brief",
    "shotList": ["3 concise production beats"],
    "renderDirection": "revised render direction",
    "comfyPromptDirection": "revised image-generation direction",
    "formatNotes": "keep channel format constraints",
    "marketNotes": "keep market profile guidance",
    "localizationNotes": "market and locale notes",
    "abHypothesis": "test hypothesis",
    "constraintsChecklist": ["channel", "market", "locale", "tone/safety constraints"]
  },
  "safetyNotes": []
}

Keep the same structured fields. Preserve channel, market, format, and brand safety unless the user asks to change them.
Keep rendered image overlay copy much shorter than the strategic hook. Do not put full sentences into overlayHeadline.
Do not add unknown tools, code execution, or raw ComfyUI graph details.`;
}

function createCampaignReviewSystemPrompt(): string {
  return `${createDirectorProfilePrompt(gameflowDirectorProfile)}

You are judging a generated game UA creative variant pack for a final A/B test shortlist.

Choose the strongest final test candidates from the provided candidate table.
Prioritize channel fit, market fit, clear first-second hook, production readiness, and brand safety.
Do not invent variant keys. Select only keys that appear in the input.
Do not select more than maxSelected.
Prefer a diverse test pack across channels, markets, and creative angles when quality is close.

Return only valid JSON. Do not wrap it in markdown.

The JSON must match this shape:
{
  "summary": "short explanation of the campaign review strategy",
  "selectedVariantKeys": ["exact candidate variantKey"],
  "decisions": [
    {
      "variantKey": "exact candidate variantKey",
      "recommendation": "select, hold, or repair",
      "reason": "why this variant should be selected, held, or repaired",
      "risk": "main risk to watch, or low risk",
      "metric": "primary KPI this candidate should prove, such as CTR, IPM, CPI, ROAS, retention, or market fit",
      "nextAction": "what the artist should do next",
      "productionNote": "short note for layout, localization, or visual production"
    }
  ],
  "safetyNotes": []
}

If no candidate is perfect, still select the best available candidate and mark weaker candidates as repair.`;
}

function createCompositionAnalysisSystemPrompt(): string {
  return `${createDirectorProfilePrompt(gameflowDirectorProfile)}

You are inspecting one game UA source image to prepare one specific output format.
Use the supplied image, not general assumptions. First locate the main hero or focal visual. subjectBox must cover the visible hero and important action silhouette. focalBox must tightly cover the face, head, and upper-torso focal area that copy must never obscure. Then propose a crop window for the requested target ratio that preserves that focal area and the clearest useful part of the action. Reserve genuine negative space for responsive campaign copy.
subjectBox, focalBox, and cropBox coordinates are normalized to the full SOURCE image. logoSafeBox, metaSafeBox, headlineSafeBox, and ctaSafeBox coordinates are normalized to the final CROPPED OUTPUT canvas. x and y start at the top-left; width and height extend right/down. Every box must remain entirely within 0..1.
Do not alter the source image. Do not claim performance prediction. Return only valid JSON, no markdown and no reasoning.

The JSON must match this shape:
{
  "summary": "one concise visual rationale",
  "confidence": "low",
  "recommendedPlacement": "top",
  "textTone": "light",
  "subjectBox": { "x": 0.1, "y": 0.1, "width": 0.4, "height": 0.6 },
  "focalBox": { "x": 0.18, "y": 0.12, "width": 0.2, "height": 0.24 },
  "cropBox": { "x": 0.05, "y": 0.0, "width": 0.9, "height": 1.0 },
  "headlineSafeBox": { "x": 0.6, "y": 0.25, "width": 0.3, "height": 0.22 },
  "ctaSafeBox": { "x": 0.62, "y": 0.55, "width": 0.24, "height": 0.08 },
  "logoSafeBox": { "x": 0.05, "y": 0.05, "width": 0.2, "height": 0.08 },
  "metaSafeBox": { "x": 0.62, "y": 0.9, "width": 0.32, "height": 0.05 },
  "safetyNotes": []
}

The cropBox must preserve the focalBox and the character's key action read. For a wide 16:9 output, prefer a confident face-and-upper-body or weapon-focused crop when the full silhouette will not fit; do not force the full body or whole scene into the frame. Headline and CTA boxes must not intersect focalBox or cover the face after cropping. All suggested boxes must be separate and must not overlap one another. Make headlineSafeBox practical for 3-7 large words and ctaSafeBox practical for a short CTA. The application will validate crop aspect, collision safety, and typography itself.`;
}

function createCompactCampaignReviewRequest(
  request: DirectorCampaignReviewRequest,
): CompactCampaignReviewRequest {
  const candidateLimit = Math.min(
    request.candidates.length,
    Math.max(request.maxSelected * 3, 12),
  );
  const candidates = request.candidates.slice(0, candidateLimit).map(
    (candidate, index): CompactCampaignReviewCandidate => ({
      id: index + 1,
      key: candidate.variantKey,
      name: shortenRequiredForModel(candidate.variantName, 80),
      channel: candidate.channel,
      market: candidate.market,
      angle: candidate.angle,
      hook: shortenRequiredForModel(candidate.hook, 120),
      cta: shortenRequiredForModel(candidate.cta, 40),
      score: `${candidate.score.total}/${candidate.score.maxScore} ${candidate.score.label}`,
      compliance: `${candidate.compliance.passed}/${candidate.compliance.total} ${candidate.compliance.label}`,
      ruleReason: shortenRequiredForModel(candidate.ruleReason, 180),
    }),
  );

  return {
    task: "select_final_ab_test_pack",
    maxSelected: request.maxSelected,
    campaign: {
      winningTheme: shortenForModel(request.campaign.winningTheme, 140),
      gameGenre: shortenForModel(request.campaign.gameGenre, 80),
      brandGuidelines: shortenForModel(request.campaign.brandGuidelines, 220),
      baselineCreativeNotes: shortenForModel(
        request.campaign.baselineCreativeNotes,
        180,
      ),
      channels: request.campaign.channels.map((channel) =>
        shortenRequiredForModel(channel, 40),
      ),
      markets: request.campaign.markets.map((market) =>
        shortenRequiredForModel(market, 40),
      ),
      locale: shortenForModel(request.campaign.locale, 80),
      playerMotivation: shortenForModel(request.campaign.playerMotivation, 120),
      tone: shortenForModel(request.campaign.tone, 120),
    },
    candidates,
    outputContract: {
      selectedVariantKeys:
        "Return candidate key strings only. Select at least 1 and no more than maxSelected.",
      decisions:
        "Return one decision per candidate you selected or rejected strongly. Use recommendation select, hold, or repair.",
    },
  };
}

function createCompactCompositionRequest(
  request: DirectorCompositionAnalysisRequest,
): Record<string, unknown> {
  return {
    task: "propose_ua_creative_composition",
    target: request.target,
    creative: {
      channel: request.variant.channel,
      market: request.variant.market,
      angle: request.variant.angle,
      headline: shortenRequiredForModel(
        request.variant.overlayHeadline || request.variant.hook,
        100,
      ),
      cta: shortenRequiredForModel(request.variant.cta, 40),
      visualDirection: shortenRequiredForModel(request.variant.conceptBrief, 200),
    },
    outputContract:
      "Return the requested normalized boxes as JSON only. The source image itself is authoritative for subject placement.",
  };
}

function parseDirectorPlan(content: string): DirectorPlan {
  const cleanedContent = content
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  return directorPlanSchema.parse(JSON.parse(cleanedContent));
}

function parseVariantRevision(
  content: string,
  originalVariant: CreativeVariant,
): DirectorVariantRevision {
  const cleanedContent = stripJsonFence(content);
  const parsed = JSON.parse(cleanedContent) as {
    summary?: unknown;
    revisedVariant?: unknown;
    safetyNotes?: unknown;
  };
  const partialVariant =
    parsed.revisedVariant && typeof parsed.revisedVariant === "object"
      ? parsed.revisedVariant
      : parsed;
  const revisedVariant = creativeVariantSchema.parse({
    ...originalVariant,
    ...(partialVariant as Record<string, unknown>),
  });

  return directorVariantRevisionSchema.parse({
    summary:
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary
        : "Mira refined the selected variant.",
    revisedVariant,
    safetyNotes: Array.isArray(parsed.safetyNotes)
      ? parsed.safetyNotes.filter((note): note is string => typeof note === "string")
      : [],
  });
}

function parseCampaignReview(content: string): DirectorCampaignReview {
  const cleanedContent = stripJsonFence(content);
  const parsed = JSON.parse(extractJsonObject(cleanedContent)) as {
    summary?: unknown;
    selectedVariantKeys?: unknown;
    decisions?: unknown;
    safetyNotes?: unknown;
  };
  const decisions = Array.isArray(parsed.decisions)
    ? parsed.decisions.map(normalizeCampaignReviewDecision)
    : [];
  const selectedVariantKeys = getCampaignReviewSelectedKeys(
    parsed.selectedVariantKeys,
    decisions,
  );

  return directorCampaignReviewSchema.parse({
    ...parsed,
    selectedVariantKeys,
    decisions,
  });
}

function parseCompositionAnalysis(content: string): DirectorCompositionAnalysis {
  const parsed = JSON.parse(
    extractJsonObject(stripJsonFence(content)),
  ) as Record<string, unknown>;
  const subjectBox = normalizeCompositionBox(parsed.subjectBox, {
    x: 0.2,
    y: 0.18,
    width: 0.48,
    height: 0.66,
  });
  const focalBox = normalizeCompositionBox(
    parsed.focalBox,
    deriveCompositionFocalBox(subjectBox),
  );

  return directorCompositionAnalysisSchema.parse({
    summary:
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim()
        : "Mira prepared a composition proposal from the source image.",
    confidence: normalizeCompositionConfidence(parsed.confidence),
    recommendedPlacement: normalizeCompositionPlacement(
      parsed.recommendedPlacement,
    ),
    textTone: normalizeCompositionTextTone(parsed.textTone),
    subjectBox,
    focalBox,
    cropBox: normalizeCompositionBox(parsed.cropBox, {
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    }),
    headlineSafeBox: normalizeCompositionBox(parsed.headlineSafeBox, {
      x: 0.63,
      y: 0.28,
      width: 0.28,
      height: 0.22,
    }),
    ctaSafeBox: normalizeCompositionBox(parsed.ctaSafeBox, {
      x: 0.65,
      y: 0.58,
      width: 0.24,
      height: 0.08,
    }),
    logoSafeBox: normalizeCompositionBox(parsed.logoSafeBox, {
      x: 0.06,
      y: 0.06,
      width: 0.22,
      height: 0.09,
    }),
    metaSafeBox: normalizeCompositionBox(parsed.metaSafeBox, {
      x: 0.62,
      y: 0.9,
      width: 0.32,
      height: 0.05,
    }),
    safetyNotes: normalizeCompositionSafetyNotes(parsed.safetyNotes),
  });
}

function deriveCompositionFocalBox(
  subjectBox: DirectorCompositionAnalysis["subjectBox"],
): DirectorCompositionAnalysis["subjectBox"] {
  const width = subjectBox.width * 0.58;
  const height = subjectBox.height * 0.34;

  return {
    x: Math.min(1 - width, subjectBox.x + subjectBox.width * 0.21),
    y: Math.min(1 - height, subjectBox.y + subjectBox.height * 0.02),
    width,
    height,
  };
}

function normalizeCompositionConfidence(value: unknown): "low" | "medium" | "high" {
  if (typeof value === "number") {
    return value >= 0.75 ? "high" : value >= 0.45 ? "medium" : "low";
  }

  const normalized = String(value ?? "").toLowerCase();

  if (normalized.includes("high")) {
    return "high";
  }

  if (normalized.includes("medium") || normalized.includes("moderate")) {
    return "medium";
  }

  return "low";
}

function normalizeCompositionPlacement(
  value: unknown,
): "top" | "bottom" | "left" | "right" {
  const normalized = String(value ?? "").toLowerCase();

  if (normalized.includes("right")) {
    return "right";
  }

  if (normalized.includes("left")) {
    return "left";
  }

  if (normalized.includes("top")) {
    return "top";
  }

  return "bottom";
}

function normalizeCompositionTextTone(value: unknown): "light" | "dark" {
  return String(value ?? "").toLowerCase().includes("dark")
    ? "dark"
    : "light";
}

function normalizeCompositionBox(
  value: unknown,
  fallback: { x: number; y: number; width: number; height: number },
): { x: number; y: number; width: number; height: number } {
  if (!value || typeof value !== "object") {
    return fallback;
  }

  const source = value as Record<string, unknown>;
  const x = clampCompositionNumber(source.x, fallback.x, 0, 0.95);
  const y = clampCompositionNumber(source.y, fallback.y, 0, 0.95);
  const width = Math.min(
    clampCompositionNumber(source.width, fallback.width, 0.03, 1),
    1 - x,
  );
  const height = Math.min(
    clampCompositionNumber(source.height, fallback.height, 0.03, 1),
    1 - y,
  );

  return { x, y, width, height };
}

function clampCompositionNumber(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const parsed = typeof value === "number" ? value : Number(value);
  const normalized = Number.isFinite(parsed) ? parsed : fallback;

  return Math.min(maximum, Math.max(minimum, normalized));
}

function normalizeCompositionSafetyNotes(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((note): note is string => typeof note === "string");
  }

  return typeof value === "string" && value.trim() ? [value.trim()] : [];
}

function normalizeCampaignReviewDecision(value: unknown): unknown {
  if (!value || typeof value !== "object") {
    return value;
  }

  const decision = value as Record<string, unknown>;
  const recommendation = String(decision.recommendation ?? "").toLowerCase();
  const normalizedRecommendation =
    recommendation === "selected" ||
    recommendation === "pick" ||
    recommendation === "picked" ||
    recommendation === "yes"
      ? "select"
      : recommendation === "revise" || recommendation === "fix"
        ? "repair"
        : recommendation === "select" ||
            recommendation === "hold" ||
            recommendation === "repair"
          ? recommendation
          : "hold";

  return {
    ...decision,
    recommendation: normalizedRecommendation,
  };
}

function getCampaignReviewSelectedKeys(
  selectedVariantKeys: unknown,
  decisions: unknown[],
): string[] {
  const explicitKeys = Array.isArray(selectedVariantKeys)
    ? selectedVariantKeys.filter((key): key is string => typeof key === "string")
    : [];

  if (explicitKeys.length) {
    return explicitKeys;
  }

  return decisions
    .filter(
      (decision): decision is { recommendation: string; variantKey: string } =>
        Boolean(decision) &&
        typeof decision === "object" &&
        (decision as Record<string, unknown>).recommendation === "select" &&
        typeof (decision as Record<string, unknown>).variantKey === "string",
    )
    .map((decision) => decision.variantKey);
}

function extractJsonObject(content: string): string {
  try {
    JSON.parse(content);
    return content;
  } catch {
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");

    if (start >= 0 && end > start) {
      return content.slice(start, end + 1);
    }

    return content;
  }
}

function stripJsonFence(content: string): string {
  return content
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
}

function shortenForModel(
  value: string | undefined,
  maxLength: number,
): string | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.replace(/\s+/g, " ").trim();

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, Math.max(0, maxLength - 1)).trim()}...`;
}

function shortenRequiredForModel(value: string, maxLength: number): string {
  return shortenForModel(value, maxLength) ?? "";
}

function trimSlash(value: string): string {
  return value.replace(/\/$/, "");
}

async function fetchLocal(
  fetcher: typeof fetch,
  url: string,
  init?: RequestInit,
): Promise<Response> {
  try {
    return await fetcher(url, init);
  } catch (error) {
    throw new Error(
      `Could not reach the local model server. In the browser app, use http://127.0.0.1:5173/lmstudio/v1 and keep LM Studio running on http://127.0.0.1:1234. Original error: ${toErrorMessage(error)}`,
    );
  }
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "unknown fetch error";
}
