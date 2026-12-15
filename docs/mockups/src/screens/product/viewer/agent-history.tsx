import { ResponsiveMenu } from "../../../entries/design/responsive-menu.mockup";
import { agentCopy } from "../../../fixtures/agent-copy";
import { sessions } from "../../../fixtures/agent-session";
import { Action } from "../page-parts";

import type { SessionKey, TabReader } from "./agent-tabs";

/**
 * The session history at the end of the Agent tab's row, for the reader of
 * the drawing that draws it.
 */

/** The sessions of the branch, newest first, as the history lists them. */
const newestFirst: readonly SessionKey[] = ["dark", "wider"];

/**
 * The session history: its clock, which opens the drawing of this reader's
 * open history, or the history open under its clock on desktop and in a
 * sheet on a phone. It lists every session of the branch, newest first, each
 * with its starter, and each session that this reader hid says Hidden; a
 * press shows its tab.
 */
export function HistoryControl({
  open,
  reader,
}: {
  open: boolean;
  reader: TabReader;
}) {
  if (!open)
    return (
      <Action
        instance="agent-history"
        label={agentCopy.history}
        icon="history"
        iconOnly
        tone="quiet"
        size="sm"
        to={reader.history}
      />
    );
  return (
    <ResponsiveMenu
      moklyInstance="agent-history-menu"
      accessibilityLabel={agentCopy.history}
      title={agentCopy.history}
      icon="history"
      open
      entries={newestFirst.map((key) => ({
        id: sessions[key].id,
        label: sessions[key].title,
        detail: reader.hidden.includes(key)
          ? sessions[key].starter + " · " + agentCopy.hidden
          : sessions[key].starter,
      }))}
    />
  );
}
