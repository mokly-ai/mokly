import assert from "node:assert/strict";
import test from "node:test";

import type {
  HostState,
  LocalCheckout,
} from "../../../../desktop/src/local-bridge";
import {
  checkoutName,
  checkoutRowState,
  homeRelative,
} from "../../local/host-view";

function running(serve: Extract<HostState, { state: "running" }>["serve"]) {
  return {
    state: "running",
    version: "0.31.2",
    serve,
    branch: "main",
  } as const satisfies HostState;
}

test("the shown checkout's row says the pill's word for its host, in the tone of the pill's mark", () => {
  const cases: [string, HostState, { word: string; tone: string }][] = [
    [
      "ready serve",
      running({ state: "ready", url: "http://127.0.0.1:43127" }),
      { word: "Live", tone: "success" },
    ],
    [
      "starting serve",
      running({ state: "starting" }),
      { word: "Starting", tone: "neutral" },
    ],
    [
      "serve waiting to restart",
      running({ state: "stopped", retryInSeconds: 2 }),
      { word: "Starting", tone: "neutral" },
    ],
    [
      "starting host",
      { state: "starting" },
      { word: "Starting", tone: "neutral" },
    ],
    [
      "stopped host",
      { state: "stopped" },
      { word: "Starting", tone: "neutral" },
    ],
    [
      "failed serve",
      running({ state: "failed", retryInSeconds: 2, message: null }),
      { word: "Stopped", tone: "danger" },
    ],
    [
      "failed host",
      { state: "failed", message: "no config" },
      { word: "Stopped", tone: "danger" },
    ],
    [
      "missing CLI",
      { state: "cli-missing" },
      { word: "Stopped", tone: "neutral" },
    ],
    [
      "old CLI",
      { state: "cli-old", floor: "0.31.0", version: "0.30.0" },
      { word: "Stopped", tone: "neutral" },
    ],
    [
      "new CLI",
      { state: "cli-new", version: "0.34.0" },
      { word: "Stopped", tone: "neutral" },
    ],
  ];
  for (const [name, host, expected] of cases)
    assert.deepEqual(checkoutRowState(host, true), expected, name);
});

test("the row of another checkout whose host is stopped says Stopped, in the none mark's tone", () => {
  assert.deepEqual(checkoutRowState({ state: "stopped" }, false), {
    word: "Stopped",
    tone: "neutral",
  });
  assert.deepEqual(checkoutRowState({ state: "starting" }, false), {
    word: "Starting",
    tone: "neutral",
  });
});

function checkout(
  branch: string | null,
  host: HostState = { state: "stopped" },
): LocalCheckout {
  return {
    id: "0123456789abcdef",
    folder: "/reader/code/site/",
    branch,
    origin: null,
    host,
  };
}

test("a checkout is named by its running host's branch, else its own branch, else its folder", () => {
  const moved = {
    ...running({ state: "starting" }),
    branch: "feature/new",
  } as const;
  assert.deepEqual(checkoutName(checkout("main", moved)), {
    name: "feature/new",
    branch: true,
  });
  assert.deepEqual(checkoutName(checkout("main")), {
    name: "main",
    branch: true,
  });
  assert.deepEqual(checkoutName(checkout(null)), {
    name: "site",
    branch: false,
  });
});

test("a folder in the home folder is written from ~, and a sibling folder is not", () => {
  assert.equal(homeRelative("/reader/code/site", "/reader/"), "~/code/site");
  assert.equal(homeRelative("/reader", "/reader"), "~");
  assert.equal(
    homeRelative("/reader-other/code", "/reader"),
    "/reader-other/code",
  );
});
