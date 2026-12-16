import type { DropdownListEntry } from "@firna/ui/dropdown";

import { rowEnd } from "../../components/menu-row-end";
import type { MenuItem } from "../../components/menu-row-end";
import type { Submenu } from "../../components/submenu-menu";
import type { AgentModels, ListedModel } from "../../data/agent-models";
import type { SessionAgent } from "../../data/agent-sessions";

import {
  agentOf,
  efforts,
  listedModel,
  pickedChoice,
  sameChoice,
} from "./model";
import type { ModelChoice } from "./model";
import { modelCopy } from "./model-copy";
import { sessionAgents } from "./session-agent";

/**
 * The rows of the composer's model menu (`viewer-chrome-agent-model-menu.md`,
 * "The Rows"): the favourites, a line and All models, a line and Effort, and
 * the rows of the submenus of All models and Effort. In a session with
 * messages, a favourite or a model of the other agent ends with the glyph of
 * a new session, and its pick moves the draft to a new session.
 */

/** What the menu shows besides the current choice. */
export interface ModelMenuInput {
  list: AgentModels;
  /** The favourites that the menu lists, in their order, none hidden. */
  favourites: readonly ModelChoice[];
  choice: ModelChoice;
  /** The agent of a session with messages; a draft and the dialog have none. */
  sessionAgent: SessionAgent | undefined;
  /** A pick: the new choice, and whether it opens a new session. */
  onPick: (choice: ModelChoice, newSession: boolean) => void;
}

/** The menu's rows and its two submenus, by the ID of the row that opens each. */
export interface ModelMenuRows {
  entries: DropdownListEntry[];
  submenus: Record<"all-models" | "effort", Submenu>;
}

const divider = (id: string): DropdownListEntry => ({
  id,
  label: "",
  type: "divider",
});

/** The words of an effort. */
export function effortWords(effort: ModelChoice["effort"]): string {
  return modelCopy.efforts[effort];
}

/** A choice in words: its model's label, or its model ID, then its effort. */
export function choiceWords(list: AgentModels, choice: ModelChoice): string {
  const label = listedModel(list, choice.model)?.label ?? choice.model;
  return label + " " + effortWords(choice.effort);
}

/** A row that a press picks, with its end, its mark and what is heard. */
function row(
  id: string,
  label: string,
  more: Partial<MenuItem>,
  onPress: () => void,
): MenuItem {
  return { ...more, id, label, type: "item", onPress };
}

export function modelMenuRows(input: ModelMenuInput): ModelMenuRows {
  const { list, choice, sessionAgent, onPick } = input;
  // In a session with messages, a model of the other agent opens a new one.
  const opens = (agent: SessionAgent | undefined) =>
    sessionAgent !== undefined && agent !== sessionAgent;
  const heard = (words: string, newSession: boolean) =>
    newSession ? modelCopy.newSession(words) : words;

  const favourites = input.favourites.map((favourite, index) => {
    const newSession = opens(agentOf(list, favourite.model));
    return row(
      "favourite:" + index,
      listedModel(list, favourite.model)?.label ?? favourite.model,
      {
        ...rowEnd(
          effortWords(favourite.effort),
          newSession ? "newSession" : undefined,
        ),
        selected: sameChoice(favourite, choice),
        accessibilityLabel: heard(choiceWords(list, favourite), newSession),
      },
      () =>
        onPick(
          pickedChoice(list, favourite.model, favourite.effort),
          newSession,
        ),
    );
  });
  const current = effortWords(choice.effort);
  const entries: DropdownListEntry[] = [
    ...favourites,
    ...(favourites.length > 0 ? [divider("favourites-end")] : []),
    row(
      "all-models",
      modelCopy.allModels,
      rowEnd(undefined, "disclosure"),
      () => undefined,
    ),
    divider("all-models-end"),
    row(
      "effort",
      modelCopy.effort,
      {
        ...rowEnd(current, "disclosure"),
        accessibilityLabel: modelCopy.effortRow(current),
      },
      () => undefined,
    ),
  ];

  const models = modelGroups(list, (model) => {
    const newSession = opens(model.agent);
    return row(
      "model:" + model.model,
      model.label,
      {
        ...rowEnd(undefined, newSession ? "newSession" : undefined),
        selected: model.model === choice.model,
        accessibilityLabel: heard(model.label, newSession),
      },
      () => onPick(pickedChoice(list, model.model, choice.effort), newSession),
    );
  });
  const offered = listedModel(list, choice.model)?.efforts ?? efforts;
  const levels = offered.map((effort) =>
    row(
      "effort:" + effort,
      effortWords(effort),
      { selected: effort === choice.effort },
      () => onPick({ ...choice, effort }, false),
    ),
  );
  return {
    entries,
    submenus: {
      "all-models": { label: modelCopy.allModels, entries: models },
      effort: { label: modelCopy.effort, entries: levels },
    },
  };
}

/**
 * Every model of the list in one group for each agent, Claude then Codex,
 * under the agent's name, each the row that `item` gives. Each agent's
 * models stand together in the list, most able first.
 */
export function modelGroups(
  list: AgentModels,
  item: (model: ListedModel) => DropdownListEntry,
): DropdownListEntry[] {
  return sessionAgents.flatMap((agent) => {
    const models = list.models.filter((model) => model.agent === agent);
    if (models.length === 0) return [];
    return [
      {
        id: "agent:" + agent,
        label: modelCopy.agents[agent],
        type: "section" as const,
      },
      ...models.map(item),
    ];
  });
}
