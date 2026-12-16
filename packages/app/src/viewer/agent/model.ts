import type { DropdownListEntry } from "@firna/ui/dropdown";

import type { Every } from "../../api/data-checks";
import type { AgentEffort } from "../../data/agent-sessions";

import { composerCopy } from "./copy";

/**
 * The model IDs and efforts that the composer's model menu offers, and the
 * composer's choice, which each message and each start carries
 * (`agent-sessions-turns.md`, "Model And Effort"). The model IDs are a fixed
 * sample of Claude models until the menu reads the model list
 * (`agent-models.md`).
 */
export interface ModelChoice {
  model: keyof typeof composerCopy.models;
  effort: AgentEffort;
}

const modelList = [
  "claude-opus-5-5",
  "claude-sonnet-5-5",
  "claude-haiku-5-5",
] as const;
const effortList = ["low", "medium", "high", "xhigh", "max"] as const;

/** Every model the composer offers, the most able first. */
export const models: Every<ModelChoice["model"], typeof modelList> = modelList;

/** Every effort, from the lowest up, checked against the generated type. */
export const efforts: Every<AgentEffort, typeof effortList> = effortList;

/** The choice of a new composer: Opus at High, which the menu offers first. */
export const defaultModelChoice: ModelChoice = {
  model: "claude-opus-5-5",
  effort: "high",
};

/** The menu's name, which also names its face: the model and the effort. */
export function modelMenuLabel(choice: ModelChoice): string {
  return composerCopy.model(
    composerCopy.models[choice.model],
    composerCopy.efforts[choice.effort],
  );
}

/**
 * The menu's rows: the models under Model, then the efforts under Effort,
 * each group with the composer's choice marked. A pick changes its own part
 * of the choice.
 */
export function modelMenuEntries(
  choice: ModelChoice,
  choose: (next: ModelChoice) => void,
): DropdownListEntry[] {
  return [
    { id: "model", label: composerCopy.modelGroup, type: "section" },
    ...models.map((model): DropdownListEntry => ({
      id: "model:" + model,
      label: composerCopy.models[model],
      type: "item",
      selected: model === choice.model,
      onPress: () => choose({ ...choice, model }),
    })),
    { id: "effort", label: composerCopy.effortGroup, type: "section" },
    ...efforts.map((effort): DropdownListEntry => ({
      id: "effort:" + effort,
      label: composerCopy.efforts[effort],
      type: "item",
      selected: effort === choice.effort,
      onPress: () => choose({ ...choice, effort }),
    })),
  ];
}
