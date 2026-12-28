import { OptionsList } from "../../../entries/forms/options-list.mockup";
import { branches } from "../../../fixtures/publications";
import {
  mainBranchName,
  newThreadPath,
  threadCopy,
} from "../../../fixtures/threads";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

/**
 * The start branch in the foot of the New thread box, and the list of the
 * project's branches that it opens.
 */

const copy = threadCopy.box;

/** The drawing of the open list of start branches. */
const startFromPath = newThreadPath + "/start-from";

/**
 * The list of start branches: closed, open on the branches, or open while a
 * search reads them or after that read failed.
 */
export type StartList = "closed" | "open" | "reading" | "failed";

/** The rows of the open list, or its read, or that read's failure. */
function StartRows({ list }: { list: Exclude<StartList, "closed"> }) {
  const shared = {
    label: copy.startFrom,
    search: threadCopy.searchBranches,
    anchored: true,
  };
  switch (list) {
    case "open":
      return (
        <OptionsList
          moklyInstance="new-thread-start-from"
          {...shared}
          selected="main"
          options={branches
            .slice(0, 5)
            .map(({ id, name }) => ({ id, label: name }))}
        />
      );
    case "reading":
      return (
        <OptionsList
          moklyInstance="new-thread-start-from"
          {...shared}
          query="sydney"
          selected=""
          options={[]}
          waiting={threadCopy.readingBranches}
        />
      );
    case "failed":
      return (
        <OptionsList
          moklyInstance="new-thread-start-from"
          {...shared}
          selected=""
          options={[{ id: "retry", label: threadCopy.retry }]}
          header={threadCopy.branchesFailed}
          active="retry"
        />
      );
  }
}

/** The start branch, and the list of the project's branches it opens. */
export function StartFrom({ list }: { list: StartList }) {
  return (
    <span className="fo-new-thread-start">
      <Action
        instance="new-thread-start"
        label={copy.start(mainBranchName)}
        tone="quiet"
        size="sm"
        singleLine
        to={list === "closed" ? startFromPath : newThreadPath}
        content={
          <span className="fo-new-thread-from">
            {copy.from} <b>{mainBranchName}</b>
            <AgentGlyph name="chevron" size={12} />
          </span>
        }
      />
      {list !== "closed" && (
        <span className="fo-new-thread-list">
          <StartRows list={list} />
        </span>
      )}
    </span>
  );
}
