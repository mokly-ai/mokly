import { useCallback, useMemo, useState } from "react";

import type { AgentBranchCreated } from "../../data/agent-branches";
import {
  createAgentBranch,
  listStartBranches,
  suggestAgentBranchName,
} from "../../data/agent-branches";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";
import type { Write } from "../../settings/write";
import { defaultModelChoice } from "../agent/model";
import type { ModelChoice } from "../agent/model";
import { sendRefusal } from "../agent/refusals";
import type { SendRefusal } from "../agent/state";

import { startBranch, startRows } from "./start-from";
import type { StartBranch, StartRow } from "./start-from";

/** One read of the start branches, and the time at which it answered. */
interface BranchesRead {
  branches: readonly StartBranch[];
  now: number;
}

/**
 * The New branch dialog's own state: the first message, the model choice, the
 * branch that the reader picks in the Start from list and its search, the
 * proposed name of the new branch, and the one write that starts the branch.
 */
export interface NewBranchState {
  message: string;
  setMessage: (next: string) => void;
  model: ModelChoice;
  setModel: (next: ModelChoice) => void;
  /** The branch that Create starts from, once a read names it. */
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
}

/** Read the start branches for one search, with the time of the answer. */
function readBranches(projectId: string, query: string) {
  const search = query.trim();
  return () =>
    listStartBranches(projectId, search === "" ? undefined : { search }).then(
      (page): BranchesRead => ({ branches: page.items, now: Date.now() }),
    );
}

export function useNewBranch(input: {
  projectId: string;
  /** The branch of the repository that the bar names, if any. */
  shown: string | undefined;
  /** Show the new branch, with the Agent tab current. */
  onStarted: (created: AgentBranchCreated) => void;
}): NewBranchState {
  const { projectId, shown, onStarted } = input;
  const [message, setMessage] = useState("");
  const [model, setModel] = useState(defaultModelChoice);
  const [picked, setPicked] = useState<string>();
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
  const read = search === "" ? all : searched;
  const rows = useMemo((): Resource<readonly StartRow[]> => {
    const state = read.state;
    if (state.status !== "ready") return state;
    return {
      status: "ready",
      value: startRows({ shown, query: search, ...state.value }),
    };
  }, [read.state, shown, search]);
  const defaultBranch =
    all.state.status === "ready"
      ? all.state.value.branches.find((branch) => branch.default)?.name
      : undefined;
  const start = startBranch({ picked, shown, defaultBranch });

  // Create refuses a blank message and a start branch that no read names
  // through its own disabled state, so the write can always be sent.
  const create = useWrite(nothingToDo, alwaysSendable);
  const proposed = name.state.status === "ready" ? name.state.value : undefined;
  const send = useCallback(() => {
    if (start === undefined || message.trim() === "") return;
    void create.run(async () =>
      onStarted(
        await createAgentBranch(projectId, {
          startBranch: start,
          message,
          ...(proposed === undefined ? {} : { name: proposed }),
        }),
      ),
    );
  }, [create, onStarted, projectId, start, message, proposed]);

  return {
    message,
    setMessage,
    model,
    setModel,
    start,
    pick: setPicked,
    query,
    setQuery,
    rows,
    reloadRows: read.reload,
    name: name.state,
    create,
    send,
    refusal: create.error && sendRefusal(create.error),
  };
}
