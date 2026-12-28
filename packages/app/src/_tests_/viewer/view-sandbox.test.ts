import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../api/errors";
import type { ViewSandbox } from "../../data/view-sandboxes";
import type { ViewSandboxStage } from "../../viewer/view-sandbox";
import {
  needsResume,
  readIntervalMs,
  refusedStage,
  viewSandboxStage,
} from "../../viewer/view-sandbox";
import { carried } from "../error-data-fixtures";

/*
 * The stage of a reference's view sandbox, as `viewer-chrome-live-stage.md`
 * gives it: the start's steps until serve is ready on an online link, the
 * live screens then and over an offline link of a running sandbox, the
 * failed card for a lost sandbox, and one card for each refused start.
 */

type Sandbox = ViewSandbox["sandbox"];
const ready = { id: "link", online: true, serve: "ready" } as const;

function viewSandbox(sandbox: Sandbox): ViewSandbox {
  return {
    id: "019a0000-0000-7000-8000-0000000000a1",
    projectId: "project",
    reference: { kind: "branch", name: "topic" },
    commit: null,
    headSha: "72d6047e8b1c5a93f0d24e6b7a1c8f35e09d4b21",
    sandbox,
  };
}

test("the live screens show once serve is ready on the online link of a running sandbox", () => {
  const answer = viewSandbox({ state: "running", step: null, link: ready });
  assert.deepEqual(viewSandboxStage(answer), { kind: "live", sandbox: answer });
});

test("the start's steps show until serve is ready after the install", () => {
  const cases: Sandbox[] = [
    { state: "starting", step: "cloning", link: null },
    { state: "starting", step: "installing", link: null },
    // Serve of the template's CLI is ready before the install ends, and the
    // CLI selection after the install can replace it.
    { state: "starting", step: "installing", link: ready },
    { state: "starting", step: null, link: ready },
    { state: "running", step: null, link: { ...ready, serve: "starting" } },
    { state: "running", step: null, link: { ...ready, online: false } },
    { state: "paused", step: null, link: null },
  ];
  for (const sandbox of cases) {
    const answer = viewSandbox(sandbox);
    assert.deepEqual(
      viewSandboxStage(answer),
      { kind: "starting", sandbox: answer },
      JSON.stringify(sandbox),
    );
  }
});

test("live screens over stored screens stay through a serve replacement and an offline link, and fail when serve stops or the sandbox stops running", () => {
  const live = viewSandboxStage(
    viewSandbox({ state: "running", step: null, link: ready }),
  );
  const stays: Sandbox[] = [
    { state: "running", step: null, link: { ...ready, serve: "starting" } },
    { state: "running", step: null, link: { ...ready, online: false } },
  ];
  for (const sandbox of stays) {
    const answer = viewSandbox(sandbox);
    assert.deepEqual(
      viewSandboxStage(answer, live, "shown"),
      { kind: "live", sandbox: answer },
      JSON.stringify(sandbox),
    );
  }
  const fails: Sandbox[] = [
    { state: "running", step: null, link: { ...ready, serve: "stopped" } },
    { state: "paused", step: null, link: null },
    { state: "lost", step: null, link: null },
  ];
  for (const sandbox of fails)
    assert.deepEqual(
      viewSandboxStage(viewSandbox(sandbox), live, "shown"),
      { kind: "failed" },
      JSON.stringify(sandbox),
    );
});

test("before the viewer shows live screens over stored screens, a pause waits for the resume, and a stopped serve and a lost sandbox fail", () => {
  const live = viewSandboxStage(
    viewSandbox({ state: "running", step: null, link: ready }),
  );
  const answers: [Sandbox, ViewSandboxStage["kind"]][] = [
    [{ state: "paused", step: null, link: null }, "starting"],
    [
      { state: "running", step: null, link: { ...ready, online: false } },
      "live",
    ],
    [
      { state: "running", step: null, link: { ...ready, serve: "stopped" } },
      "failed",
    ],
    [{ state: "lost", step: null, link: null }, "failed"],
  ];
  for (const [sandbox, kind] of answers)
    assert.equal(
      viewSandboxStage(viewSandbox(sandbox), live, "opening").kind,
      kind,
      JSON.stringify(sandbox),
    );
});

test("the live screens stay while the link of a running sandbox is offline", () => {
  const live = viewSandboxStage(
    viewSandbox({ state: "running", step: null, link: ready }),
  );
  const offline = viewSandbox({
    state: "running",
    step: null,
    link: { ...ready, online: false },
  });
  assert.deepEqual(viewSandboxStage(offline, live), {
    kind: "live",
    sandbox: offline,
  });
  // A sandbox that pauses leaves the live screens for its resume.
  const paused = viewSandbox({ state: "paused", step: null, link: null });
  assert.equal(viewSandboxStage(paused, live).kind, "starting");
});

test("a lost sandbox shows the failed card", () => {
  assert.deepEqual(
    viewSandboxStage(viewSandbox({ state: "lost", step: null, link: null })),
    { kind: "failed" },
  );
});

function refusal(reason: string, data?: unknown): ApiError {
  return new ApiError({
    code: "failed-precondition",
    reason,
    message: "Refused.",
    requestId: "request-" + reason,
    status: 409,
    ...(data === undefined ? {} : { data }),
  });
}

test("a refused start shows the card of its reason", () => {
  const spent = carried["agent-minutes-spent"];
  assert.deepEqual(refusedStage(refusal("agent-minutes-spent", spent)), {
    kind: "minutes",
    spent,
  });
  assert.deepEqual(refusedStage(refusal("permission-denied")), {
    kind: "repository",
  });
  const ineligible = refusal("view-sandbox-ineligible");
  assert.deepEqual(refusedStage(ineligible), {
    kind: "failed",
    error: ineligible,
  });
  // A failure that is no API answer still shows the failed card.
  assert.equal(refusedStage(new Error("offline")).kind, "failed");
});

test("only a paused sandbox waits for the start route's resume", () => {
  const stage = (state: Sandbox["state"]) =>
    viewSandboxStage(viewSandbox({ state, step: null, link: null }));
  assert.equal(needsResume(stage("paused")), true);
  for (const state of ["starting", "running", "lost"] as const)
    assert.equal(needsResume(stage(state)), false, state);
  assert.equal(needsResume({ kind: "starting" }), false);
});

test("a read without a socket follows a start every 3 seconds, and the rest every minute", () => {
  assert.equal(readIntervalMs({ kind: "starting" }), 3_000);
  const live = viewSandboxStage(
    viewSandbox({ state: "running", step: null, link: ready }),
  );
  assert.equal(readIntervalMs(live), 60_000);
  assert.equal(readIntervalMs({ kind: "failed" }), 60_000);
});
