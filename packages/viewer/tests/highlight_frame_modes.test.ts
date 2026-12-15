import assert from "node:assert/strict";
import { test } from "node:test";

import { ShellFrameRegistry } from "../src/shell/frame_registry.js";
import { presentWorkspaceInspection } from "../src/shell/workspace_inspection_runtime.js";

import {
  adapter,
  instanceKey,
  reference,
  sessionFixture,
} from "./frame_inspection_fixture.js";

/** A frame in mode `off`, as every highlight leaves it in the Browse tab. */
const OFF = { keys: [], mode: "off" } as const;

test("in the Browse tab a host's instance highlight leaves its frames in mode off, and another tab gives them mode highlight", async () => {
  const registry = new ShellFrameRegistry(adapter);
  const session = sessionFixture(registry, "host");
  const modes = registry.inspection.highlightModes;
  const highlighted = { keys: [instanceKey("host")], mode: "highlight" };

  modes.showBrowse(true);
  await registry.inspection.highlightInstance(reference(session), [session]);
  assert.deepEqual(session.presentations.at(-1), OFF);
  modes.showBrowse(false);
  assert.deepEqual(session.presentations.at(-1), highlighted);
  modes.showBrowse(true);
  assert.deepEqual(session.presentations.at(-1), OFF);

  // A host pick owns the frames in every tab, so a change of tab leaves them.
  void registry.inspection.startPick([session]).catch(() => undefined);
  const presented = session.presentations.length;
  modes.showBrowse(false);
  assert.equal(session.presentations.length, presented);
  registry.inspection.cancelPick();
});

test("in the Browse tab Highlight components leaves its frames in mode off, and another tab gives them mode pick", async () => {
  const registry = new ShellFrameRegistry(adapter);
  const session = sessionFixture(registry, "workspace");
  const modes = registry.inspection.highlightModes;
  const claim = registry.inspection.claim("workspace");

  modes.showBrowse(true);
  await presentWorkspaceInspection(
    { claim, registry, sessions: [session] },
    () => true,
    undefined,
  );
  assert.deepEqual(session.presentations.at(-1), OFF);
  modes.showBrowse(false);
  assert.deepEqual(session.presentations.at(-1), {
    keys: [instanceKey("workspace")],
    mode: "pick",
  });
});
