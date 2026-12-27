import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api, setCsrfToken } from "../../api/client";
import { buildPath } from "../../navigation/paths";
import { forget, seen } from "../press-doubles";

import { build } from "./build-fixtures";
import { branch, building } from "./stage-view-fixtures";
import { registerViewerModules } from "./viewer-modules";

registerViewerModules();

/** Draw a card's build request, send it, and hold its answer. */
async function sent(t: TestContext) {
  forget();
  const answer = Promise.withResolvers<Response>();
  const mock: Middleware = { onRequest: () => answer.promise };
  api.use(mock);
  setCsrfToken("test-token");
  t.after(() => {
    api.eject(mock);
    setCsrfToken("");
  });
  const { useBuildRequest } = await import("../../viewer/build-request");
  const card = renderHook(() => useBuildRequest(building, branch));
  act(() => card.result.current.send());
  return {
    leave: card.unmount,
    async answer() {
      await act(async () => {
        answer.resolve(Response.json(build({ id: "requested" })));
        await setImmediate();
      });
      return seen.pushed;
    },
  };
}

test("a build request opens its build while its card is shown", async (t) => {
  const card = await sent(t);
  assert.deepEqual(await card.answer(), [
    buildPath(building.workspaceSlug, building.slug, "requested"),
  ]);
});

test("a build request moves no reader whose card is gone", async (t) => {
  const card = await sent(t);
  card.leave();
  assert.deepEqual(await card.answer(), []);
});
