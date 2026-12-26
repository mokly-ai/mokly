import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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

import { cleanTab } from "./branch-tab";
import type { BranchTab } from "./branch-tab";
import { withAttachments, withContext } from "./message-context";
import type { SentMessage } from "./message-context";
import { defaultModelChoice } from "./model";
import type { ModelChoice } from "./model";
import { forgetSettled, sendRefusal, useNotedSend } from "./refusals";
import { draftKey, noChoice } from "./row-tabs";
import type { TabChoice } from "./row-tabs";
import { placeKey } from "./state";
import type { FootPlace, PlacedRefusal, Spent } from "./state";
import { useDraftFiles } from "./use-draft-files";
import type { ComposerFiles } from "./use-draft-files";
import type { MessageContextState } from "./use-message-context";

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
  /** The files of the place's message. */
  files: (place: FootPlace) => ComposerFiles;
  model: ModelChoice;
  setModel: (next: ModelChoice) => void;
  /** The send of the place that the tab shows. */
  send: Write;
  /** Send this place's text with its files. */
  sendFrom: (place: FootPlace) => void;
  /**
   * Send the messages that started a failed turn of the session again,
   * oldest first, in the one send, each after the answer to the one before.
   */
  sendAgain: (session: AgentSession, messages: readonly SentMessage[]) => void;
  /**
   * The messages of a failed turn that a retry of the session has still to
   * send, the first of them refused when a refusal stopped it, or nothing.
   * They stay until they went or met a refusal that no retry can pass, also
   * through a notice, a pause and a send from another place.
   */
  rest: (session: AgentSession) => readonly SentMessage[] | undefined;
  /** The context that each send of the composer gives, and its chip. */
  context: MessageContextState;
  /** The refusal of the last send, with its place. */
  refusal: PlacedRefusal | undefined;
  /** The key of the place whose send the last refusal or failure belongs to. */
  sentKey: string | undefined;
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
  context: MessageContextState;
}): AgentTabState {
  const { projectId, branchId, apply, context } = input;
  const { onStarted } = input;
  const noted = useNotedSend(input.onSpent);
  const scope = JSON.stringify([projectId, input.branchName ?? null]);
  const [stored, setStored] = useState(() => cleanTab(scope));
  const held = stored.scope === scope ? stored : cleanTab(scope);
  const shownScope = useRef(scope);
  const filesOf = useDraftFiles(projectId, scope);
  const [model, setModel] = useState(defaultModelChoice);
  // Send refuses a blank message itself, so the write can always be sent.
  const send = useWrite(nothingToDo, alwaysSendable);
  // Every send and start of the tab runs here, so none leaves out the report
  // of its refusal.
  const { run } = send;
  const write = useCallback(
    (work: () => Promise<void>) => void run(() => noted(work())),
    [run, noted],
  );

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

  const setRest = useCallback(
    (key: string, rest: readonly SentMessage[] = []) =>
      change(scope, (tab) => ({
        rests: { ...tab.rests, [key]: rest.length > 0 ? rest : undefined },
      })),
    [change, scope],
  );

  const setText = useCallback(
    (place: FootPlace, next: string) =>
      change(scope, (tab) => ({
        texts: { ...tab.texts, [placeKey(place)]: next },
      })),
    [change, scope],
  );

  // Send messages to a session one at a time, oldest first: each waits for
  // the answer to the one before it, so the first starts a turn or waits,
  // and each later one steers that turn or waits with it. `sent` hears the
  // messages left after each one that went. Each message and each start
  // carries the composer's model and effort, and its context.
  const toSession = useCallback(
    async (
      sessionId: string,
      bodies: readonly SentMessage[],
      sent?: (rest: readonly SentMessage[]) => void,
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
        sent?.(bodies.slice(index + 1));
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
      change(scope, () => ({ sentKey: key }));
      const { model: chosen, effort } = model;
      const given = { ...withContext(shown), ...withAttachments(files.ids) };
      write(async () => {
        if (place.kind === "session") {
          const attachments = files.ids.map((attachmentId) => ({
            attachmentId,
          }));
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
          change(scope, () => ({
            choice: { selected: session.id, draft: false },
          }));
        } else {
          onStarted(
            await createAgentBranch(projectId, {
              ...(place.adopt
                ? { branch: place.branch }
                : { startBranch: place.branch }),
              message,
              ...given,
              model: chosen,
              effort,
            }),
          );
        }
        change(scope, (tab) => ({ texts: { ...tab.texts, [key]: "" } }));
        files.sent();
        contextSent();
      });
    },
    [
      texts,
      filesOf,
      change,
      scope,
      model,
      write,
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
  // goes twice.
  const sendAgain = useCallback(
    (session: AgentSession, messages: readonly SentMessage[]) => {
      // The log's Try again does not wait on the one send, so a press while
      // another send works sends nothing and leaves that send's state alone.
      if (messages.length === 0 || send.pending) return;
      const key = placeKey({ kind: "session", session });
      change(scope, () => ({ sentKey: key }));
      setRest(key, messages);
      write(() =>
        forgetSettled(
          toSession(session.id, messages, (rest) => setRest(key, rest)),
          () => setRest(key),
        ),
      );
    },
    [change, setRest, scope, send.pending, write, toSession],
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
    files: (place) => filesOf(placeKey(place)),
    model,
    setModel,
    send,
    sendFrom,
    sendAgain,
    rest: (session) => held.rests[session.id],
    context,
    refusal,
    sentKey,
  };
}
