/**
 * A small, stage-scoped bridge between Mira's conversation panel and the
 * mounted Layout artboard. It keeps the action local to the current creative
 * rather than routing a visual command through the generic planning chat.
 */
export type LayoutMiraCompositionResult = {
  appliedFormatCount: number;
  summary: string;
};

export type LayoutMiraCompositionAction = () => Promise<LayoutMiraCompositionResult>;

export type OnLayoutMiraCompositionActionChange = (
  action: LayoutMiraCompositionAction | null,
) => void;
