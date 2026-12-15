import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render } from "@testing-library/react";
import { createElement } from "react";

import {
  ConfigurationProvider,
  useConfiguration,
} from "../../data/configuration-provider";

import { agentRequests, configuration } from "./agent-fixtures";

/*
 * The page's one configuration answer, which the viewer, its routes and
 * their waits share: one read per page load, and a new read after a failed
 * one when a surface that uses the answer mounts.
 */

const unavailable = () =>
  Response.json(
    {
      error: {
        code: "unavailable",
        reason: "unavailable",
        message: "Try again shortly.",
        request_id: "configuration",
      },
    },
    { status: 503 },
  );

type Answer = ReturnType<typeof useConfiguration>;

/**
 * Two surfaces of one page, the second of which mounts on `second`, and the
 * answer that each saw last.
 */
function page() {
  const seen = new Map<string, Answer>();
  function Surface({ name }: { name: string }) {
    seen.set(name, useConfiguration());
    return null;
  }
  const tree = (second: boolean) =>
    createElement(
      ConfigurationProvider,
      null,
      createElement(Surface, { name: "first" }),
      second ? createElement(Surface, { name: "second" }) : null,
    );
  const view = render(tree(false));
  return {
    seen,
    mountSecond: () => view.rerender(tree(true)),
  };
}

test("one configuration read per page serves every surface, also one that mounts later", async (t) => {
  const answer = configuration({ branchSandboxes: false });
  const requests = agentRequests(t, Response.json(answer));
  const shown = page();
  assert.deepEqual(shown.seen.get("first"), { status: "loading" });
  await act(async () => undefined);
  assert.deepEqual(shown.seen.get("first"), { status: "ready", value: answer });

  shown.mountSecond();
  await act(async () => undefined);
  assert.deepEqual(shown.seen.get("second"), {
    status: "ready",
    value: answer,
  });
  assert.deepEqual(
    requests.map((request) => new URL(request.url).pathname),
    ["/v1/configuration"],
  );
});

test("after a failed read, a surface that mounts reads the answer again, and the failure stays while it reads", async (t) => {
  const answer = configuration();
  const requests = agentRequests(t, unavailable(), Response.json(answer));
  const shown = page();
  await act(async () => undefined);
  assert.equal(shown.seen.get("first")?.status, "error");
  assert.equal(requests.length, 1);

  shown.mountSecond();
  // The second read has started and not answered yet.
  assert.equal(shown.seen.get("second")?.status, "error");
  await act(async () => undefined);
  assert.deepEqual(shown.seen.get("first"), { status: "ready", value: answer });
  assert.equal(requests.length, 2);
});
