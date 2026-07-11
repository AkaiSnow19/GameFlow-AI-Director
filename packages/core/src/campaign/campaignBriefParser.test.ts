import { describe, expect, it } from "vitest";
import { parseCampaignBrief } from "./campaignBriefParser";

const operationIronPulseBrief = `## GameFlow Creative Variant Test

### Campaign

**Game:** Operation: Iron Pulse
**Campaign phase:** Global launch
**Winning theme:** Arcade legend returns with modern firepower

### Why the theme works

The creative combines arcade nostalgia, modern 3D action, recognizable hero imagery, explosive combat, and a fast sense of fun.

### Player motivations

* Nostalgia
* Fast action
* Power fantasy
* Hero recognition
* Cooperative combat
* Excitement at launch

### Protected brand elements

* Main hero's face and hairstyle
* Red combat vest
* Large machine gun
* Game logo
* Orange-and-blue action palette
* Energetic arcade identity

### Flexible elements

* Background crop
* Explosion placement
* Smoke and particles
* Supporting vehicle
* Headline
* CTA
* Copy placement
* Character scale and position

### Forbidden changes

* Do not change the hero's identity
* Do not replace the weapon
* Do not use a dark horror tone
* Do not make false gameplay claims
* Do not place text over the hero's face
* Do not distort the game logo

### Target variants

#### Vietnam - TikTok

* Ratio: 9:16
* Tone: Fast, nostalgic and energetic
* Hook: Maximum 55 characters
* CTA: Choi ngay
* Hero large and centered
* Headline visible within the first screen
* Keep TikTok interface safe zones clear

#### Thailand - Facebook

* Ratio: 4:5
* Tone: Fun and action-driven
* Slightly wider framing
* Leave room below the hero for localized copy
* CTA appropriate for immediate play

#### Indonesia - Social Feed

* Ratio: 1:1
* Tone: Bold and cooperative
* Emphasize action squad and firepower
* Short headline and compact CTA

#### Philippines - YouTube

* Ratio: 16:9
* Language: English
* Tone: Cinematic, nostalgic and exciting
* Place the hero on the left
* Reserve the right side for headline and CTA

### Required outputs per variant

* Localized headline
* Supporting line
* CTA
* Visual concept brief
* Final responsive layout preview
* Brand compliance result
* Format compliance result
* Export-ready PNG
* JSON metadata

### A/B test directions

**Variant A - Nostalgia**
Focus on the return of a legendary arcade experience.

**Variant B - Firepower**
Focus on huge weapons, vehicles and explosive action.

**Variant C - Squad Action**
Focus on joining other players and fighting together.`;

describe("parseCampaignBrief", () => {
  it("extracts structured campaign parameters from a UA brief", () => {
    const parsed = parseCampaignBrief(operationIronPulseBrief);

    expect(parsed.parameters).toMatchObject({
      gameTitle: "Operation: Iron Pulse",
      campaignPhase: "Global launch",
      winningTheme: "Arcade legend returns with modern firepower",
      gameGenre: "arcade action shooter",
      channel: "TikTok, Facebook, Social Feed, YouTube",
      market: "Vietnam, Thailand, Indonesia, Philippines",
      locale: "Vietnamese, Thai, Indonesian, English",
      playerMotivation:
        "Nostalgia, Fast action, Power fantasy, Hero recognition, Cooperative combat, Excitement at launch",
      tone:
        "Fast, nostalgic and energetic, Fun and action-driven, Bold and cooperative, Cinematic, nostalgic and exciting",
      variantCount: 3,
    });
    expect(parsed.protectedBrandElements).toContain("Game logo");
    expect(parsed.flexibleElements).toContain("Copy placement");
    expect(parsed.forbiddenChanges).toContain("Do not distort the game logo");
    expect(parsed.targetVariants).toHaveLength(4);
    expect(parsed.targetVariants[0]).toMatchObject({
      channel: "TikTok",
      cta: "Choi ngay",
      hookLimit: "Maximum 55 characters",
      market: "Vietnam",
      ratio: "9:16",
    });
    expect(parsed.abTestDirections.map((direction) => direction.name)).toEqual([
      "Variant A - Nostalgia",
      "Variant B - Firepower",
      "Variant C - Squad Action",
    ]);
    expect(String(parsed.parameters.brandGuidelines)).toContain(
      "Do not place text over the hero's face",
    );
    expect(parsed.summary).toContain("Operation: Iron Pulse");
  });

  it("omits empty optional fields from parsed parameters", () => {
    const parsed = parseCampaignBrief(`
### Campaign
**Winning theme:** Heroes return

### Target variants
#### Vietnam - TikTok
* Ratio: 9:16
`);

    expect(parsed.parameters.seasonalMoment).toBeUndefined();
    expect(parsed.parameters.winningTheme).toBe("Heroes return");
    expect(parsed.parameters.channel).toBe("TikTok");
    expect(parsed.parameters.market).toBe("Vietnam");
  });
});
