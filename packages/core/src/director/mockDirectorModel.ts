import {
  directorCampaignReviewRequestSchema,
  directorCompositionAnalysisRequestSchema,
  directorVariantRevisionRequestSchema,
  directorRevisionRequestSchema,
  directorRequestSchema,
  type CampaignBriefPlanParameters,
  type DirectorCampaignReview,
  type DirectorCompositionAnalysis,
  type DirectorModel,
  type DirectorPlan,
  type DirectorVariantRevision,
} from "./directorTypes";
import { gameflowDirectorProfile } from "./directorProfile";

export function createMockDirectorModel(): DirectorModel {
  return {
    async proposePlan(request): Promise<DirectorPlan> {
      const parsedRequest = directorRequestSchema.parse(request);
      return createPlan(
        parsedRequest.userRequest,
        parsedRequest.context.availableTools,
        inferCampaignUpdates(parsedRequest.userRequest),
      );
    },
    async revisePlan(request): Promise<DirectorPlan> {
      const parsedRequest = directorRevisionRequestSchema.parse(request);

      return createPlan(
        `Revision request: ${parsedRequest.feedback}`,
        parsedRequest.context.availableTools,
        inferCampaignUpdates(parsedRequest.feedback),
      );
    },
    async reviseVariant(request): Promise<DirectorVariantRevision> {
      const parsedRequest = directorVariantRevisionRequestSchema.parse(request);
      const instruction = parsedRequest.instruction;
      const revisedVariant = {
        ...parsedRequest.variant,
        hook: reviseText(parsedRequest.variant.hook, instruction),
        primaryCopy: reviseText(parsedRequest.variant.primaryCopy, instruction),
        conceptBrief: reviseText(parsedRequest.variant.conceptBrief, instruction),
        renderDirection: reviseText(
          parsedRequest.variant.renderDirection,
          instruction,
        ),
        comfyPromptDirection: reviseText(
          parsedRequest.variant.comfyPromptDirection,
          instruction,
        ),
        abHypothesis: reviseText(parsedRequest.variant.abHypothesis, instruction),
      };

      return {
        summary: `${gameflowDirectorProfile.name} refined the selected variant using local mock rules.`,
        revisedVariant,
        safetyNotes: ["Review generated copy before campaign use."],
      };
    },
    async reviewCampaign(request): Promise<DirectorCampaignReview> {
      const parsedRequest = directorCampaignReviewRequestSchema.parse(request);
      const nonBlockedKeys = parsedRequest.candidates
        .filter((candidate) => candidate.compliance.label !== "Blocked")
        .slice(0, parsedRequest.maxSelected)
        .map((candidate) => candidate.variantKey);
      const selectedVariantKeys =
        nonBlockedKeys.length > 0
          ? nonBlockedKeys
          : [parsedRequest.candidates[0].variantKey];

      return {
        summary: `${gameflowDirectorProfile.name} selected ${selectedVariantKeys.length} candidates using local mock campaign-review rules.`,
        selectedVariantKeys,
        decisions: parsedRequest.candidates.map((candidate) => {
          const selected = selectedVariantKeys.includes(candidate.variantKey);

          return {
            variantKey: candidate.variantKey,
            recommendation: selected ? "select" : "hold",
            reason: selected
              ? "Selected as a focused test-pack candidate."
              : "Held as a backup candidate.",
            nextAction: selected
              ? "Prepare layout preview and export."
              : "Keep for later refinement.",
          };
        }),
        safetyNotes: ["Mock campaign review does not call a local language model."],
      };
    },
    async analyzeComposition(request): Promise<DirectorCompositionAnalysis> {
      directorCompositionAnalysisRequestSchema.parse(request);

      return {
        summary:
          "Mock composition analysis keeps the hero clear and reserves the right side for the opening message.",
        confidence: "low",
        recommendedPlacement: "right",
        textTone: "light",
        subjectBox: { x: 0.2, y: 0.2, width: 0.44, height: 0.66 },
        focalBox: { x: 0.31, y: 0.21, width: 0.22, height: 0.24 },
        cropBox: { x: 0.08, y: 0, width: 0.84, height: 1 },
        headlineSafeBox: { x: 0.64, y: 0.3, width: 0.28, height: 0.22 },
        ctaSafeBox: { x: 0.66, y: 0.58, width: 0.24, height: 0.08 },
        logoSafeBox: { x: 0.06, y: 0.06, width: 0.22, height: 0.09 },
        metaSafeBox: { x: 0.62, y: 0.9, width: 0.32, height: 0.05 },
        safetyNotes: [
          "Mock composition analysis does not inspect the source image.",
        ],
      };
    },
  };
}

function reviseText(value: string, instruction: string): string {
  return `${value} Revision direction: ${instruction}`;
}

function createPlan(
  request: string,
  availableTools: Array<{ id: string }>,
  campaignUpdates: CampaignBriefPlanParameters,
): DirectorPlan {
  const variantTool = availableTools.find((tool) =>
    tool.id.includes("creative-variant"),
  );

  return {
    summary:
      `${gameflowDirectorProfile.name} will generate a channel- and market-aware creative variant pack from the campaign brief, then prepare selected variants for visual production.`,
    campaignUpdates,
    steps: [
      {
        id: "understand-brief",
        title: "Read winning theme and constraints",
        rationale:
          "The variant pack must obey brand rules, channel format, market context, and player motivation before any visual production starts.",
        parameters: {},
        requiresConfirmation: false,
      },
      {
        id: "generate-variants",
        title: "Generate creative variant pack",
        rationale:
          "The growth team needs A/B-ready copy, concept briefs, localization notes, and production direction.",
        toolId: variantTool?.id,
        parameters: {
          request,
        },
        requiresConfirmation: true,
      },
      {
        id: "prepare-visuals",
        title: "Prepare selected visual briefs",
        rationale:
          "Approved variants should become ComfyUI-ready visual production briefs rather than unstructured prompts.",
        parameters: {},
        requiresConfirmation: true,
      },
    ],
    assumptions: [
      `${gameflowDirectorProfile.name} is using the local mock Director and does not require paid cloud API usage.`,
      "Generated variants must be reviewed before campaign use.",
    ],
    questions: [],
    safetyNotes: [
      "Do not execute unknown tools.",
      "Do not claim localization quality without human review.",
    ],
  };
}

function inferCampaignUpdates(message: string): CampaignBriefPlanParameters {
  const normalizedMessage = message.toLowerCase();
  const updates: CampaignBriefPlanParameters = {};

  if (normalizedMessage.includes("vietnam")) {
    updates.market = "Vietnam";
    updates.locale = "Vietnamese";
  }

  if (normalizedMessage.includes("thailand")) {
    updates.market = "Thailand";
    updates.locale = "Thai";
  }

  const channelUpdates = inferChannelsFromMessage(normalizedMessage);

  if (channelUpdates.length) {
    updates.channel = channelUpdates.join(", ");
  }

  if (
    normalizedMessage.includes("less halloween") ||
    normalizedMessage.includes("remove halloween") ||
    normalizedMessage.includes("non-seasonal") ||
    normalizedMessage.includes("non seasonal")
  ) {
    updates.seasonalMoment = "";
  }

  return updates;
}

function inferChannelsFromMessage(message: string): string[] {
  const channels: string[] = [];

  if (message.includes("tiktok") || message.includes("tik tok")) {
    channels.push("TikTok");
  }

  if (message.includes("facebook") || /\bfb\b/.test(message)) {
    channels.push("Facebook");
  }

  if (message.includes("instagram") || /\big\b/.test(message)) {
    channels.push("Instagram");
  }

  return [...new Set(channels)];
}
