import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook } from "@testing-library/react";

import type { PublicationRef } from "../../../data/publications";
import type { ProjectThreads } from "../../../viewer/threads/scope";
import { thread } from "../../data/thread-fixtures";
import { signedIn } from "../../session/signed-in-doubles";
import { building } from "../stage-view-fixtures";
import { registerViewerModules } from "../viewer-modules";

/*
 * Where a press on a row of the Threads panel leads, from what the viewer
 * shows and what its address names.
 */
registerViewerModules();

const shown = thread();
const main = "/workspace/private-project/branches/main";
const threadHref = "/workspace/private-project/threads/k3v9x2ab";

/** Press the default branch's row and the thread's row, and list the moves. */
async function pressed(branch: string, addressRef: PublicationRef | undefined) {
  const { useThreadsHost } =
    await import("../../../screens/viewer/threads-host");
  const threads: ProjectThreads = {
    state: { status: "ready", value: [shown] },
    failures: new Map(),
    refresh: () => undefined,
    put: () => undefined,
    change: () => undefined,
    control: undefined,
    setControl: () => undefined,
  };
  const moves: string[] = [];
  const { result } = renderHook(() =>
    useThreadsHost({
      session: signedIn,
      project: building,
      shown: {
        threads,
        branch,
        branchReading: false,
        thread: undefined,
        shown: undefined,
      },
      addressRef,
      newThread: { kind: "hidden" },
      follow: (href) => moves.push(href),
      onFollowAgent: (opened) => moves.push("agent " + opened),
    }),
  );
  const { panel } = result.current;
  assert.ok(panel);
  panel.onOpen(main, "main");
  panel.onOpen(threadHref, shown.branch);
  return moves;
}

test("a press on the row of the shown branch stays, and a press on another row opens it", async () => {
  const toMain = ["agent main", main];
  const toThread = ["agent " + shown.branch, threadHref];
  assert.deepEqual(
    await pressed(shown.branch, { kind: "branch", name: shown.branch }),
    toMain,
  );
  assert.deepEqual(
    await pressed(shown.branch, { kind: "pull-request", number: 8 }),
    toMain,
  );
  assert.deepEqual(
    await pressed("main", { kind: "branch", name: "main" }),
    toThread,
  );
});

test("at one commit, publication or build of a branch, its row leads back to the branch", async () => {
  assert.deepEqual(await pressed(shown.branch, undefined), [
    "agent main",
    main,
    "agent " + shown.branch,
    threadHref,
  ]);
});
