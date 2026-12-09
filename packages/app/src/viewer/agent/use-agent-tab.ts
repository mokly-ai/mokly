import { useCallback, useMemo, useState } from "react";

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
import { sendRefusal } from "./refusals";
import { draftKey, placeKey } from "./state";
import type { FootPlace, PlacedRefusal, TabChoice } from "./state";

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

export function useAgentTab(input: {
  projectId: string;
  /** The branch read's ID, which a session from the draft tab needs. */
  branchId: string | undefined;
  apply: (write: AgentFollowWrite) => void;
  /** A start from a draft on a branch that Mokly did not make. */
  onStarted: (created: AgentBranchCreated) => void;
}): AgentTabState {
  const { projectId, branchId, apply } = input;
  const { onStarted } = input;
  const [choice, setChoice] = useState<TabChoice>({
    selected: undefined,
    draft: false,
  });
  const [texts, setTexts] = useState<Readonly<Record<string, string>>>({});
  const [model, setModel] = useState(defaultModelChoice);
  const [sentKey, setSentKey] = useState<string>();
  // Send refuses a blank message itself, so the write can always be sent.
  const send = useWrite(nothingToDo, alwaysSendable);

  const setText = useCallback((place: FootPlace, next: string) => {
    setTexts((held) => ({ ...held, [placeKey(place)]: next }));
  }, []);

  const sendFrom = useCallback(
    (place: FootPlace, again?: string) => {
      const key = placeKey(place);
      const message = again ?? texts[key] ?? "";
      if (message.trim().length === 0) return;
      setSentKey(key);
      // The API takes no model or effort in a send until the turns milestone
      // adds them, so the composer's choice stays in the composer for now.
      void send.run(async () => {
        if (place.kind === "session") {
          const event = await sendAgentSessionMessage(
            projectId,
            place.session.id,
            { body: message },
          );
          apply({ kind: "message", sessionId: place.session.id, event });
        } else if (place.kind === "draft") {
          if (branchId === undefined) return;
          const session = await createAgentBranchSession(projectId, branchId, {
            message,
          });
          apply({ kind: "session", session });
          setChoice({ selected: session.id, draft: false });
        } else {
          onStarted(
            await createAgentBranch(projectId, {
              startBranch: place.branch,
              message,
            }),
          );
        }
        if (again === undefined) setTexts((held) => ({ ...held, [key]: "" }));
      });
    },
    [texts, send, projectId, branchId, apply, onStarted],
  );

  const refusal = useMemo(() => {
    const refused = send.error && sendRefusal(send.error);
    return refused && sentKey !== undefined
      ? { key: sentKey, refusal: refused }
      : undefined;
  }, [send.error, sentKey]);

  return {
    choice,
    select: useCallback(
      (key: string) => setChoice((held) => ({ ...held, selected: key })),
      [],
    ),
    openDraft: useCallback(
      () => setChoice({ selected: draftKey, draft: true }),
      [],
    ),
    closeDraft: useCallback(
      () => setChoice({ selected: undefined, draft: false }),
      [],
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
