import assert from "node:assert/strict";
import { test } from "node:test";

import type { AgentSession } from "../../../data/agent-sessions";
import {
  closeChangesRow,
  draftKey,
  noChoice,
} from "../../../viewer/agent/row-tabs";
import type { RowTab } from "../../../viewer/agent/row-tabs";
import { agentSession } from "../../data/agent-fixtures";

const older = agentSession({ id: "older", createdAt: "2026-12-09T12:00:00Z" });
const newer = agentSession({ id: "newer", createdAt: "2026-12-09T13:00:00Z" });
const draft: RowTab = { key: draftKey };
const drafted = { selected: draftKey, draft: true };

function tab(session: AgentSession): RowTab {
  return { key: session.id, session };
}

function hidden(session: AgentSession): AgentSession {
  return { ...session, hidden: true };
}

test("the shown tab draws its × only when its close changes the row", () => {
  const cases: [string, Parameters<typeof closeChangesRow>[0], boolean][] = [
    [
      "a session beside another leaves the row",
      {
        sessions: [newer, older],
        choice: noChoice,
        canStart: true,
        shown: tab(newer),
      },
      true,
    ],
    [
      "the last session of a reader who can start gives way to the draft",
      {
        sessions: [newer],
        choice: noChoice,
        canStart: true,
        shown: tab(newer),
      },
      true,
    ],
    [
      "the last session of a reviewer leaves an empty row",
      {
        sessions: [newer],
        choice: noChoice,
        canStart: false,
        shown: tab(newer),
      },
      true,
    ],
    [
      "a draft beside a session leaves the row",
      { sessions: [newer], choice: drafted, canStart: true, shown: draft },
      true,
    ],
    [
      "the lone draft that the reader opened comes back at once",
      {
        sessions: [hidden(newer), hidden(older)],
        choice: drafted,
        canStart: true,
        shown: draft,
      },
      false,
    ],
    [
      "the lone draft of the rule's choice comes back at once",
      {
        sessions: [hidden(newer)],
        choice: noChoice,
        canStart: true,
        shown: draft,
      },
      false,
    ],
  ];
  for (const [name, input, expected] of cases)
    assert.equal(closeChangesRow(input), expected, name);
});
