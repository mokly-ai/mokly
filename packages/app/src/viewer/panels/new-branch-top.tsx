import { useCallback, useRef, useState } from "react";
import type { RefObject } from "react";
import type { View } from "react-native";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { ControlPlaceholder, TextBar } from "../../components/placeholders";
import type { Resource } from "../../data/use-resource";

import { newBranchCopy } from "./new-branch-copy";
import type { StartRow } from "./start-from";
import { BranchesWait, StartFromList } from "./start-from-list";

/**
 * The New branch dialog's top row: the branch control, which names the start
 * branch and opens the Start from list, then "→ new branch {name}", then the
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
  onOpen,
  anchor,
}: {
  start: string | undefined;
  open: boolean;
  onOpen: () => void;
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
      onPress={onOpen}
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
 * branch with its proposed name, and the project at the row's end. While the
 * branch control or the proposed name waits for its read, the row is the
 * waiting region: the control is a placeholder of its own box until a read
 * names the start branch, and the name a bar. After a failed read, the
 * control says Start from alone until a read names the start branch, also
 * while the list's Try again reads, so the open list keeps its anchor,
 * Escape the control that it gives the focus back to, and the list alone
 * names that read. The list stands beside the row, not in it, so it stays
 * mounted when the row's wait ends.
 */
export function NewBranchTop({
  project,
  start,
  name,
  rows,
  onPick,
  query,
  onQuery,
  onRetry,
}: {
  project: string;
  start: string | undefined;
  name: Resource<string>;
  rows: Resource<readonly StartRow[]>;
  onPick: (name: string) => void;
  query: string;
  onQuery: (next: string) => void;
  onRetry: () => void;
}) {
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  // Only a failed read offers Try again, so a retry means that a read failed.
  const [retried, setRetried] = useState(false);
  const retry = useCallback(() => {
    setRetried(true);
    onRetry();
  }, [onRetry]);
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
  const startWaits = start === undefined && rows.status !== "error" && !retried;
  const row = (
    <div className="fo-new-branch-top">
      <span className="fo-new-branch-start">
        {startWaits ? (
          <ControlPlaceholder size="sm" width={160} />
        ) : (
          <StartControl
            start={start}
            open={open}
            onOpen={() => setOpen((current) => !current)}
            anchor={anchor}
          />
        )}
      </span>
      <span className="fo-new-branch-name">
        <AgentIcon name="arrow" size={14} />
        <span>
          {newBranchCopy.to}{" "}
          {name.status === "ready" ? (
            <code>{name.value}</code>
          ) : name.status === "loading" ? (
            <TextBar width="9em" />
          ) : null}
        </span>
      </span>
      <span className="fo-new-branch-project">{project}</span>
    </div>
  );
  return (
    <>
      {startWaits || name.status === "loading" ? (
        <BranchesWait>{row}</BranchesWait>
      ) : (
        row
      )}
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
        onRetry={retry}
      />
    </>
  );
}
