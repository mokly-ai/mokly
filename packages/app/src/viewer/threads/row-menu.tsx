import { useCallback, useRef } from "react";
import type { View } from "react-native";

import { Action } from "../../components/action";
import { Icon } from "../../components/icons";
import type { Thread } from "../../data/threads";
import { useCompact } from "../../layout/viewport";
import { ArchiveGlyph, RenameGlyph } from "../glyphs";
import { MenuBody, MenuList } from "../menu-list";
import type { MenuItem } from "../menu-list";
import { MenuPopover, popoverBody } from "../menu-popover";
import type { MenuPlace } from "../menu-popover";
import { ViewerPanel } from "../panel";

import { AnchoredBranchList, BranchList } from "./branch-list";
import { changeRows, useBranchSearch } from "./branches";
import type { StartBranch } from "./branches";
import { threadCopy } from "./copy";
import type { ProjectThreads } from "./scope";

/** What the menu of a thread needs beyond the thread. */
export interface ThreadWrites {
  projectId: string;
  threads: ProjectThreads;
}

/** A thread's menu opens under its control, from the row's end. */
const place: MenuPlace = {
  align: "start",
  minWidth: 190,
  maxWidth: 190,
  maxHeight: 320,
};

/** The rows of a thread's menu: Rename, Change branch and Archive. */
function menuItems(thread: Thread, threads: ProjectThreads): MenuItem[] {
  const open = (kind: "rename" | "branch") => () =>
    threads.setControl({ kind, thread: thread.id });
  return [
    {
      kind: "action",
      id: "rename",
      label: threadCopy.rename,
      glyph: <RenameGlyph />,
      onSelect: open("rename"),
    },
    {
      kind: "action",
      id: "branch",
      label: threadCopy.changeBranch,
      glyph: <Icon name="branch" />,
      onSelect: open("branch"),
    },
    {
      kind: "action",
      id: "archive",
      label: threadCopy.archive,
      glyph: <ArchiveGlyph />,
      onSelect: () => {
        threads.setControl(undefined);
        threads.change(thread.id, { archived: true });
      },
    },
  ];
}

/** The branches that a thread can take, and the change to the picked one. */
function useChangeBranch(
  thread: Thread,
  { projectId, threads }: ThreadWrites,
  open: boolean,
) {
  const { id, branch } = thread;
  const rowsOf = useCallback(
    (branches: readonly StartBranch[], search: string) =>
      changeRows({ id, branch }, branches, search),
    [id, branch],
  );
  const search = useBranchSearch(projectId, open, rowsOf);
  const { setQuery } = search;
  const { change, setControl } = threads;
  const close = useCallback(() => {
    setControl(undefined);
    setQuery("");
  }, [setControl, setQuery]);
  const pick = useCallback(
    (picked: string) => {
      close();
      if (picked !== branch) change(id, { branch: picked });
    },
    [close, change, id, branch],
  );
  return { search, close, pick };
}

/**
 * The three-dot control at the end of a thread's row, with its menu and the
 * list of Change branch under it. On a touch viewport the viewer screen opens
 * both as sheets, and the control only reports the menu open.
 */
export function ThreadMenu({
  thread,
  writes,
}: {
  thread: Thread;
  writes: ThreadWrites;
}) {
  const { threads } = writes;
  const touch = useCompact();
  const anchor = useRef<View | null>(null);
  const kind =
    threads.control?.thread === thread.id ? threads.control.kind : undefined;
  const branches = kind === "branch" && !touch;
  const { search, close, pick } = useChangeBranch(thread, writes, branches);
  // The list ends where it began, on the row's control, because the search
  // that held the focus goes with it.
  const dismiss = () => {
    close();
    anchor.current?.focus();
  };
  return (
    <span className="fo-thread-more">
      <MenuPopover
        label={threadCopy.more(thread.title)}
        open={kind === "menu" && !touch}
        another={kind === "branch" || kind === "rename"}
        onOpenChange={(open) => {
          if (open) threads.setControl({ kind: "menu", thread: thread.id });
          else if (kind === "menu") threads.setControl(undefined);
        }}
        place={place}
        trigger={(control) => (
          <Action
            label={threadCopy.more(thread.title)}
            icon="more"
            iconOnly
            tone="quiet"
            size="sm"
            hasPopup="menu"
            expanded={kind === "menu"}
            buttonRef={(view: View | null) => {
              anchor.current = view;
              control(view);
            }}
            onPress={() =>
              threads.setControl(
                kind === "menu"
                  ? undefined
                  : { kind: "menu", thread: thread.id },
              )
            }
            testID={"thread-more-" + thread.shortId}
          />
        )}
      >
        {({ placement, firstRef }) => (
          <MenuBody
            first="rename"
            firstRef={firstRef}
            className="fo-canvas-menu-body"
            style={popoverBody(placement)}
          >
            <MenuList
              label={threadCopy.more(thread.title)}
              items={menuItems(thread, threads)}
            />
          </MenuBody>
        )}
      </MenuPopover>
      {!touch && (
        <AnchoredBranchList
          anchor={anchor}
          testID="thread-branch-list"
          label={threadCopy.changeBranch}
          open={branches}
          onClose={dismiss}
          onLeave={close}
          search={search}
          picked={thread.branch}
          onPick={(picked) => {
            pick(picked);
            anchor.current?.focus();
          }}
        />
      )}
    </span>
  );
}

/** Change branch on a touch viewport: the same list in a bottom sheet. */
function BranchSheet({
  thread,
  writes,
}: {
  thread: Thread;
  writes: ThreadWrites;
}) {
  const { search, close, pick } = useChangeBranch(thread, writes, true);
  return (
    <ViewerPanel
      id="thread-branch"
      title={threadCopy.changeBranch}
      onClose={close}
    >
      <BranchList
        label={threadCopy.changeBranch}
        open
        onClose={close}
        onLeave={() => undefined}
        search={search}
        picked={thread.branch}
        onPick={pick}
      />
    </ViewerPanel>
  );
}

/**
 * The menu of a thread, or its Change branch, on a touch viewport: the
 * registered panel's bottom sheet, titled with the thread or the action, over
 * the inert viewer.
 */
export function ThreadSheet({
  thread,
  kind,
  writes,
}: {
  thread: Thread;
  kind: "menu" | "branch";
  writes: ThreadWrites;
}) {
  if (kind === "branch") return <BranchSheet thread={thread} writes={writes} />;
  const { threads } = writes;
  return (
    <ViewerPanel
      id="thread-menu"
      title={thread.title}
      onClose={() => threads.setControl(undefined)}
    >
      <MenuBody
        first="rename"
        className="fo-canvas-menu-body fo-canvas-menu-sheet"
      >
        <MenuList
          label={threadCopy.more(thread.title)}
          items={menuItems(thread, threads)}
        />
      </MenuBody>
    </ViewerPanel>
  );
}
