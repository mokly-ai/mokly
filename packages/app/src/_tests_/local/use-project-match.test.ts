import "../dom";

import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import { transportError, unexpectedError } from "../../api/errors";
import type { ProjectMatchRepository } from "../../local/project-match";
import { useProjectMatch } from "../../local/use-project-match";
import { SessionProvider } from "../../session/context";
import { signedIn } from "../session/signed-in-doubles";

const checkout: ProjectMatchRepository = {
  origin: { host: "github.com", owner: "Owner", name: "Project" },
  configPath: "mokly.config.json",
};

function stubApi(
  t: TestContext,
  onRequest: NonNullable<Middleware["onRequest"]>,
) {
  const middleware = { onRequest };
  api.use(middleware);
  t.after(() => api.eject(middleware));
}

async function mountMatch() {
  const view = renderHook(() => useProjectMatch(checkout), {
    wrapper: SessionProvider,
  });
  await act(async () => undefined);
  return view;
}

test("a signed-out reader does not read projects", async (t) => {
  const calls: string[] = [];
  stubApi(t, ({ schemaPath }) => {
    calls.push(schemaPath);
    return Response.json(
      { error: { code: "unauthenticated", reason: "unauthenticated" } },
      { status: 401 },
    );
  });
  const { result } = await mountMatch();
  assert.deepEqual(result.current, { status: "signed-out" });
  assert.deepEqual(calls, ["/v1/session"]);
});

test("a session transport error reports offline and can retry the session", async (t) => {
  const calls: string[] = [];
  stubApi(t, ({ schemaPath }) => {
    calls.push(schemaPath);
    throw transportError("no-session-response");
  });
  const { result } = await mountMatch();
  const failure = result.current;
  assert.equal(failure.status, "offline");
  await act(async () => failure.retry());
  assert.deepEqual(calls, ["/v1/session", "/v1/session"]);
});

test("a project transport error reports offline and can retry the project read", async (t) => {
  const calls: string[] = [];
  stubApi(t, ({ schemaPath }) => {
    calls.push(schemaPath);
    if (schemaPath === "/v1/session") return Response.json(signedIn);
    if (calls.length === 2) throw transportError("no-project-response");
    return Response.json({ items: [], nextCursor: null });
  });
  const { result } = await mountMatch();
  const failure = result.current;
  assert.equal(failure.status, "offline");
  await act(async () => failure.retry());
  assert.deepEqual(result.current, { status: "none" });
  assert.deepEqual(calls, [
    "/v1/session",
    "/v1/account/projects",
    "/v1/account/projects",
  ]);
});

test("a failure other than a transport error keeps the error and offers retry", async (t) => {
  const error = unexpectedError();
  const calls: string[] = [];
  stubApi(t, ({ schemaPath }) => {
    calls.push(schemaPath);
    if (schemaPath === "/v1/session") return Response.json(signedIn);
    throw error;
  });
  const { result } = await mountMatch();
  const failure = result.current;
  assert.equal(failure.status, "failed");
  assert.equal(failure.error, error);
  await act(async () => failure.retry());
  assert.deepEqual(calls, [
    "/v1/session",
    "/v1/account/projects",
    "/v1/account/projects",
  ]);
});
