import { ResponsiveMenu } from "@firna/ui/popover";
import { useMemo, useRef, useState } from "react";
import type { View } from "react-native";

import { AgentSessionTabs } from "@mokly/ui/agent-session-tabs";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import type { AgentSession } from "../../data/agent-sessions";
import type { Write } from "../../settings/write";

import { agentCopy } from "./copy";
import type { RowTab } from "./row-tabs";
import { sessionActivity } from "./turn-shapes";

/**
 * The tab row's one write, which hides a tab through the × or shows one
 * through the session history, and which of the two sent it.
 */
export interface RowWrite {
  write: Write;
  acting: "hide" | "show" | undefined;
}

/** A session's title, or Untitled until it has one, as its tab shows it. */
export function sessionTitle(session: AgentSession): string {
  return session.title ?? agentCopy.untitled;
}

/**
 * The session history at the row's end: every session of the branch, newest
 * first, each with its starter, and a hidden one says so. A press on a
 * session shows its tab. While the row's write runs it is disabled, and
 * while a show runs it works busy.
 */
function SessionHistory({
  sessions,
  row,
  onShow,
}: {
  sessions: readonly AgentSession[];
  row: RowWrite;
  onShow: (session: AgentSession) => void;
}) {
  const showing = row.acting === "show";
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const entries = useMemo(
    () =>
      sessions.map((session) => ({
        id: session.id,
        label: sessionTitle(session),
        secondary: session.hidden
          ? `${session.starter.name} · ${agentCopy.hidden}`
          : session.starter.name,
        type: "item" as const,
        onPress: () => onShow(session),
      })),
    [sessions, onShow],
  );
  return (
    <>
      <Action
        label={agentCopy.history}
        icon="history"
        iconOnly
        tone="quiet"
        size="sm"
        hasPopup="menu"
        expanded={open}
        buttonRef={anchor}
        {...(showing
          ? { write: row.write, operation: agentCopy.showingHeard }
          : { disabled: row.write.working })}
        onPress={() => setOpen((current) => !current)}
        testID="agent-history"
      />
      <ResponsiveMenu
        label={agentCopy.history}
        anchorRef={anchor}
        open={open}
        onClose={() => setOpen(false)}
        entries={entries}
        align="end"
        minWidth={240}
        maxHeight={320}
      />
    </>
  );
}

/**
 * The tab row: the reader's tabs, the shown one with its × where a close
 * changes the row, then + ("New session"), for a reader who can add a
 * session, and the session history. The × and the history share the row's
 * one write: each works busy only while its own write runs, and waits
 * disabled while the other's runs.
 */
export function TabRow({
  tabs,
  current,
  closable,
  sessions,
  canAdd,
  write,
  onSelect,
  onClose,
  onNewSession,
  onShow,
}: {
  tabs: readonly RowTab[];
  current: RowTab | undefined;
  /** Whether the shown tab draws its ×: only when its close changes the row. */
  closable: boolean;
  /** Every session of the branch, newest first, hidden ones included. */
  sessions: readonly AgentSession[];
  canAdd: boolean;
  write: RowWrite;
  onSelect: (key: string) => void;
  onClose: (tab: RowTab) => void;
  onNewSession: () => void;
  onShow: (session: AgentSession) => void;
}) {
  const title = (tab: RowTab) =>
    "session" in tab ? sessionTitle(tab.session) : agentCopy.untitled;
  const running = (tab: RowTab) =>
    "session" in tab && sessionActivity(tab.session) === "running";
  return (
    <AgentSessionTabs
      label={agentCopy.row}
      current={current?.key ?? ""}
      onSelect={onSelect}
      tabs={tabs.map((tab) => ({
        key: tab.key,
        title: title(tab),
        glyph: <AgentIcon name={running(tab) ? "running" : "chat"} size={14} />,
      }))}
      close={
        current &&
        closable && (
          <Action
            label={agentCopy.close(title(current))}
            icon="close"
            iconOnly
            tone="quiet"
            size="sm"
            {...(write.acting === "hide"
              ? { write: write.write, operation: agentCopy.hidingHeard }
              : { disabled: write.write.working })}
            onPress={() => onClose(current)}
          />
        )
      }
      end={
        <>
          {canAdd && (
            <Action
              label={agentCopy.newSession}
              icon="start"
              iconOnly
              tone="quiet"
              size="sm"
              onPress={onNewSession}
              testID="agent-new-session"
            />
          )}
          <SessionHistory sessions={sessions} row={write} onShow={onShow} />
        </>
      }
    />
  );
}
