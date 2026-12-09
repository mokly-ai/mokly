import { composerCopy } from "./copy";
import type { TurnEffort, TurnModel } from "./turn-shapes";

/**
 * The models and efforts that the composer's model menu offers, with the
 * default first. The menu shows the runner's default, Opus at High, until the
 * turns milestone fills this list from the models and efforts of the
 * runner's pin. The API takes no choice in a send yet, so the composer sends
 * none, and a send without one runs on this default.
 */
export interface ModelChoice {
  model: TurnModel;
  effort: TurnEffort;
  /** The model's name, as the menu's face shows it. */
  name: string;
  /** The effort's name. */
  effortName: string;
}

export const modelChoices: readonly [ModelChoice, ...ModelChoice[]] = [
  {
    model: "opus",
    effort: "high",
    name: composerCopy.models.opus,
    effortName: composerCopy.efforts.high,
  },
];

/** The choice of a new composer: the first that the menu offers. */
export const defaultModelChoice: ModelChoice = modelChoices[0];

/** The key of one choice, which the menu's rows and the composer share. */
export function choiceKey(choice: ModelChoice): string {
  return choice.model + ":" + choice.effort;
}
