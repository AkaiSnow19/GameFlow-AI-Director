import { z } from "zod";
import {
  creativeVariantInputSchema,
  creativeVariantSchema,
} from "../modules/creativeVariantGeneratorModule";

export const directorToolSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.record(z.string(), z.unknown()).default({}),
});

export type DirectorTool = z.infer<typeof directorToolSchema>;

export const directorContextSchema = z.object({
  projectName: z.string().min(1),
  selectedAssetIds: z.array(z.string().min(1)).default([]),
  availableTools: z.array(directorToolSchema).default([]),
});

export type DirectorContext = z.infer<typeof directorContextSchema>;

export const directorRequestSchema = z.object({
  userRequest: z.string().min(1),
  context: directorContextSchema,
});

export type DirectorRequest = z.infer<typeof directorRequestSchema>;

export const directorRevisionRequestSchema = z.object({
  currentPlan: z.lazy(() => directorPlanSchema),
  feedback: z.string().min(1),
  context: directorContextSchema,
});

export type DirectorRevisionRequest = z.infer<
  typeof directorRevisionRequestSchema
>;

export const directorVariantRevisionRequestSchema = z.object({
  variant: creativeVariantSchema,
  instruction: z.string().min(1),
  context: directorContextSchema,
});

export type DirectorVariantRevisionRequest = z.infer<
  typeof directorVariantRevisionRequestSchema
>;

export const directorVariantRevisionSchema = z.object({
  summary: z.string().min(1),
  revisedVariant: creativeVariantSchema,
  safetyNotes: z.array(z.string()).default([]),
});

export type DirectorVariantRevision = z.infer<
  typeof directorVariantRevisionSchema
>;

export const directorCampaignReviewCandidateSchema = z.object({
  variantKey: z.string().min(1),
  variantName: z.string().min(1),
  channel: z.string().min(1),
  market: z.string().min(1),
  angle: z.string().min(1),
  hook: z.string().min(1),
  cta: z.string().min(1),
  score: z.object({
    total: z.number(),
    maxScore: z.number(),
    label: z.string().min(1),
  }),
  compliance: z.object({
    label: z.string().min(1),
    passed: z.number(),
    total: z.number(),
  }),
  ruleReason: z.string().min(1),
});

export type DirectorCampaignReviewCandidate = z.infer<
  typeof directorCampaignReviewCandidateSchema
>;

export const directorCampaignReviewRequestSchema = z.object({
  campaign: z.object({
    winningTheme: z.string().optional(),
    gameGenre: z.string().optional(),
    brandGuidelines: z.string().optional(),
    baselineCreativeNotes: z.string().optional(),
    channels: z.array(z.string()).default([]),
    markets: z.array(z.string()).default([]),
    locale: z.string().optional(),
    playerMotivation: z.string().optional(),
    tone: z.string().optional(),
  }),
  candidates: z.array(directorCampaignReviewCandidateSchema).min(1),
  maxSelected: z.number().int().min(1).max(12).default(6),
  context: directorContextSchema,
});

export type DirectorCampaignReviewRequest = z.infer<
  typeof directorCampaignReviewRequestSchema
>;

export const directorCampaignReviewDecisionSchema = z.object({
  variantKey: z.string().min(1),
  recommendation: z.enum(["select", "hold", "repair"]),
  reason: z.string().min(1),
  risk: z.string().min(1).optional(),
  metric: z.string().min(1).optional(),
  nextAction: z.string().min(1),
  productionNote: z.string().min(1).optional(),
});

export const directorCampaignReviewSchema = z.object({
  summary: z.string().min(1),
  selectedVariantKeys: z.array(z.string().min(1)).min(1),
  decisions: z.array(directorCampaignReviewDecisionSchema).default([]),
  safetyNotes: z.array(z.string()).default([]),
});

export type DirectorCampaignReview = z.infer<
  typeof directorCampaignReviewSchema
>;

export const directorCompositionBoxSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().gt(0).max(1),
    height: z.number().gt(0).max(1),
  })
  .refine((box) => box.x + box.width <= 1, {
    message: "Composition box must stay inside the image horizontally.",
  })
  .refine((box) => box.y + box.height <= 1, {
    message: "Composition box must stay inside the image vertically.",
  });

export type DirectorCompositionBox = z.infer<
  typeof directorCompositionBoxSchema
>;

export const directorCompositionAnalysisRequestSchema = z.object({
  imageDataUrl: z.string().regex(/^data:image\//, {
    message: "Composition analysis requires an image data URL.",
  }),
  variant: creativeVariantSchema,
  target: z.object({
    layoutId: z.enum(["9:16", "4:5", "1:1", "16:9"]),
    placement: z.string().min(1),
  }),
  context: directorContextSchema,
});

export type DirectorCompositionAnalysisRequest = z.infer<
  typeof directorCompositionAnalysisRequestSchema
>;

export const directorCompositionAnalysisSchema = z.object({
  summary: z.string().min(1),
  confidence: z.enum(["low", "medium", "high"]),
  recommendedPlacement: z.enum(["top", "bottom", "left", "right"]),
  textTone: z.enum(["light", "dark"]),
  subjectBox: directorCompositionBoxSchema,
  // Optional for backwards compatibility with composition analyses created
  // before Mira reported a separate face / upper-body focal region.
  focalBox: directorCompositionBoxSchema.optional(),
  cropBox: directorCompositionBoxSchema,
  headlineSafeBox: directorCompositionBoxSchema,
  ctaSafeBox: directorCompositionBoxSchema,
  logoSafeBox: directorCompositionBoxSchema,
  metaSafeBox: directorCompositionBoxSchema,
  safetyNotes: z.array(z.string()).default([]),
});

export type DirectorCompositionAnalysis = z.infer<
  typeof directorCompositionAnalysisSchema
>;

export const campaignBriefPlanParametersSchema =
  creativeVariantInputSchema.partial();

export type CampaignBriefPlanParameters = z.infer<
  typeof campaignBriefPlanParametersSchema
>;

export const directorPlanStepSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  rationale: z.string().min(1),
  toolId: z.string().min(1).optional(),
  parameters: z.record(z.string(), z.unknown()).default({}),
  requiresConfirmation: z.boolean().default(true),
});

export type DirectorPlanStep = z.infer<typeof directorPlanStepSchema>;

export const directorPlanSchema = z.object({
  summary: z.string().min(1),
  steps: z.array(directorPlanStepSchema),
  campaignUpdates: campaignBriefPlanParametersSchema.default({}),
  assumptions: z.array(z.string()).default([]),
  questions: z.array(z.string()).default([]),
  safetyNotes: z.array(z.string()).default([]),
});

export type DirectorPlan = z.infer<typeof directorPlanSchema>;

export const directorModelConfigSchema = z.object({
  provider: z.enum(["mock", "local-openai-compatible"]),
  baseUrl: z.string().url().optional(),
  model: z.string().min(1).optional(),
  temperature: z.number().min(0).max(2).default(0.3),
});

export type DirectorModelConfig = z.infer<typeof directorModelConfigSchema>;

export type DirectorModel = {
  proposePlan: (request: DirectorRequest) => Promise<DirectorPlan>;
  revisePlan: (request: DirectorRevisionRequest) => Promise<DirectorPlan>;
  reviseVariant: (
    request: DirectorVariantRevisionRequest,
  ) => Promise<DirectorVariantRevision>;
  reviewCampaign: (
    request: DirectorCampaignReviewRequest,
  ) => Promise<DirectorCampaignReview>;
  analyzeComposition: (
    request: DirectorCompositionAnalysisRequest,
  ) => Promise<DirectorCompositionAnalysis>;
};

export const directorMessageSchema = z.object({
  id: z.string().min(1),
  sender: z.enum(["user", "director"]),
  content: z.string().min(1),
  createdAt: z.string().datetime(),
});

export type DirectorMessage = z.infer<typeof directorMessageSchema>;
