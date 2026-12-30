import { useCallback, useState } from "react";

import type { ApiError } from "../../api/errors";
import { createThread } from "../../data/threads";
import type { CreatedThread } from "../../data/threads";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";
import type { DraftFile } from "../agent/draft-files";
import { withAttachments, withContext } from "../agent/message-context";
import { defaultModelChoice } from "../agent/model";
import type { ModelChoice } from "../agent/model";
import { sendRefusal, useNotedSend } from "../agent/refusals";
import type { SendRefusal, Spent } from "../agent/state";
import { useDraftFiles, writeWith } from "../agent/use-draft-files";
import type { ComposerFiles } from "../agent/use-draft-files";
import type { MessageContextState } from "../agent/use-message-context";

/**
 * What the box keeps for its next opening when a notice's way on closes it:
 * the title, the message with its files, the model choice and the start
 * branch that the reader picked, if any.
 */
export interface NewThreadDraft {
  title: string;
  message: string;
  files: readonly DraftFile[];
  model: ModelChoice;
  picked: string | undefined;
}

/** The New thread box's own state, and the one write that makes the thread. */
export interface NewThreadState {
  title: string;
  setTitle: (next: string) => void;
  message: string;
  setMessage: (next: string) => void;
  /** The files of the message, which hold Create thread until each uploaded. */
  files: ComposerFiles;
  model: ModelChoice;
  setModel: (next: ModelChoice) => void;
  /** The branch that the new branch starts from. */
  start: string;
  pick: (name: string) => void;
  create: Write;
  /** Make the thread, with the message, or with the title alone. */
  send: (withMessage: boolean) => void;
  /** A refusal of the message that the box answers in its own way. */
  refusal: SendRefusal | undefined;
  /** Every other refusal, which stands over the message. */
  failure: ApiError | undefined;
  /** What a notice's way on keeps for the next opening. */
  draft: NewThreadDraft;
  /** The context of the stage under the box, which goes with a message. */
  context: MessageContextState;
}

/**
 * Whether Create thread refuses the press: while both fields are blank, while
 * a file holds the message, and while files or a pause have no message to go
 * with. `withMessage` says whether the box takes a message now.
 */
export function refusesCreate(input: {
  title: string;
  message: string;
  files: Pick<ComposerFiles, "files" | "held">;
  withMessage: boolean;
  paused: boolean;
}): boolean {
  const titled = input.title.trim() !== "";
  if (!input.withMessage) return !titled;
  const said = input.message.trim() !== "";
  if (input.files.held || (input.files.files.length > 0 && !said)) return true;
  return said ? input.paused : !titled;
}

export function useNewThread(input: {
  projectId: string;
  defaultBranch: string;
  onCreated: (created: CreatedThread) => void;
  /** Write a spent refusal's fact into the viewer's project read. */
  onSpent: (spent: Spent) => void;
  /** What a notice's way on kept for this opening, if anything. */
  kept: NewThreadDraft | undefined;
  context: MessageContextState;
}): NewThreadState {
  const { projectId, defaultBranch, onCreated, kept, context } = input;
  const noted = useNotedSend(input.onSpent);
  const { context: given, sent } = context;
  // The box mounts when it opens, so a kept draft fills it once.
  const [title, setTitle] = useState(kept?.title ?? "");
  const [message, setMessage] = useState(kept?.message ?? "");
  const [model, setModel] = useState(kept?.model ?? defaultModelChoice);
  const [picked, setPicked] = useState(kept?.picked);
  const files = useDraftFiles(projectId, "new-thread", kept?.files)("");
  // Create thread refuses blank fields through its own disabled state, so the
  // write can always be sent.
  const create = useWrite(nothingToDo, alwaysSendable);
  const send = useCallback(
    (withMessage: boolean) => {
      const says = withMessage && message.trim() !== "";
      const make = (ids: readonly string[]) => {
        void create.run(async () => {
          const created = await noted(
            createThread(projectId, {
              ...(title.trim() === "" ? {} : { title: title.trim() }),
              ...(picked === undefined ? {} : { startBranch: picked }),
              ...(says
                ? {
                    message,
                    ...withContext(given),
                    ...withAttachments(ids),
                    model: model.model,
                    effort: model.effort,
                  }
                : {}),
            }),
          );
          if (says) sent();
          onCreated(created);
        });
        return true;
      };
      create.clearError();
      if (says) files.send(make);
      else make([]);
    },
    [
      create,
      onCreated,
      noted,
      projectId,
      title,
      picked,
      message,
      files,
      model,
      given,
      sent,
    ],
  );
  const refusal = create.error && sendRefusal(create.error);
  return {
    title,
    setTitle,
    message,
    setMessage,
    files,
    model,
    setModel,
    start: picked ?? defaultBranch,
    pick: setPicked,
    create: writeWith(create, files),
    send,
    refusal,
    failure: refusal ? undefined : create.error,
    draft: { title, message, files: files.files, model, picked },
    context,
  };
}
