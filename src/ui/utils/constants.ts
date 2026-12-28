import type { BotModel } from "../../api/types";

export const startingPosition: string =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export interface BotModelOption {
  value: BotModel;
  label: string;
  description: string;
}

export const BOT_MODEL_LABELS: Readonly<Record<BotModel, string>> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

export const BOT_MODEL_OPTIONS: readonly BotModelOption[] = [
  {
    value: "beginner",
    label: BOT_MODEL_LABELS.beginner,
    description:
      "Best for fast, casual play.\nUnderstands piece positioning, can't see tactics.",
  },
  {
    value: "intermediate",
    label: BOT_MODEL_LABELS.intermediate,
    description:
      "Balanced, tactical play.\nMild tactical foresight, spots your mistakes quickly.",
  },
  {
    value: "advanced",
    label: BOT_MODEL_LABELS.advanced,
    description:
      "Advanced play, takes longer to think.\nSpots obscure tactics, thrives in complex positions.",
  },
];
