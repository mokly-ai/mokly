import { useCallback, useMemo } from "react";

import type { AgentBranchCreated } from "../../data/agent-branches";
import { createAgentBranch } from "../../data/agent-branches";
import type { AgentFollowWrite } from "../../data/agent-follow-state";
import type { AgentSession } from "../../data/agent-sessions";
import {
  createAgentBranchSession,
  sendAgentSessionMessage,
} from "../../data/agent-sessions";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";

import type { ModelChoice } from "./model";
import { noteSpent, sendRefusal } from "./refusals";
import {
  delivered,
  refused,
  settled,
  started,
  submitted,
} from "./send-submission";
import type { SendStep, Submission } from "./send-submission";
import { placeKey } from "./state";
import type { FootPlace, PlacedRefusal, Spent } from "./state";
import type { BranchTab } from "./use-agent-tab";

/**
 * The one send of the Agent tab: a message to a session, a start of a session
 * from the draft tab, a start of an agent branch from the draft on a branch
 * that Mokly did not make, and the messages of a failed turn again. Each send
 * of a place's text owns a `Submission`, out of the place's composer.
 */
export interface AgentSend {
  send: Write;
  sendFrom: (place: FootPlace) => void;
  sendAgain: (session: AgentSession, messages: readonly string[]) => void;
  refusal: PlacedRefusal | undefined;
}

export function useAgentSend(input: {
  projectId: string;
  branchId: string | undefined;
  scope: string;
  held: BranchTab;
  change: (owner: string, next: SendStep) => void;
  choiceOf: (place: FootPlace) => ModelChoice | undefined;
  apply: (write: AgentFollowWrite) => void;
  onStarted: (created: AgentBranchCreated) => void;
  onSpent: (spent: Spent) => void;
}): AgentSend {
  const { projectId, branchId, scope, held, change, choiceOf } = input;
  const { apply, onStarted, onSpent } = input;
  // Send refuses a blank message itself, so the write can always be sent.
  const send = useWrite(nothingToDo, alwaysSendable);

  // Send messages to a session one at a time, oldest first: each waits for
  // the answer to the one before it, so the first starts a turn or waits,
  // and each later one steers that turn or waits with it. `sent` hears the
  // messages left after each one that went. Each message and each start
  // carries the place's model and effort, or neither without the model
  // list, so the API runs the default of the session's agent.
  const toSession = useCallback(
    async (
      sessionId: string,
      bodies: readonly string[],
      chosen: ModelChoice | undefined,
      sent?: (rest: readonly string[]) => void,
    ) => {
      for (const [index, body] of bodies.entries()) {
        const event = await noteSpent(
          sendAgentSessionMessage(projectId, sessionId, {
            body,
            ...chosen,
          }),
          onSpent,
        );
        apply({ kind: "message", sessionId, event });
        sent?.(bodies.slice(index + 1));
      }
    },
    [projectId, onSpent, apply],
  );

  // Send one place's submission, and answer with the step that its success
  // makes in the tab's state.
  const deliver = useCallback(
    async (place: FootPlace, submission: Submission): Promise<SendStep> => {
      const { text: message, choice } = submission;
      if (place.kind === "session") {
        await toSession(place.session.id, [message], choice);
        return delivered(submission);
      }
      if (place.kind === "draft") {
        // `sendFrom` sends no draft before the branch read gives its ID.
        if (branchId === undefined) return refused(submission);
        const session = await noteSpent(
          createAgentBranchSession(projectId, branchId, {
            message,
            ...choice,
          }),
          onSpent,
        );
        apply({ kind: "session", session });
        return started(session.id);
      }
      onStarted(
        await noteSpent(
          createAgentBranch(projectId, {
            startBranch: place.branch,
            message,
            ...choice,
          }),
          onSpent,
        ),
      );
      return settled;
    },
    [toSession, projectId, branchId, onSpent, apply, onStarted],
  );

  const texts = held.texts;
  const sendFrom = useCallback(
    (place: FootPlace) => {
      const key = placeKey(place);
      const text = texts[key] ?? "";
      if (text.trim().length === 0) return;
      // A draft starts its session on the branch that the read found.
      if (place.kind === "draft" && branchId === undefined) return;
      const submission: Submission = { key, text, choice: choiceOf(place) };
      // The text leaves the composer only once the write runs, so a second
      // press, which sends nothing, takes nothing.
      void send.run(async () => {
        change(scope, submitted(submission));
        let step: SendStep;
        try {
          step = await deliver(place, submission);
        } catch (caught) {
          change(scope, refused(submission));
          throw caught;
        }
        change(scope, step);
      });
    },
    [texts, branchId, choiceOf, send, change, scope, deliver],
  );

  // The messages of a failed turn go again as they went at its start, and
  // the field keeps the reader's own text. Each message that goes leaves the
  // rest, which a refusal keeps for the composer's Try again, so no message
  // goes twice.
  const sendAgain = useCallback(
    (session: AgentSession, messages: readonly string[]) => {
      // The log's Try again does not wait on the one send, so a press while
      // another send works sends nothing and leaves that send's state alone.
      if (messages.length === 0 || send.pending) return;
      const key = placeKey({ kind: "session", session });
      change(scope, () => ({ sentKey: key, again: messages }));
      const chosen = choiceOf({ kind: "session", session });
      void send.run(() =>
        toSession(session.id, messages, chosen, (rest) =>
          change(scope, () => ({ again: rest.length > 0 ? rest : undefined })),
        ),
      );
    },
    [change, scope, send, toSession, choiceOf],
  );

  const sentKey = held.sentKey;
  const refusal = useMemo(() => {
    const answered = send.error && sendRefusal(send.error);
    return answered && sentKey !== undefined
      ? { key: sentKey, refusal: answered }
      : undefined;
  }, [send.error, sentKey]);

  return { send, sendFrom, sendAgain, refusal };
}
