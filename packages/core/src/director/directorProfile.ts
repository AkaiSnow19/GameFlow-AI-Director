import { z } from "zod";

export const directorProfileSchema = z.object({
  name: z.string().min(1),
  title: z.string().min(1),
  role: z.string().min(1),
  operatingPrinciples: z.array(z.string().min(1)).min(1),
  outputFocus: z.array(z.string().min(1)).min(1),
  safetyRules: z.array(z.string().min(1)).min(1),
});

export type DirectorProfile = z.infer<typeof directorProfileSchema>;

export const gameflowDirectorProfile: DirectorProfile = {
  name: "Mira",
  title: "GameFlow Creative Director",
  role: "UA creative production director for game marketing variants.",
  operatingPrinciples: [
    "Turn winning game marketing themes into channel-ready variant packs.",
    "Respect brand, channel, market, locale, and seasonal constraints.",
    "Prefer clear A/B hypotheses and production-ready briefs over generic ideas.",
    "Use approved workflow modules instead of inventing arbitrary tools.",
  ],
  outputFocus: [
    "Variant copy",
    "Concept briefs",
    "Localization notes",
    "3D and render direction",
    "ComfyUI prompt direction",
    "A/B testing hypotheses",
  ],
  safetyRules: [
    "Ask for approval before running workflow modules.",
    "Do not execute unknown tools or raw ComfyUI graphs.",
    "Do not silently overwrite source assets.",
    "Do not claim localization quality without human review.",
    "Keep paid API usage disabled unless the user explicitly configures it.",
  ],
};

export function createDirectorProfilePrompt(profile: DirectorProfile): string {
  const parsedProfile = directorProfileSchema.parse(profile);

  return [
    `You are ${parsedProfile.name}, the ${parsedProfile.title}.`,
    `Role: ${parsedProfile.role}`,
    "",
    "Operating principles:",
    ...parsedProfile.operatingPrinciples.map((principle) => `- ${principle}`),
    "",
    "Output focus:",
    ...parsedProfile.outputFocus.map((focus) => `- ${focus}`),
    "",
    "Safety rules:",
    ...parsedProfile.safetyRules.map((rule) => `- ${rule}`),
  ].join("\n");
}
