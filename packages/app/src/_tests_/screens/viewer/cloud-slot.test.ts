import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook } from "@testing-library/react";

import { useCloudSlot } from "../../../screens/viewer/cloud-slot";
import type { ViewerEntry } from "../../../viewer/entry";
import { agentBranch } from "../../viewer/agent-fixtures";

const running = {
  kind: "agent-branch",
  branch: agentBranch(),
  stage: { kind: "live" },
} as const satisfies ViewerEntry;

test("the status closes when its machine goes away, and stays open while the machine changes", () => {
  const opened: boolean[] = [];
  const onOpen = (open: boolean) => void opened.push(open);
  const agent = {
    access: { kind: "read-only" },
    paused: false,
    refused: false,
  } as const;
  const project = { repository: "acme/storefront" };
  const catalogue = { shown: { kind: "live" } } as const;
  const hook = renderHook(
    (entry: ViewerEntry) =>
      useCloudSlot({ entry, project }, catalogue, agent, onOpen),
    { initialProps: running as ViewerEntry },
  );
  assert.deepEqual(hook.result.current?.machine, {
    state: "running",
    showing: "live",
  });
  assert.equal(hook.result.current.canWake, false);
  const sandbox = { state: "paused", step: null, link: null } as const;
  hook.rerender({
    kind: "agent-branch",
    branch: agentBranch({ sandbox }),
    stage: {
      kind: "unpublished",
      closed: undefined,
      fork: false,
    },
  });
  assert.equal(hook.result.current?.machine.state, "paused");
  assert.deepEqual(opened, []);
  hook.rerender({ kind: "loading" });
  assert.equal(hook.result.current, undefined);
  assert.deepEqual(opened, [false]);
});
