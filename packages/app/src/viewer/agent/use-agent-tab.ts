import { useCallback, useEffect, useRef, useState } from "react";

import type { AgentBranchCreated } from "../../data/agent-branches";
import type { AgentFollowWrite } from "../../data/agent-follow-state";
import type { AgentSession, SessionAgent } from "../../data/agent-sessions";
import type { Write } from "../../settings/write";

import type { ModelChoice } from "./model";
import { draftKey, noChoice } from "./row-tabs";
import type { TabChoice } from "./row-tabs";
import type { Submission } from "./send-submission";
import { placeKey } from "./state";
import type { FootPlace, PlacedRefusal, Spent } from "./state";
import { withoutChoice } from "./tab-choices";
import type { ShownEvents } from "./tab-choices";
import type { ModelSource } from "./use-agent-models";
import { useAgentSend } from "./use-agent-send";
import { usePlaceChoices } from "./use-place-choices";

/**
 * The reader's own state of the Agent tab: the tab that they chose and the
 * draft tab, the text and the model choice of each place's composer, and the
 * one write that sends a message, starts a session from the draft tab or
 * starts an agent branch from the draft on a branch that Mokly did not make.
 */
export interface AgentTabState {
  choice: TabChoice;
  select: (key: string) => void;
  openDraft: () => void;
  closeDraft: () => void;
  text: (place: FootPlace) => string;
  setText: (place: FootPlace, next: string) => void;
  /** The model menus' reads, which each place's choice comes from. */
  models: ModelSource;
  /** The choice of a place, once the model list and its log are read. */
  choiceOf: (place: FootPlace) => ModelChoice | undefined;
  /** The agent of a place: its session's, or the agent of a draft's choice. */
  agentOf: (place: FootPlace) => SessionAgent;
  /**
   * A pick in a place's model menu. A pick that opens a new session moves
   * the place's text to the draft tab with the picked choice, and the place
   * keeps its own choice.
   */
  pick: (place: FootPlace, choice: ModelChoice, newSession: boolean) => void;
  /** The send of the place that the tab shows. */
  send: Write;
  /**
   * Send this place's text with its choice, which leave its composer while
   * the send works. A refusal puts them back, in front of newer text.
   */
  sendFrom: (place: FootPlace) => void;
  /**
   * Send the messages that started a failed turn of the session again,
   * oldest first, in the one send, each after the answer to the one before.
   */
  sendAgain: (session: AgentSession, messages: readonly string[]) => void;
  /**
   * The messages of a failed turn that the last send has still to send, the
   * first of them refused when that send failed, or nothing.
   */
  again: readonly string[] | undefined;
  /** The refusal of the last send, with its place. */
  refusal: PlacedRefusal | undefined;
  /** The key of the place whose send the last refusal or failure belongs to. */
  sentKey: string | undefined;
}

/** The state of the tab that belongs to one branch, which a change resets. */
export interface BranchTab {
  /** The project and the branch that the state belongs to. */
  scope: string;
  choice: TabChoice;
  texts: Readonly<Record<string, string>>;
  /** The choice that the reader picked in each place, by its key. */
  choices: Readonly<Record<string, ModelChoice>>;
  /** What the send that works carries, out of its place's composer. */
  sending: Submission | undefined;
  sentKey: string | undefined;
  again: readonly string[] | undefined;
}

function cleanTab(scope: string): BranchTab {
  return {
    scope,
    choice: noChoice,
    texts: {},
    choices: {},
    sending: undefined,
    sentKey: undefined,
    again: undefined,
  };
}

export function useAgentTab(input: {
  projectId: string;
  /**
   * The branch that the tab shows. Every draft tab has the same key, so a
   * branch change starts from a clean tab.
   */
  branchName: string | undefined;
  /** The branch read's ID, which a session from the draft tab needs. */
  branchId: string | undefined;
  apply: (write: AgentFollowWrite) => void;
  /** A start from a draft on a branch that Mokly did not make. */
  onStarted: (created: AgentBranchCreated) => void;
  /** Write a spent refusal's fact into the viewer's project read. */
  onSpent: (spent: Spent) => void;
  models: ModelSource;
  /** The events of the session whose log shows, for its tab's first choice. */
  events: ShownEvents | undefined;
}): AgentTabState {
  const { projectId, branchId, apply, models, events } = input;
  const { onStarted, onSpent } = input;
  const scope = JSON.stringify([projectId, input.branchName ?? null]);
  const [stored, setStored] = useState(() => cleanTab(scope));
  const held = stored.scope === scope ? stored : cleanTab(scope);
  const shownScope = useRef(scope);

  useEffect(() => {
    shownScope.current = scope;
    setStored((current) =>
      current.scope === scope ? current : cleanTab(scope),
    );
  }, [scope]);

  // Change the state of one branch's tab. A send that answers after the
  // reader moved to another branch changes nothing.
  const change = useCallback(
    (owner: string, next: (tab: BranchTab) => Partial<BranchTab>) =>
      setStored((current) => {
        const base =
          current.scope === owner
            ? current
            : owner === shownScope.current
              ? cleanTab(owner)
              : undefined;
        return base ? { ...base, ...next(base) } : current;
      }),
    [],
  );

  const setText = useCallback(
    (place: FootPlace, next: string) =>
      change(scope, (tab) => ({
        texts: { ...tab.texts, [placeKey(place)]: next },
      })),
    [change, scope],
  );

  const choices = usePlaceChoices({ held, change, scope, models, events });
  const sends = useAgentSend({
    projectId,
    branchId,
    scope,
    held,
    change,
    choiceOf: choices.choiceOf,
    apply,
    onStarted,
    onSpent,
  });

  const texts = held.texts;
  return {
    choice: held.choice,
    select: useCallback(
      (key: string) =>
        change(scope, (tab) => ({ choice: { ...tab.choice, selected: key } })),
      [change, scope],
    ),
    openDraft: useCallback(
      () =>
        change(scope, () => ({ choice: { selected: draftKey, draft: true } })),
      [change, scope],
    ),
    closeDraft: useCallback(
      () =>
        change(scope, (tab) => ({
          choice: noChoice,
          choices: withoutChoice(tab.choices, draftKey),
        })),
      [change, scope],
    ),
    text: (place) => texts[placeKey(place)] ?? "",
    setText,
    models,
    ...choices,
    ...sends,
    again: held.again,
    sentKey: held.sentKey,
  };
}
