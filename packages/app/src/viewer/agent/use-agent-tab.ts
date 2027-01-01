import { useCallback, useState } from "react";

import type { AgentBranchCreated } from "../../data/agent-branches";
import { createAgentBranch } from "../../data/agent-branches";
import type {
  AgentFollowState,
  AgentFollowWrite,
} from "../../data/agent-follow-state";
import type { AgentSession } from "../../data/agent-sessions";
import {
  createAgentBranchSession,
  sendAgentSessionMessage,
} from "../../data/agent-sessions";
import type { Write } from "../../settings/write";

import { useBranchRetries } from "./kept-retries";
import { withAttachments, withContext } from "./message-context";
import type { SentMessage } from "./message-context";
import { defaultModelChoice } from "./model";
import type { ModelChoice } from "./model";
import type { TabChoice } from "./row-tabs";
import { placeKey } from "./state";
import type { FootPlace, Refusals, Spent } from "./state";
import { useBranchTab } from "./use-branch-tab";
import { useDraftFiles } from "./use-draft-files";
import type { ComposerFiles } from "./use-draft-files";
import type { MessageContextState } from "./use-message-context";
import { useTabWrite } from "./use-tab-write";

/**
 * The reader's own state of the Agent tab: the tab that they chose and the
 * draft tab, the text of each place's composer, the model choice, and the
 * one write that sends a message, starts a session from the draft tab or
 * starts Claude from the draft on a branch with no sessions.
 */
export interface AgentTabState {
  choice: TabChoice;
  select: (key: string) => void;
  /** Select a session that a send started, unless the reader chose a tab. */
  selectStarted: (sessionId: string) => void;
  openDraft: () => void;
  closeDraft: () => void;
  text: (place: FootPlace) => string;
  setText: (place: FootPlace, next: string) => void;
  /** The files of the place's message. */
  files: (place: FootPlace) => ComposerFiles;
  model: ModelChoice;
  setModel: (next: ModelChoice) => void;
  /** The one send of every place, whose refusals are in `refusals`. */
  send: Write;
  /** Send this place's text with its files. */
  sendFrom: (place: FootPlace) => void;
  /**
   * Send the messages that started a failed turn of the session again,
   * oldest first, in the one send, each after the answer to the one before.
   */
  sendAgain: (session: AgentSession, messages: readonly SentMessage[]) => void;
  /**
   * End the session's running retry after the message that is on its way, as a
   * Stop does, and forget the messages after it.
   */
  stopRetry: (sessionId: string) => void;
  /**
   * The messages of a failed turn that a retry of the session has still to
   * send, the first of them refused when a refusal stopped it, or nothing.
   * They stay until they went or met a refusal that no retry can pass, also
   * through a notice, a pause, a send from another place and a move to another
   * thread. While a retry runs, and until the whole log is read, it gives nothing.
   */
  rest: (session: AgentSession) => readonly SentMessage[] | undefined;
  /** The context that each send of the composer gives, and its chip. */
  context: MessageContextState;
  /** The refusal or failure of the last send of each place. */
  refusals: Refusals;
  /** Forget the refusal of each place whose message no login could run. */
  forgetNoLogin: () => void;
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
  /** A start from the draft on a branch with no sessions. */
  onStarted: (created: AgentBranchCreated) => void;
  /** Write a spent refusal's fact into the viewer's project read. */
  onSpent: (spent: Spent) => void;
  context: MessageContextState;
  /** What the tab shows, whose log says what of a retry went elsewhere. */
  follow?: AgentFollowState | undefined;
}): AgentTabState {
  const { projectId, branchId, apply, context } = input;
  const { onStarted } = input;
  const scope = JSON.stringify([projectId, input.branchName ?? null]);
  const { held, select, selectStarted, openDraft, closeDraft, setText } =
    useBranchTab(scope);
  const retries = useBranchRetries(scope, input.follow);
  const filesOf = useDraftFiles(projectId, scope);
  const [model, setModel] = useState(defaultModelChoice);
  const sends = useTabWrite(scope, input.onSpent);
  const { send, refusals, write, forget, forgetNoLogin } = sends;

  // Send messages to a session one at a time, oldest first: each waits for
  // the answer to the one before it, so the first starts a turn or waits,
  // and each later one steers that turn or waits with it. `sent` hears the
  // messages left after each one that Mokly took, and the sequence of its
  // event, and answers whether they go too. Each message and each start carries
  // the composer's model and effort, and its context.
  const toSession = useCallback(
    async (
      sessionId: string,
      bodies: readonly SentMessage[],
      sent?: (rest: readonly SentMessage[], sequence: number) => boolean,
    ) => {
      for (const [index, message] of bodies.entries()) {
        const { body, context: given, attachments = [] } = message;
        const event = await sendAgentSessionMessage(projectId, sessionId, {
          body,
          ...withContext(given),
          ...withAttachments(attachments.map((one) => one.attachmentId)),
          model: model.model,
          effort: model.effort,
        });
        apply({ kind: "message", sessionId, event });
        if (sent?.(bodies.slice(index + 1), event.sequence) === false) return;
      }
    },
    [projectId, model, apply],
  );

  const texts = held.texts;
  const { context: shown, sent: contextSent } = context;
  const sendFrom = useCallback(
    (place: FootPlace) => {
      const key = placeKey(place);
      const message = texts[key] ?? "";
      const files = filesOf(key);
      if (message.trim().length === 0 || files.held) return;
      forget(key);
      const { model: chosen, effort } = model;
      const sendWith = async (
        ids: readonly string[],
        taken: () => void,
        sameVisit: () => boolean,
      ) => {
        const given = { ...withContext(shown), ...withAttachments(ids) };
        if (place.kind === "session") {
          const attachments = ids.map((attachmentId) => ({ attachmentId }));
          await toSession(place.session.id, [
            { body: message, context: shown, attachments },
          ]);
        } else if (place.kind === "draft") {
          if (branchId === undefined) return;
          const session = await createAgentBranchSession(projectId, branchId, {
            message,
            ...given,
            model: chosen,
            effort,
          });
          apply({ kind: "session", session });
          if (sameVisit()) closeDraft();
          selectStarted(session.id);
        } else {
          const created = await createAgentBranch(projectId, {
            branch: place.branch,
            message,
            ...given,
            model: chosen,
            effort,
          });
          onStarted(created);
          if (sameVisit()) select(created.session.id);
        }
        taken();
        // The reader came back to an empty field, so the text there is new.
        if (sameVisit()) setText(key, "");
        files.sent();
        contextSent();
      };
      files.send((ids) =>
        write(
          key,
          (taken, sameVisit) => sendWith(ids, taken, sameVisit),
          refusals,
        ),
      );
    },
    [
      texts,
      filesOf,
      closeDraft,
      select,
      selectStarted,
      setText,
      model,
      write,
      refusals,
      forget,
      toSession,
      projectId,
      branchId,
      apply,
      onStarted,
      shown,
      contextSent,
    ],
  );

  // The messages of a failed turn go again as they went at its start, and
  // the field keeps the reader's own text. Each message that goes leaves the
  // rest, which a refusal keeps for the composer's Try again, so no message
  // goes twice. The retry goes on after the reader left the branch, and the rest
  // is there when they come back, because nothing else then shows the messages
  // that did not go.
  const sendAgain = useCallback(
    (session: AgentSession, messages: readonly SentMessage[]) => {
      // The log's Try again does not wait on the one send, so a press while
      // another send works sends nothing and leaves that send's state alone. An
      // earlier viewer's retry of this session can also still run.
      const key = placeKey({ kind: "session", session });
      const works =
        send.pending || filesOf(key).renewing || retries.runs(session.id);
      if (messages.length === 0 || works) return;
      write(
        key,
        (taken) =>
          retries.run(session.id, messages, (sent) =>
            toSession(session.id, messages, (rest, sequence) => {
              taken();
              return sent(rest, sequence);
            }),
          ),
        refusals,
      );
    },
    [retries, filesOf, send.pending, write, refusals, toSession],
  );

  return {
    choice: held.choice,
    select,
    selectStarted,
    openDraft,
    closeDraft,
    text: (place) => texts[placeKey(place)] ?? "",
    setText: useCallback(
      (place: FootPlace, next: string) => setText(placeKey(place), next),
      [setText],
    ),
    files: (place) => filesOf(placeKey(place)),
    model,
    setModel,
    send,
    sendFrom,
    sendAgain,
    stopRetry: retries.stop,
    rest: (session) => retries.rest(session.id),
    context,
    refusals,
    forgetNoLogin,
  };
}
