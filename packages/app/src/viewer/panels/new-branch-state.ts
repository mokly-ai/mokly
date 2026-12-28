import { useCallback, useMemo, useState } from "react";

import type { AgentBranchCreated } from "../../data/agent-branches";
import {
  createAgentBranch,
  listStartBranches,
} from "../../data/agent-branches";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";
import type { DraftFile } from "../agent/draft-files";
import { withAttachments, withContext } from "../agent/message-context";
import { defaultModelChoice } from "../agent/model";
import type { ModelChoice } from "../agent/model";
import { sendRefusal, useNotedSend } from "../agent/refusals";
import type { SendRefusal, Spent } from "../agent/state";
import { useDraftFiles } from "../agent/use-draft-files";
import type { ComposerFiles } from "../agent/use-draft-files";
import type { MessageContextState } from "../agent/use-message-context";

import { searchPage, startBranch, startRows } from "./start-from";
import type { StartPage, StartRow } from "./start-from";
import { useStartFrom } from "./use-start-from";

/** One read of the start branches, and the time at which it answered. */
interface BranchesRead {
  page: StartPage;
  now: number;
}

/**
 * What the dialog keeps for its next opening when a notice's way on closes
 * it: the first message with its files, the model choice and the branch that
 * the reader picked in the Start from list, if any.
 */
export interface NewBranchDraft {
  message: string;
  files: readonly DraftFile[];
  model: ModelChoice;
  picked: string | undefined;
}

/**
 * The New branch dialog's own state: the first message, the model choice, the
 * branch that the reader picks in the Start from list and its search, and the
 * one write that starts the branch.
 */
export interface NewBranchState {
  message: string;
  setMessage: (next: string) => void;
  /** The files of the first message, which hold Create until each uploaded. */
  files: ComposerFiles;
  model: ModelChoice;
  setModel: (next: ModelChoice) => void;
  /** The branch that Create starts from, once the reads name it. */
  start: string | undefined;
  pick: (name: string) => void;
  query: string;
  setQuery: (next: string) => void;
  /** The rows of the Start from list for the search. */
  rows: Resource<readonly StartRow[]>;
  reloadRows: () => void;
  create: Write;
  send: () => void;
  /** A refusal of the start that the dialog answers in its own way. */
  refusal: SendRefusal | undefined;
  /** What a notice's way on keeps for the next opening. */
  draft: NewBranchDraft;
  /** The context of the stage under the dialog, which Create gives. */
  context: MessageContextState;
}

/** Read the start branches for one search, with the time of the answer. */
function readBranches(projectId: string, query: string) {
  const search = query.trim();
  return () =>
    (search === ""
      ? listStartBranches(projectId)
      : searchPage(listStartBranches(projectId, { search }))
    ).then((page): BranchesRead => ({ page, now: Date.now() }));
}

export function useNewBranch(input: {
  projectId: string;
  /** The branch that the bar names, if any. */
  named: string | undefined;
  /** Show the new branch, with the Agent tab current. */
  onStarted: (created: AgentBranchCreated) => void;
  /** Write a spent refusal's fact into the viewer's project read. */
  onSpent: (spent: Spent) => void;
  /** What a notice's way on kept for this opening, if anything. */
  kept: NewBranchDraft | undefined;
  context: MessageContextState;
}): NewBranchState {
  const { projectId, named, onStarted, kept, context } = input;
  const noted = useNotedSend(input.onSpent);
  const { context: given, sent } = context;
  // The dialog mounts when it opens, so a kept draft fills it once.
  const [message, setMessage] = useState(kept?.message ?? "");
  const [model, setModel] = useState(kept?.model ?? defaultModelChoice);
  const [picked, setPicked] = useState(kept?.picked);
  const files = useDraftFiles(projectId, "new-branch", kept?.files)("");
  const [query, setQuery] = useState("");
  const search = query.trim();
  const all = useResource(
    readBranches(projectId, ""),
    "start-branches:" + projectId,
  );
  const searched = useResource(
    readBranches(projectId, search),
    "start-branches:" + projectId + ":" + search,
    search !== "",
  );
  const first = useMemo(
    (): Resource<StartPage> =>
      all.state.status === "ready"
        ? { status: "ready", value: all.state.value.page }
        : all.state,
    [all.state],
  );
  const from = useStartFrom({
    projectId,
    named,
    first,
    reloadFirst: all.reload,
  });
  const resolved = from.state.status === "ready" ? from.state.value : undefined;
  const shown = resolved?.shown;
  const read = search === "" ? all : searched;
  const rows = useMemo((): Resource<readonly StartRow[]> => {
    const state = read.state;
    if (state.status !== "ready") return state;
    if (from.state.status !== "ready") return from.state;
    const { page, now } = state.value;
    return {
      status: "ready",
      value: startRows({ shown, query: search, branches: page.items, now }),
    };
  }, [read.state, from.state, shown, search]);
  const start = startBranch({
    picked,
    shown,
    defaultBranch: resolved?.defaultBranch,
  });

  // Create refuses a blank message and a start branch that no read names
  // through its own disabled state, so the write can always be sent.
  const create = useWrite(nothingToDo, alwaysSendable);
  const send = useCallback(() => {
    if (start === undefined || message.trim() === "" || files.held) return;
    void create.run(async () => {
      const created = await noted(
        createAgentBranch(projectId, {
          startBranch: start,
          message,
          // The first message carries the stage's context, its files, and
          // the composer's model and effort.
          ...withContext(given),
          ...withAttachments(files.ids),
          model: model.model,
          effort: model.effort,
        }),
      );
      sent();
      onStarted(created);
    });
  }, [
    create,
    onStarted,
    noted,
    projectId,
    start,
    message,
    files,
    model,
    given,
    sent,
  ]);

  return {
    message,
    setMessage,
    files,
    model,
    setModel,
    start,
    pick: setPicked,
    query,
    setQuery,
    rows,
    reloadRows: from.state.status === "error" ? from.reload : read.reload,
    create,
    send,
    refusal: create.error && sendRefusal(create.error),
    draft: { message, files: files.files, model, picked },
    context,
  };
}
