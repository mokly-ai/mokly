import { useCallback, useRef, useState } from "react";
import type { View } from "react-native";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";

import { AnchoredBranchList } from "./branch-list";
import { startRows, useBranchSearch } from "./branches";
import { threadCopy } from "./copy";

/**
 * The start branch in the foot of the New thread box, "from {branch}", which
 * opens the list of the project's branches. Escape and a pick end the list
 * where it began, on the control, because the search that held the focus goes
 * with the list.
 */
export function StartFrom({
  projectId,
  start,
  disabled,
  onPick,
}: {
  projectId: string;
  start: string;
  disabled: boolean;
  onPick: (name: string) => void;
}) {
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const search = useBranchSearch(projectId, open, startRows);
  const { setQuery } = search;
  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
  }, [setQuery]);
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
  return (
    <span className="fo-new-thread-start">
      <Action
        label={threadCopy.box.start(start)}
        tone="quiet"
        size="sm"
        singleLine
        disabled={disabled}
        buttonRef={anchor}
        expanded={open}
        hasPopup="listbox"
        onPress={open ? close : () => setOpen(true)}
        testID="new-thread-start"
        content={
          <span className="fo-new-thread-from">
            {threadCopy.box.from} <b>{start}</b>
            <AgentIcon name="chevron" size={12} />
          </span>
        }
      />
      <AnchoredBranchList
        anchor={anchor}
        testID="start-from-list"
        label={threadCopy.box.startFrom}
        open={open}
        onClose={dismiss}
        onLeave={close}
        search={search}
        picked={start}
        onPick={pick}
      />
    </span>
  );
}
