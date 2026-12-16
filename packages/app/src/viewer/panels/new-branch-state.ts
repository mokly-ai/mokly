import { useCallback, useMemo, useRef, useState } from "react";

import type { AgentBranchCreated } from "../../data/agent-branches";
import {
  createAgentBranch,
  listStartBranches,
  suggestAgentBranchName,
} from "../../data/agent-branches";
import type { SessionAgent } from "../../data/agent-sessions";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";
import { defaultChoiceOf } from "../agent/model";
import type { ModelChoice } from "../agent/model";
import { noteSpent, sendRefusal } from "../agent/refusals";
import type { SendRefusal, Spent } from "../agent/state";
import { choiceAgent } from "../agent/tab-choices";
import type { ModelSource } from "../agent/use-agent-models";

import { startBranch, startRows } from "./start-from";
import type { StartPage, StartRow } from "./start-from";
import { useStartFrom } from "./use-start-from";

/**
 * What one start sends: its model choice, or none without the model list,
 * and the agent that the dialog named for it. A pick while the start works
 * changes neither, so a refusal names the agent of the start that it
 * refused.
 */
interface StartSubmission {
  choice: ModelChoice | undefined;
  agent: SessionAgent;
}

/** One read of the start branches, and the time at which it answered. */
interface BranchesRead {
  page: StartPage;
  now: number;
}

/**
 * What the dialog keeps for its next opening when a notice's way on closes
 * it: the first message, the model choice and the branch that the reader
 * picked in the Start from list, if any.
 */
export interface NewBranchDraft {
  message: string;
  /** The choice that the reader picked, if any. */
  model: ModelChoice | undefined;
  picked: string | undefined;
}

/**
 * The New branch dialog's own state: the first message, the model choice, the
 * branch that the reader picks in the Start from list and its search, the
 * proposed name of the new branch, and the one write that starts the branch.
 */
export interface NewBranchState {
  message: string;
  setMessage: (next: string) => void;
  /** The dialog's choice, once the model list is read. */
  model: ModelChoice | undefined;
  setModel: (next: ModelChoice) => void;
  /** The agent of the dialog's choice, which its field names. */
  agent: SessionAgent;
  /**
   * The agent of the last start, which a refusal of it names, such as the
   * no-login notice; before a start, the dialog's agent.
   */
  sentAgent: SessionAgent;
  /** The branch that Create starts from, once the reads name it. */
  start: string | undefined;
  pick: (name: string) => void;
  query: string;
  setQuery: (next: string) => void;
  /** The rows of the Start from list for the search. */
  rows: Resource<readonly StartRow[]>;
  reloadRows: () => void;
  /** The proposed name, read when the dialog opens. */
  name: Resource<string>;
  create: Write;
  send: () => void;
  /** A refusal of the start that the dialog answers in its own way. */
  refusal: SendRefusal | undefined;
  /** What a notice's way on keeps for the next opening. */
  draft: NewBranchDraft;
}

/** Read the start branches for one search, with the time of the answer. */
function readBranches(projectId: string, query: string) {
  const search = query.trim();
  return () =>
    listStartBranches(projectId, search === "" ? undefined : { search }).then(
      (page): BranchesRead => ({ page, now: Date.now() }),
    );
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
  models: ModelSource;
}): NewBranchState {
  const { projectId, named, onStarted, onSpent, kept } = input;
  const list = input.models.list;
  // The dialog mounts when it opens, so a kept draft fills it once.
  const [message, setMessage] = useState(kept?.message ?? "");
  const [chosen, setChosen] = useState(kept?.model);
  // The dialog starts at the default choice, as a draft does.
  const model =
    chosen ??
    (list.status === "ready" ? defaultChoiceOf(list.value) : undefined);
  const agent = choiceAgent(list, { kind: "draft" }, model);
  // The last start's choice and agent, and whether the reader picked again
  // while it worked.
  const [sent, setSent] = useState<StartSubmission>();
  const pickedSince = useRef(false);
  const setModel = useCallback((next: ModelChoice) => {
    pickedSince.current = true;
    setChosen(next);
  }, []);
  const [picked, setPicked] = useState(kept?.picked);
  const [query, setQuery] = useState("");
  const search = query.trim();
  // The dialog mounts when it opens, so each opening reads a new name.
  const name = useResource(
    () => suggestAgentBranchName(projectId).then((answer) => answer.name),
    "new-branch-name:" + projectId,
  );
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
  const proposed = name.state.status === "ready" ? name.state.value : undefined;
  const send = useCallback(() => {
    if (start === undefined || message.trim() === "") return;
    // The start owns the choice that it sends.
    const submission: StartSubmission = { choice: model, agent };
    setSent(submission);
    pickedSince.current = false;
    void create.run(async () => {
      try {
        onStarted(
          await noteSpent(
            createAgentBranch(projectId, {
              startBranch: start,
              message,
              // The first message carries the composer's model and effort,
              // or neither without the model list: the default choice then.
              ...submission.choice,
              ...(proposed === undefined ? {} : { name: proposed }),
            }),
            onSpent,
          ),
        );
      } catch (caught) {
        // A refused start puts back the choice that it sent, unless the
        // reader picked another while it worked.
        if (!pickedSince.current && submission.choice !== undefined)
          setChosen(submission.choice);
        throw caught;
      }
    });
  }, [
    create,
    onStarted,
    onSpent,
    projectId,
    start,
    message,
    model,
    agent,
    proposed,
  ]);

  return {
    message,
    setMessage,
    model,
    setModel,
    agent,
    sentAgent: sent?.agent ?? agent,
    start,
    pick: setPicked,
    query,
    setQuery,
    rows,
    reloadRows: from.state.status === "error" ? from.reload : read.reload,
    name: name.state,
    create,
    send,
    refusal: create.error && sendRefusal(create.error),
    draft: { message, model: chosen, picked },
  };
}
