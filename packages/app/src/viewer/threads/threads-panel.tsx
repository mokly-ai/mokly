import { useId, useLayoutEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { Action, touchTarget } from "../../components/action";
import { AppLink } from "../../components/app-link";
import { Icon } from "../../components/icons";
import { Pending } from "../../components/page-parts";
import { WaitingDot } from "../../components/placeholder-rows";
import { ControlPlaceholder, TextBar } from "../../components/placeholders";
import { useCompact } from "../../layout/viewport";
import { branchPath } from "../../navigation/paths";
import { useNow } from "../comments/drafts";
import { useViewerSlotSource } from "../slot-source";

import { threadCopy } from "./copy";
import {
  shareHeight,
  ThreadsSlider,
  useDrawnPanel,
  useThreadsShare,
} from "./slider";
import { ThreadRow } from "./thread-row";
import type { ThreadRowPlace } from "./thread-row";

/**
 * What the panel draws of the + at its head: nothing for a reader who cannot
 * make a thread, its waiting form while a read decides whether the reader
 * can, or the + itself, which opens the New thread box.
 */
export type NewThreadPlace =
  | { kind: "hidden" }
  | { kind: "waiting" }
  | {
      kind: "shown";
      open: boolean;
      onOpen: () => void;
      slotRef?: RefObject<HTMLSpanElement | null>;
    };

/** What the Threads panel draws, and where its rows lead. */
export interface ThreadsPanelInput extends ThreadRowPlace {
  /** The default branch of the linked repository, the panel's first row. */
  defaultBranch: string;
  /** The branch that the viewer shows, whose row is the current page. */
  branch: string | undefined;
  newThread: NewThreadPlace;
}

/** The default branch, which is no thread and has no menu. */
function DefaultRow({ input }: { input: ThreadsPanelInput }) {
  const { project, defaultBranch } = input;
  const href = branchPath(project.workspaceSlug, project.slug, defaultBranch);
  return (
    <li className="fo-thread">
      <AppLink
        className="fo-thread-row"
        href={href}
        title={defaultBranch}
        current={input.branch === defaultBranch}
        onPress={() => input.onOpen(href, defaultBranch)}
      >
        <span className="fo-thread-lead">
          <Icon name="branch" size={13} />
        </span>
        <span className="fo-thread-name">{defaultBranch}</span>
      </AppLink>
    </li>
  );
}

/** The one placeholder row, in the frame of a loaded one. */
function WaitingRow() {
  return (
    <li className="fo-thread">
      <div className="fo-thread-row">
        <span className="fo-thread-lead">
          <WaitingDot />
        </span>
        <span className="fo-thread-name">
          <TextBar width="11em" />
        </span>
      </div>
    </li>
  );
}

/** What stands under the default branch after a failed read. */
function ReadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <li className="fo-thread">
      <div className="fo-threads-failure" role="alert">
        <span>{threadCopy.readFailed}</span>
        <Action
          label={threadCopy.retry}
          tone="quiet"
          size="sm"
          onPress={onRetry}
          testID="threads-retry"
        />
      </div>
    </li>
  );
}

/** The + at the panel's head, or its placeholder in the +'s own box. */
function NewThreadControl({ place }: { place: NewThreadPlace }) {
  const compact = useCompact();
  const source = useViewerSlotSource();
  if (place.kind === "hidden") return null;
  if (place.kind === "waiting")
    return <ControlPlaceholder size="sm" width={compact ? touchTarget : 28} />;
  return (
    <span
      data-mkc-viewer-slot="newThread"
      data-mkc-viewer-source={source}
      ref={place.slotRef}
    >
      <Action
        label={threadCopy.add}
        icon="start"
        iconOnly
        tone="quiet"
        size="sm"
        expanded={place.open}
        hasPopup="dialog"
        onPress={place.onOpen}
        testID="viewer-new-thread"
      />
    </span>
  );
}

/**
 * The Threads panel: the default branch as its first row, then the project's
 * active threads, the newest activity first. The row of the shown branch is
 * the current page. Over the package's catalogue, the slider sizes the panel;
 * beside a stage with no catalogue, the panel stands alone.
 */
export function ThreadsPanel({ input }: { input: ThreadsPanelInput }) {
  const { threads, branch } = input;
  const { state } = threads;
  const title = useId();
  const panel = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const size = useThreadsShare();
  const drawn = useDrawnPanel(panel, list, {
    rows: threads,
    share: size.share,
  });
  const now = useNow();
  const compact = useCompact();
  const split = useViewerSlotSource() === "package";
  const ready = state.status === "ready";
  // A thread that opens out of sight, such as from the palette, shows its row.
  useLayoutEffect(() => {
    if (!ready) return;
    list.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [ready, branch]);
  const rows: ReactNode = (
    <ul className="fo-threads-list" ref={list}>
      <DefaultRow input={input} />
      {state.status === "loading" && <WaitingRow />}
      {state.status === "error" && <ReadFailed onRetry={threads.refresh} />}
      {state.status === "ready" &&
        state.value.map((thread) => (
          <ThreadRow
            key={thread.id}
            thread={thread}
            current={thread.branch === branch}
            now={now}
            input={input}
          />
        ))}
    </ul>
  );
  const sized = split && !compact && size.share !== undefined;
  return (
    <section
      ref={panel}
      className={"fo-threads" + (split ? " fo-threads-split" : "")}
      style={
        sized && size.share !== undefined
          ? { height: shareHeight(size.share, drawn), maxHeight: "none" }
          : undefined
      }
      aria-labelledby={title}
      data-testid="threads-panel"
    >
      <div className="fo-threads-head">
        <h2 className="fo-threads-title" id={title}>
          {threadCopy.title}
        </h2>
        <NewThreadControl place={input.newThread} />
      </div>
      {state.status === "loading" ? (
        <Pending label="Loading threads" labelMode="screen-reader-only">
          {rows}
        </Pending>
      ) : (
        rows
      )}
      {split &&
        (compact ? (
          <span className="fo-threads-slider" aria-hidden="true" />
        ) : (
          <ThreadsSlider panel={panel} drawn={drawn} size={size} />
        ))}
    </section>
  );
}
