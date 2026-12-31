import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { cleanTab } from "./branch-tab";
import type { BranchTab } from "./branch-tab";
import type { SentMessage } from "./message-context";
import { draftKey, noChoice } from "./row-tabs";

/** The state of the shown branch's tab, and what changes it. */
export interface BranchTabState {
  held: BranchTab;
  select: (key: string) => void;
  /** Select a session that a send started, unless the reader chose a tab. */
  selectStarted: (sessionId: string) => void;
  openDraft: () => void;
  closeDraft: () => void;
  setText: (key: string, next: string) => void;
  /** Set the messages of a retry that are left to send, or none. */
  setRest: (key: string, rest?: readonly SentMessage[]) => void;
}

/**
 * The state of the tab for one branch, which a branch change starts clean,
 * also a return to an earlier branch. Each function changes the tab of the
 * branch that it was made for, and nothing while another branch shows. A send
 * can answer after the reader left the branch and came back, and what it
 * changes then is the choice of its caller.
 */
export function useBranchTab(scope: string): BranchTabState {
  const [stored, setStored] = useState(() => cleanTab(scope));
  const held = stored.scope === scope ? stored : cleanTab(scope);
  const shownScope = useRef(scope);

  useEffect(() => {
    shownScope.current = scope;
    setStored((current) =>
      current.scope === scope ? current : cleanTab(scope),
    );
  }, [scope]);

  const change = useCallback(
    (next: (tab: BranchTab) => Partial<BranchTab>) =>
      setStored((current) => {
        const base =
          current.scope === scope
            ? current
            : scope === shownScope.current
              ? cleanTab(scope)
              : undefined;
        return base ? { ...base, ...next(base) } : current;
      }),
    [scope],
  );

  const changes = useMemo(
    (): Omit<BranchTabState, "held"> => ({
      select: (key) =>
        change((tab) => ({
          // A press on the row's only draft opens it, so that a session that
          // comes later does not take it out of the row.
          choice: {
            selected: key,
            draft: tab.choice.draft || key === draftKey,
          },
          chosen: true,
        })),
      selectStarted: (sessionId) =>
        change(({ choice, chosen }) =>
          chosen ? {} : { choice: { ...choice, selected: sessionId } },
        ),
      openDraft: () =>
        change(() => ({
          choice: { selected: draftKey, draft: true },
          chosen: true,
        })),
      closeDraft: () => change(() => ({ choice: noChoice, chosen: false })),
      setText: (key, next) =>
        change((tab) => ({ texts: { ...tab.texts, [key]: next } })),
      setRest: (key, rest = []) =>
        change((tab) => ({
          rests: { ...tab.rests, [key]: rest.length > 0 ? rest : undefined },
        })),
    }),
    [change],
  );
  return { held, ...changes };
}
