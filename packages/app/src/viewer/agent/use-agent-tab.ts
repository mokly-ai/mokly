import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { AgentBranchCreated } from "../../data/agent-branches";
import { createAgentBranch } from "../../data/agent-branches";
import type { AgentFollowWrite } from "../../data/agent-follow-state";
import {
  createAgentBranchSession,
  sendAgentSessionMessage,
} from "../../data/agent-sessions";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

import { defaultModelChoice } from "./model";
import type { ModelChoice } from "./model";
import { noteSpent, sendRefusal } from "./refusals";
import { draftKey, noChoice } from "./row-tabs";
import type { TabChoice } from "./row-tabs";
import { placeKey } from "./state";
import type { FootPlace, PlacedRefusal, Spent } from "./state";

/**
 * The reader's own state of the Agent tab: the tab that they chose and the
 * draft tab, the text of each place's composer, the model choice, and the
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
  model: ModelChoice;
  setModel: (next: ModelChoice) => void;
  /** The send of the place that the tab shows. */
  send: Write;
  /** Send this place's text, or `again`, a failed turn's message. */
  sendFrom: (place: FootPlace, again?: string) => void;
  /** The refusal of the last send, with its place. */
  refusal: PlacedRefusal | undefined;
  /** The key of the place whose send the last refusal or failure belongs to. */
  sentKey: string | undefined;
}

/** The state of the tab that belongs to one branch, which a change resets. */
interface BranchTab {
  /** The project and the branch that the state belongs to. */
  scope: string;
  choice: TabChoice;
  texts: Readonly<Record<string, string>>;
  sentKey: string | undefined;
}

function cleanTab(scope: string): BranchTab {
  return {
    scope,
    choice: noChoice,
    texts: {},
    sentKey: undefined,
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
}): AgentTabState {
  const { projectId, branchId, apply } = input;
  const { onStarted, onSpent } = input;
  const scope = JSON.stringify([projectId, input.branchName ?? null]);
  const [stored, setStored] = useState(() => cleanTab(scope));
  const held = stored.scope === scope ? stored : cleanTab(scope);
  const shownScope = useRef(scope);
  const [model, setModel] = useState(defaultModelChoice);
  // Send refuses a blank message itself, so the write can always be sent.
  const send = useWrite(nothingToDo, alwaysSendable);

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

  const texts = held.texts;
  const sendFrom = useCallback(
    (place: FootPlace, again?: string) => {
      const key = placeKey(place);
      const message = again ?? texts[key] ?? "";
      if (message.trim().length === 0) return;
      change(scope, () => ({ sentKey: key }));
      // Each message and each start carries the composer's model and effort.
      const { model: chosen, effort } = model;
      void send.run(async () => {
        if (place.kind === "session") {
          const event = await noteSpent(
            sendAgentSessionMessage(projectId, place.session.id, {
              body: message,
              model: chosen,
              effort,
            }),
            onSpent,
          );
          apply({ kind: "message", sessionId: place.session.id, event });
        } else if (place.kind === "draft") {
          if (branchId === undefined) return;
          const session = await noteSpent(
            createAgentBranchSession(projectId, branchId, {
              message,
              model: chosen,
              effort,
            }),
            onSpent,
          );
          apply({ kind: "session", session });
          change(scope, () => ({
            choice: { selected: session.id, draft: false },
          }));
        } else {
          onStarted(
            await noteSpent(
              createAgentBranch(projectId, {
                startBranch: place.branch,
                message,
                model: chosen,
                effort,
              }),
              onSpent,
            ),
          );
        }
        if (again === undefined)
          change(scope, (tab) => ({ texts: { ...tab.texts, [key]: "" } }));
      });
    },
    [
      texts,
      change,
      scope,
      model,
      send,
      projectId,
      branchId,
      apply,
      onStarted,
      onSpent,
    ],
  );

  const sentKey = held.sentKey;
  const refusal = useMemo(() => {
    const refused = send.error && sendRefusal(send.error);
    return refused && sentKey !== undefined
      ? { key: sentKey, refusal: refused }
      : undefined;
  }, [send.error, sentKey]);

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
      () => change(scope, () => ({ choice: noChoice })),
      [change, scope],
    ),
    text: (place) => texts[placeKey(place)] ?? "",
    setText,
    model,
    setModel,
    send,
    sendFrom,
    refusal,
    sentKey,
  };
}
