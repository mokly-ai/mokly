import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook } from "@testing-library/react";
import { useState } from "react";

import { useNoLoginReturn } from "../../../viewer/agent/no-login-return";
import type { AgentFoot } from "../../../viewer/agent/state";

/*
 * When the settings close, the tab forgets each no-login refusal. Over the
 * notice, the message field takes the focus once the composer stands. No
 * other move forgets one.
 */

type Foot = AgentFoot["kind"];

/**
 * The hook while the address's settings go from `before` to `after`, over
 * `shown`. Forgetting the refusal gives the foot `cleared`, as the tab's
 * rules then give it. Say what the hook did.
 */
function settingsMove(input: {
  before: boolean;
  after: boolean;
  shown: Foot;
  cleared: Foot;
}): string[] {
  const did: string[] = [];
  const { rerender, unmount } = renderHook(
    ({ settingsOpen }: { settingsOpen: boolean }) => {
      const [foot, setFoot] = useState<Foot>(input.shown);
      useNoLoginReturn({
        settingsOpen,
        foot,
        clear: () => {
          did.push("clear");
          setFoot(input.cleared);
        },
        focus: () => did.push("focus"),
      });
    },
    { initialProps: { settingsOpen: input.before } },
  );
  rerender({ settingsOpen: input.after });
  unmount();
  return did;
}

test("a close of the settings forgets the no-login refusals, and focuses the field only over their notice once the composer stands, and no other move forgets one", () => {
  const cases: [string, Parameters<typeof settingsMove>[0], string[]][] = [
    [
      "a close over the notice",
      { before: true, after: false, shown: "no-login", cleared: "composer" },
      ["clear", "focus"],
    ],
    [
      "a close over the notice that the spent notice then takes over",
      { before: true, after: false, shown: "no-login", cleared: "spent" },
      ["clear"],
    ],
    [
      "a close over the spent notice",
      { before: true, after: false, shown: "spent", cleared: "spent" },
      ["clear"],
    ],
    [
      "a close over a refusal around the composer",
      { before: true, after: false, shown: "composer", cleared: "composer" },
      ["clear"],
    ],
    [
      "a move to another pane",
      { before: true, after: true, shown: "no-login", cleared: "composer" },
      [],
    ],
    [
      "an opening of the settings",
      { before: false, after: true, shown: "no-login", cleared: "composer" },
      [],
    ],
  ];
  for (const [name, input, did] of cases)
    assert.deepEqual(settingsMove(input), did, name);
});
