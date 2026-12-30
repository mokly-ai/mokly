import { InputFrame } from "@firna/ui/input";
import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";

import { staticNoop } from "../../../components/static-controls";
import {
  mainBranchName,
  newThreadPath,
  threadCopy,
  threadOf,
  threads,
  threadsPath,
} from "../../../fixtures/threads";
import type { Thread } from "../../../fixtures/threads";
import { AgentGlyph } from "../agent-icons";
import { Icon } from "../icons";
import { Action, Pending } from "../page-parts";
import { WaitingDot } from "../placeholder-rows";
import { TextBar } from "../placeholders";

import { PersonAvatar } from "./presence-person";

/**
 * The Threads panel, over the catalogue in the viewer's left panel: the
 * default branch as its fixed first row, then the project's threads, the
 * newest activity first. Each row draws who started the thread, its title,
 * and the time since its newest push, message or comment, or the working
 * glyph while Claude runs a turn. The slider under the list gives more room
 * to the threads or to the catalogue. The panel lists no archived thread.
 */

/** What the list holds: its rows, its read, or the read's failure. */
export type ThreadsRead = "ready" | "reading" | "failed";

/** What one row draws in place of its time, or of its title. */
export interface ThreadEdit {
  id: string;
  /**
   * `menu` draws the row's three-dot control, open; `rename` draws the
   * title's field in the row.
   */
  kind: "menu" | "rename";
}

/** The drawings of a row's menu and of what its actions open. */
export const threadMenuPath = threadsPath + "/menu";

/** What a thread's row draws at its end. */
function RowEnd({ thread }: { thread: Thread }) {
  if (thread.working === true)
    return (
      <span className="fo-thread-working">
        <span className="fo-agent-spinner">
          <AgentGlyph name="running" size={13} />
        </span>
        <span className="fo-sr-only">{threadCopy.working}</span>
      </span>
    );
  return <span className="fo-thread-time">{thread.time}</span>;
}

/** The row of one thread, and its menu's control where the reader has one. */
function ThreadRow({
  thread,
  current,
  edit,
}: {
  thread: Thread;
  current: boolean;
  edit: ThreadEdit["kind"] | undefined;
}) {
  const lead = (
    <span className="fo-thread-lead" title={thread.person.name}>
      <PersonAvatar person={thread.person} size="thread" />
    </span>
  );
  if (edit === "rename")
    return (
      <li className="fo-thread">
        <div className="fo-thread-row" aria-current="page">
          {lead}
          <div className="fo-thread-field">
            <InputFrame
              accessibilityLabel={threadCopy.field}
              variant="seamless"
              focusIndicator="none"
              size="xs"
              value={thread.title}
              onChangeText={staticNoop}
            />
          </div>
        </div>
      </li>
    );
  return (
    <li
      className={"fo-thread" + (edit === "menu" ? " fo-thread-with-more" : "")}
    >
      <MockLink
        className="fo-thread-row"
        to={thread.to}
        title={thread.title + ", " + thread.branch}
        aria-current={current ? "page" : undefined}
      >
        {lead}
        <span className="fo-thread-name">{thread.title}</span>
        {edit === undefined && <RowEnd thread={thread} />}
      </MockLink>
      {edit === "menu" && (
        <span className="fo-thread-more">
          <Action
            instance={"thread-more-" + thread.id}
            label={threadCopy.more(thread.title)}
            icon="more"
            iconOnly
            tone="quiet"
            size="sm"
            hasPopup="menu"
            to={threadMenuPath}
          />
        </span>
      )}
    </li>
  );
}

/** The project's default branch, which is no thread and has no menu. */
function MainRow({ current }: { current: boolean }) {
  return (
    <li className="fo-thread">
      <MockLink
        className="fo-thread-row"
        to={threadsPath + "/empty"}
        aria-current={current ? "page" : undefined}
      >
        <span className="fo-thread-lead">
          <Icon name="branch" size={13} />
        </span>
        <span className="fo-thread-name">{mainBranchName}</span>
      </MockLink>
    </li>
  );
}

/** The list after its rows: the wait of the read, or its failure. */
function ReadState({ read }: { read: Exclude<ThreadsRead, "ready"> }) {
  if (read === "reading")
    return (
      <div className="fo-thread-row">
        <span className="fo-thread-lead">
          <WaitingDot />
        </span>
        <span className="fo-thread-name">
          <TextBar width="11em" />
        </span>
      </div>
    );
  return (
    <div className="fo-threads-failure" role="alert">
      <span>{threadCopy.readFailed}</span>
      <Action
        instance="threads-retry"
        label={threadCopy.retry}
        tone="quiet"
        size="sm"
        to={threadsPath}
      />
    </div>
  );
}

/** The row of a reference: the default branch's, its thread's, or none. */
function currentRow(reference: string | undefined): string | undefined {
  if (reference === undefined) return undefined;
  return reference === mainBranchName ? "main" : threadOf(reference)?.id;
}

/**
 * The panel. `split` draws the slider under it, over the catalogue; beside a
 * stage with no catalogue the panel stands alone. `write` says whether the
 * reader can add and change threads, as an owner, an admin or a member can.
 */
export function ThreadsPanel({
  rows = threads,
  reference,
  current = currentRow(reference),
  read = "ready",
  write = true,
  edit,
  split = true,
}: {
  rows?: readonly Thread[];
  /** The branch or the pull request that the viewer shows. */
  reference?: string;
  /**
   * The id of the open thread, or `main`, which the reference decides. A
   * reference that belongs to no thread has no current row.
   */
  current?: string | undefined;
  read?: ThreadsRead;
  write?: boolean;
  edit?: ThreadEdit;
  split?: boolean;
}) {
  const list: ReactNode = (
    <ul className="fo-threads-list">
      <MainRow current={current === "main"} />
      {read === "ready" ? (
        rows.map((thread) => (
          <ThreadRow
            key={thread.id}
            thread={thread}
            current={thread.id === current}
            edit={edit?.id === thread.id ? edit.kind : undefined}
          />
        ))
      ) : (
        <li className="fo-thread">
          <ReadState read={read} />
        </li>
      )}
    </ul>
  );
  return (
    <section
      className={"fo-threads" + (split ? " fo-threads-split" : "")}
      aria-labelledby="mkc-threads-title"
    >
      <div className="fo-threads-head">
        <h2 className="fo-threads-title" id="mkc-threads-title">
          {threadCopy.title}
        </h2>
        {write && (
          <Action
            instance="threads-new"
            label={threadCopy.add}
            icon="start"
            iconOnly
            tone="quiet"
            size="sm"
            to={newThreadPath}
          />
        )}
      </div>
      {read === "reading" ? (
        <Pending label={threadCopy.reading} labelMode="screen-reader-only">
          {list}
        </Pending>
      ) : (
        list
      )}
      {split && (
        <span
          className="fo-threads-slider"
          title={threadCopy.resize}
          aria-hidden="true"
        />
      )}
    </section>
  );
}
