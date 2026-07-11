import { describe, expect, it } from "vitest";
import { parseCampaignBrief } from "../campaign/campaignBriefParser";
import { createEmptyProject } from "../projects/projectTypes";
import { createCreativeVariantComplianceReport } from "./creativeVariantCompliance";
import { creativeVariantGeneratorModule } from "./creativeVariantGeneratorModule";

const brief = `### Campaign

**Game:** Operation: Iron Pulse
**Campaign phase:** Global launch
**Winning theme:** Arcade legend returns with modern firepower

### Player motivations

* Nostalgia
* Fast action

### Protected brand elements

* Main hero's face and hairstyle
* Red combat vest
* Large machine gun
* Game logo

### Forbidden changes

* Do not change the hero's identity
* Do not replace the weapon
* Do not place text over the hero's face

### Target variants

#### Vietnam - TikTok

* Ratio: 9:16
* Tone: Fast, nostalgic and energetic
* Hook: Maximum 120 characters
* CTA: Choi ngay
* Hero large and centered

### A/B test directions

**Variant A - Nostalgia**
Focus on the return of a legendary arcade experience.`;

describe("createCreativeVariantComplianceReport", () => {
  it("checks generated variants against parsed brief constraints", async () => {
    const parsedBrief = parseCampaignBrief(brief);
    const result = await creativeVariantGeneratorModule.execute(
      parsedBrief.parameters,
      {
        project: createEmptyProject("Compliance UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variantPack = result.project.assets[0];
    const variants = variantPack.metadata.variants as Array<
      Parameters<typeof createCreativeVariantComplianceReport>[0]
    >;
    const report = createCreativeVariantComplianceReport(
      variants[0],
      variantPack.metadata,
    );

    expect(report.label).toBe("Ready");
    expect(report.passed).toBe(report.total);
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "cta", status: "pass" }),
        expect.objectContaining({ id: "format", status: "pass" }),
        expect.objectContaining({ id: "brand", status: "pass" }),
        expect.objectContaining({ id: "forbidden", status: "pass" }),
      ]),
    );
  });

  it("flags variants that do not match a parsed target", async () => {
    const parsedBrief = parseCampaignBrief(brief);
    const result = await creativeVariantGeneratorModule.execute(
      parsedBrief.parameters,
      {
        project: createEmptyProject("Compliance UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variantPack = result.project.assets[0];
    const variants = variantPack.metadata.variants as Array<
      Parameters<typeof createCreativeVariantComplianceReport>[0]
    >;
    const offTargetVariant = {
      ...variants[0],
      channel: "YouTube",
    };
    const report = createCreativeVariantComplianceReport(
      offTargetVariant,
      variantPack.metadata,
    );

    expect(report.label).toBe("Blocked");
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "target", status: "fail" }),
      ]),
    );
  });

  it("keeps missing brand acknowledgements as review warnings instead of blockers", async () => {
    const parsedBrief = parseCampaignBrief(brief);
    const result = await creativeVariantGeneratorModule.execute(
      parsedBrief.parameters,
      {
        project: createEmptyProject("Compliance UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variantPack = result.project.assets[0];
    const variants = variantPack.metadata.variants as Array<
      Parameters<typeof createCreativeVariantComplianceReport>[0]
    >;
    const variantWithoutAcknowledgements = {
      ...variants[0],
      primaryCopy: "Fast action launch beat for TikTok players in Vietnam.",
      conceptBrief: "Create a readable launch creative for the Vietnam market.",
      renderDirection: "Use a vertical 9:16 frame with safe copy space.",
      formatNotes: "Use 9:16 TikTok-safe composition.",
      marketNotes: "Keep the Vietnam CTA direct.",
      localizationNotes: "Vietnamese CTA for launch.",
      constraintsChecklist: ["Keep the CTA as Choi ngay."],
    };
    const report = createCreativeVariantComplianceReport(
      variantWithoutAcknowledgements,
      variantPack.metadata,
    );

    expect(report.label).toBe("Needs review");
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "brand", status: "warn" }),
        expect.objectContaining({ id: "forbidden", status: "warn" }),
      ]),
    );
  });
});
