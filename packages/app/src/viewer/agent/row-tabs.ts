import type { AgentSession } from "../../data/agent-sessions";

/**
 * The rules of the Agent tab's row: which tabs it holds, which one shows,
 * and whether the shown one draws its ×. They read the sessions of the
 * branch, the reader's choice and whether the reader can start a session,
 * and they hold no state of their own.
 */

/** The key of the draft tab of the row's +. */
export const draftKey = "draft";

/** One tab of the row: a session's, or the draft's. */
export type RowTab =
  { key: string; session: AgentSession } | { key: typeof draftKey };

/** What the reader has asked for in the tab. */
export interface TabChoice {
  /** The tab that the reader chose, or nothing for the rule's choice. */
  selected: string | undefined;
  /** Whether the reader opened the draft tab of the row's +. */
  draft: boolean;
}

/**
 * The choice of a reader who has chosen nothing, which the draft's close
 * also leaves: the rule's tab, and no draft.
 */
export const noChoice: Readonly<TabChoice> = {
  selected: undefined,
  draft: false,
};

/**
 * The tabs of the row: one for each session that the reader has not hidden,
 * oldest first, then the draft. A reader who can start gets the draft also
 * when every session is hidden, so the tab always holds a way to start.
 */
export function rowTabs(
  sessions: readonly AgentSession[],
  choice: TabChoice,
  canStart: boolean,
): RowTab[] {
  const shown: RowTab[] = sessions
    .filter((session) => !session.hidden)
    .reverse()
    .map((session) => ({ key: session.id, session }));
  const draft = canStart && (choice.draft || shown.length === 0);
  return draft ? [...shown, { key: draftKey }] : shown;
}

/**
 * The tab that shows: the reader's choice while the row holds it, else the
 * newest session's tab, else the draft.
 */
export function currentTab(
  tabs: readonly RowTab[],
  selected: string | undefined,
): RowTab | undefined {
  const chosen = tabs.find((tab) => tab.key === selected);
  if (chosen) return chosen;
  const sessions = tabs.filter((tab) => "session" in tab);
  return sessions.at(-1) ?? tabs.at(-1);
}

/** The keys of a row's tabs in their order, as one comparable value. */
function rowKeys(tabs: readonly RowTab[]): string {
  return JSON.stringify(tabs.map((tab) => tab.key));
}

/**
 * Whether a close of the shown tab changes the row, which only then draws
 * the tab's ×. The rule applies the close to the row's inputs, the draft's
 * close to the reader's choice and a session's hide to its hidden flag, and
 * builds the row again. The draft that is the row's only tab, for a reader
 * who can start and hid every session, comes back at once, so it has no ×.
 */
export function closeChangesRow(input: {
  sessions: readonly AgentSession[];
  choice: TabChoice;
  canStart: boolean;
  shown: RowTab;
}): boolean {
  const { sessions, choice, canStart, shown } = input;
  const closed =
    "session" in shown
      ? rowTabs(
          sessions.map((session) =>
            session.id === shown.session.id
              ? { ...session, hidden: true }
              : session,
          ),
          choice,
          canStart,
        )
      : rowTabs(sessions, noChoice, canStart);
  return rowKeys(closed) !== rowKeys(rowTabs(sessions, choice, canStart));
}
