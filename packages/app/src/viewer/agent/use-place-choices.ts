import { useCallback } from "react";

import type { SessionAgent } from "../../data/agent-sessions";

import type { ModelChoice } from "./model";
import { draftKey } from "./row-tabs";
import { placeKey } from "./state";
import type { FootPlace } from "./state";
import { choiceAgent, movedText, placeChoice } from "./tab-choices";
import type { ShownEvents } from "./tab-choices";
import type { ModelSource } from "./use-agent-models";
import type { BranchTab } from "./use-agent-tab";

/**
 * The model choices of the Agent tab's places, which the branch's tab state
 * holds: each place's choice, the agent that it names, and a pick, which
 * changes the place's choice or, for a model of the other agent in a session
 * with messages, moves the place's text to the draft tab with that choice.
 * The draft tab keeps any text that it held, and the session's composer
 * empties and keeps its own choice. Text that a send carries is out of its
 * composer, so a pick moves none of it.
 */
export function usePlaceChoices(input: {
  held: BranchTab;
  change: (owner: string, next: (tab: BranchTab) => Partial<BranchTab>) => void;
  scope: string;
  models: ModelSource;
  events: ShownEvents | undefined;
}): {
  choiceOf: (place: FootPlace) => ModelChoice | undefined;
  agentOf: (place: FootPlace) => SessionAgent;
  pick: (place: FootPlace, choice: ModelChoice, newSession: boolean) => void;
} {
  const { held, change, scope, events } = input;
  const list = input.models.list;
  const picked = held.choices;
  const sending = held.sending;
  // While a send works, its place shows the choice that the send carries,
  // until the reader picks another.
  const choiceOf = useCallback(
    (place: FootPlace) => {
      const key = placeKey(place);
      const sent = sending?.key === key ? sending.choice : undefined;
      return placeChoice({ list, place, picked: picked[key] ?? sent, events });
    },
    [list, picked, sending, events],
  );
  const agentOf = useCallback(
    (place: FootPlace) => choiceAgent(list, place, choiceOf(place)),
    [list, choiceOf],
  );
  const pick = useCallback(
    (place: FootPlace, choice: ModelChoice, newSession: boolean) =>
      change(scope, (tab) => {
        const key = placeKey(place);
        if (!newSession) return { choices: { ...tab.choices, [key]: choice } };
        return {
          choice: { selected: draftKey, draft: true },
          texts: {
            ...tab.texts,
            [key]: "",
            [draftKey]: movedText(
              tab.texts[draftKey] ?? "",
              tab.texts[key] ?? "",
            ),
          },
          choices: { ...tab.choices, [draftKey]: choice },
        };
      }),
    [change, scope],
  );
  return { choiceOf, agentOf, pick };
}
