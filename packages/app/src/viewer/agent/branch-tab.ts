import type { SentMessage } from "./message-context";
import { noChoice } from "./row-tabs";
import type { TabChoice } from "./row-tabs";

/** The state of the tab that belongs to one branch, which a change resets. */
export interface BranchTab {
  /** The project and the branch that the state belongs to. */
  scope: string;
  choice: TabChoice;
  /** Whether the reader chose a tab, and not the answer to a start. */
  chosen: boolean;
  texts: Readonly<Record<string, string>>;
  /** The unsent rest of the last retry of each session, by the session's ID. */
  rests: Readonly<Record<string, readonly SentMessage[] | undefined>>;
}

export function cleanTab(scope: string): BranchTab {
  return {
    scope,
    choice: noChoice,
    chosen: false,
    texts: {},
    rests: {},
  };
}
