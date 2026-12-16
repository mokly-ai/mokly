import type { LoginAgent } from "./agent-logins";

/**
 * The sample model list of the deployment, the member's favourites and the
 * words of the composer's model menu. The private API serves the list from
 * a deployment setting, as Conductive's `CONDUCTIVE_MODELS` is: each model
 * is a full model ID of one agent, with its label and its efforts. Every
 * drawing of the model menu and of the Favourites section reads this one
 * file, so a change of the list changes only it.
 */

/** An effort that a message runs at, from the lowest up. */
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/** The words of each effort. */
export const effortLabels: Record<Effort, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

/** One model of the list: its agent, its full ID, its label, its efforts. */
export interface ListedModel {
  agent: LoginAgent;
  id: string;
  label: string;
  efforts: readonly Effort[];
}

const everyEffort = ["low", "medium", "high", "xhigh", "max"] as const;
const noExtraHigh = ["low", "medium", "high", "max"] as const;

/** The list, each agent's models together, the most able first. */
export const modelList = [
  {
    agent: "Claude",
    id: "claude-opus-5-5",
    label: "Opus 5.5",
    efforts: everyEffort,
  },
  {
    agent: "Claude",
    id: "claude-sonnet-5-5",
    label: "Sonnet 5.5",
    efforts: noExtraHigh,
  },
  {
    agent: "Claude",
    id: "claude-haiku-5-5",
    label: "Haiku 5.5",
    efforts: noExtraHigh,
  },
  {
    agent: "Codex",
    id: "gpt-6.2-sol",
    label: "GPT-6.2 Sol",
    efforts: everyEffort,
  },
  {
    agent: "Codex",
    id: "gpt-6.2-astra",
    label: "GPT-6.2 Astra",
    efforts: everyEffort,
  },
] as const satisfies readonly ListedModel[];

/** The ID of a model of the list. */
export type ModelId = (typeof modelList)[number]["id"];

/** A full choice of the composer, and a favourite: a model and its effort. */
export interface ModelChoice {
  model: ModelId;
  effort: Effort;
}

/** The agents of the list, in the order of the menu's groups. */
export const modelAgents: readonly LoginAgent[] = ["Claude", "Codex"];

/** The listed model of an ID. */
export function listedModel(model: ModelId): ListedModel {
  const found = modelList.find((entry) => entry.id === model);
  if (found === undefined) throw new Error("No listed model " + model);
  return found;
}

/** The agent that runs a choice, which a session keeps. */
export function agentOf(choice: ModelChoice): LoginAgent {
  return listedModel(choice.model).agent;
}

/** The label of a choice's model, such as "Opus 5.5". */
export function modelLabel(choice: ModelChoice): string {
  return listedModel(choice.model).label;
}

/** A choice in words: its model, then its effort, such as "Opus 5.5 High". */
export function choiceName(choice: ModelChoice): string {
  return modelLabel(choice) + " " + effortLabels[choice.effort];
}

/** Whether two choices are the same model at the same effort. */
export function sameChoice(left: ModelChoice, right: ModelChoice): boolean {
  return left.model === right.model && left.effort === right.effort;
}

/** The deployment's default choice: Opus 5.5 at High. */
export const defaultChoice: ModelChoice = {
  model: "claude-opus-5-5",
  effort: "high",
};

/** The choice that Cal picks to run Codex: GPT-6.2 Sol at High. */
export const codexChoice: ModelChoice = {
  model: "gpt-6.2-sol",
  effort: "high",
};

/**
 * The choice that the composer's face shows in a session of each agent,
 * where a drawing names no other: Opus 5.5 High in a Claude session and
 * GPT-6.2 Sol High in a Codex session.
 */
export const sessionChoices: Record<LoginAgent, ModelChoice> = {
  Claude: defaultChoice,
  Codex: codexChoice,
};

/** Cal's favourites, in the order of the menu. */
export const favourites: readonly ModelChoice[] = [
  defaultChoice,
  { model: "claude-opus-5-5", effort: "max" },
  { model: "claude-sonnet-5-5", effort: "medium" },
  codexChoice,
];

/** The most favourites that a member keeps. */
export const favouriteLimit = 5;

/** The words of the composer's model menu. */
export const modelMenuCopy = {
  /** The menu's name. */
  name: "Model and effort",
  /** The name of a picker's face, from the choice that it shows. */
  face: (choice: ModelChoice) =>
    "Model and effort: " +
    modelLabel(choice) +
    ", " +
    effortLabels[choice.effort],
  allModels: "All models",
  effort: "Effort",
  back: "Back",
  /** What a screen reader says for the glyph of a pick that opens a tab. */
  newSession: "New session",
} as const;
