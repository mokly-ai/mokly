import type { SentMessage } from "./message-context";
import { noChoice } from "./row-tabs";
import type { TabChoice } from "./row-tabs";

/** The state of the tab that belongs to one branch, which a change resets. */
export interface BranchTab {
  /** The project and the branch that the state belongs to. */
  scope: string;
  choice: TabChoice;
  texts: Readonly<Record<string, string>>;
  sentKey: string | undefined;
  /** The last session that the draft tab started. */
  started: string | undefined;
  again: readonly SentMessage[] | undefined;
}

export function cleanTab(scope: string): BranchTab {
  return {
    scope,
    choice: noChoice,
    texts: {},
    sentKey: undefined,
    started: undefined,
    again: undefined,
  };
}
