import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";

import { session } from "./fixture";

/**
 * The real `SessionProvider` in a DOM keeps the signed-in key that the site
 * home reads in step with the session, as
 * docs/protocol/cloud/marketing-site.md#signed-in-readers fixes it: a session
 * read writes it, and a sign-out removes it. The API answers through this
 * file's own `fetch`, which the client takes when its module first loads.
 */
globalThis.fetch = (input: RequestInfo | URL) => {
  const method = input instanceof Request ? input.method : "GET";
  return Promise.resolve(
    method === "DELETE"
      ? new Response(null, { status: 204 })
      : new Response(JSON.stringify(session(false)), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
  );
};

test("a session read writes the signed-in key, and a sign-out removes it", async () => {
  const { SessionProvider, useSession } = await import("../../session/context");
  const { SIGNED_IN_KEY, SIGNED_IN_VALUE } =
    await import("../../session/signed-in-flag");

  let signOut: (() => Promise<void>) | undefined;
  function Probe() {
    const value = useSession();
    signOut = value.signOut;
    return createElement("output", null, value.state.status);
  }
  render(createElement(SessionProvider, null, createElement(Probe)));

  await waitFor(() => screen.getByText("signed-in"));
  assert.equal(localStorage.getItem(SIGNED_IN_KEY), SIGNED_IN_VALUE);

  await act(async () => {
    await signOut?.();
  });
  await waitFor(() => screen.getByText("signed-out"));
  assert.equal(localStorage.getItem(SIGNED_IN_KEY), null);
});
