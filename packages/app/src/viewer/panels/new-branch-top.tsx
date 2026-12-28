import { useCallback, useRef, useState } from "react";
import type { RefObject } from "react";
import type { View } from "react-native";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { ControlPlaceholder } from "../../components/placeholders";
import type { Resource } from "../../data/use-resource";

import { newBranchCopy } from "./new-branch-copy";
import type { StartRow } from "./start-from";
import { BranchesWait, StartFromList } from "./start-from-list";

/**
 * The New branch dialog's top row: the branch control, which names the start
 * branch and opens the Start from list, then "→ new branch", then the
 * project, as the catalogue's `agent-new-branch-top.tsx` draws it.
 */

/**
 * The branch control: the branch glyph, the start branch in mono and the
 * chevron. Its name says what it picks, and it opens the Start from list.
 * Without a start branch, it says Start from alone, and its list offers Try
 * again.
 */
function StartControl({
  start,
  open,
  onPress,
  anchor,
}: {
  start: string | undefined;
  open: boolean;
  onPress: () => void;
  anchor: RefObject<View | null>;
}) {
  return (
    <Action
      label={
        start === undefined
          ? newBranchCopy.startFrom
          : newBranchCopy.control(start)
      }
      tone="secondary"
      size="sm"
      singleLine
      block
      buttonRef={anchor}
      expanded={open}
      hasPopup="listbox"
      onPress={onPress}
      testID="new-branch-start"
      content={
        <span className="fo-new-branch-control">
          <AgentIcon name="branch" size={14} />
          {start === undefined ? newBranchCopy.startFrom : <code>{start}</code>}
          <AgentIcon name="chevron" size={12} />
        </span>
      }
    />
  );
}

/**
 * The dialog's top row: the branch control with its Start from list, the new
 * branch, and the project at the row's end. While the branch control waits
 * for the first read, the row is the waiting region: the control is a
 * placeholder of its own box until that read answers. From then on the control
 * stays, also while the list's search or its Try again reads, so the open list
 * keeps its anchor, Escape the control that it gives the focus back to, and
 * the list alone names that read. After a failed read, the control says Start
 * from alone until a read names the start branch. The list stands beside the
 * row, not in it, so it stays mounted when the row's wait ends.
 */
export function NewBranchTop({
  project,
  start,
  rows,
  onPick,
  query,
  onQuery,
  onRetry,
}: {
  project: string;
  start: string | undefined;
  rows: Resource<readonly StartRow[]>;
  onPick: (name: string) => void;
  query: string;
  onQuery: (next: string) => void;
  onRetry: () => void;
}) {
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  // The reads of the list's search and of its Try again come after the first
  // answer, so no later wait takes the control away.
  const [answered, setAnswered] = useState(false);
  if (!answered && (start !== undefined || rows.status === "error"))
    setAnswered(true);
  const close = useCallback(() => {
    setOpen(false);
    onQuery("");
  }, [onQuery]);
  // Escape and a pick end the list where it began, on the branch control,
  // because the search that held the focus goes with the list.
  const dismiss = useCallback(() => {
    close();
    anchor.current?.focus();
  }, [close]);
  const pick = useCallback(
    (picked: string) => {
      onPick(picked);
      dismiss();
    },
    [onPick, dismiss],
  );
  const row = (
    <div className="fo-new-branch-top">
      <span className="fo-new-branch-start">
        {answered ? (
          <StartControl
            start={start}
            open={open}
            onPress={open ? close : () => setOpen(true)}
            anchor={anchor}
          />
        ) : (
          <ControlPlaceholder size="sm" width={160} />
        )}
      </span>
      <span className="fo-new-branch-name">
        <AgentIcon name="arrow" size={14} />
        <span>{newBranchCopy.to}</span>
      </span>
      <span className="fo-new-branch-project">{project}</span>
    </div>
  );
  return (
    <>
      {answered ? row : <BranchesWait>{row}</BranchesWait>}
      <StartFromList
        anchor={anchor}
        open={open}
        onClose={dismiss}
        onLeave={close}
        rows={rows}
        start={start}
        onPick={pick}
        query={query}
        onQuery={onQuery}
        onRetry={onRetry}
      />
    </>
  );
}
