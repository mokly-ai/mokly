import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render, waitFor } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../../api/client";
import type { AgentFollowState } from "../../../data/agent-follow-state";
import { useSession } from "../../../session/context";
import { useBranchRetries } from "../../../viewer/agent/kept-retries";
import type { BranchRetries } from "../../../viewer/agent/kept-retries";
import { agentSession, configuration } from "../../data/agent-fixtures";
import { signedIn } from "../../session/signed-in-doubles";
import { registerViewerModules } from "../viewer-modules";

import { refused } from "./own-session";

/*
 * The app's root layout around the page of an agent session, whose retries of
 * failed turns outlive the page.
 */
registerViewerModules();

const session = agentSession();
const follow: AgentFollowState = {
  branch: { status: "loading" },
  sessions: { status: "ready", value: [session] },
  events: { sessionId: session.id, state: { status: "ready", value: [] } },
  settled: { session, events: [] },
};

/** The API knows the reader and the configuration, and is busy for the rest. */
const answering: Middleware = {
  onRequest({ schemaPath }) {
    if (schemaPath === "/v1/session") return Response.json(signedIn);
    if (schemaPath === "/v1/configuration")
      return Response.json(configuration());
    return refused("unavailable");
  },
};

test("the root layout gives a later page the messages that a Try again of an earlier page left", async (t) => {
  api.use(answering);
  t.after(() => api.eject(answering));
  const { default: RootLayout } = await import("../../../../app/_layout");
  const { routed } = await import("../../press-doubles");
  let retries: BranchRetries | undefined;
  function Thread() {
    const branch = useBranchRetries("branch", follow);
    retries = useSession().state.status === "signed-in" ? branch : undefined;
    return null;
  }
  const open = (page: string) => {
    routed.page = createElement(Thread, { key: page });
    return createElement(RootLayout);
  };
  const { rerender } = render(open("first"));
  await waitFor(() => assert.ok(retries, "the reader is signed in"));
  await act(() =>
    assert.rejects(
      retries!.run(session.id, [{ body: "Wider" }], () =>
        Promise.reject(new TypeError("The network failed.")),
      ),
    ),
  );
  rerender(open("second"));
  assert.deepEqual(retries?.rest(session.id), [{ body: "Wider" }]);
});
