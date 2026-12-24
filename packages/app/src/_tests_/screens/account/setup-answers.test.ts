import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import type { Workspace } from "../../../api/types";
import { registerViewerModules } from "../../viewer/viewer-modules";

/**
 * The answers of one setup form around a slow create, over this file's own
 * `fetch`, which the API client takes when its module first loads. The answer
 * of each create waits until the test gives it.
 */
registerViewerModules();

const reader = "01994f10-0000-7000-8000-000000000011";

const workspace: Workspace = {
  id: "01994f10-0000-7000-8000-000000000044",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "free",
  githubInstallationState: "absent",
  version: 1,
};

let created = Promise.withResolvers<Response>();

globalThis.fetch = async (input: RequestInfo | URL) => {
  const request = input instanceof Request ? input : new Request(input);
  return request.method === "POST"
    ? created.promise
    : Response.json({ slug: "site" });
};

beforeEach(() => {
  created = Promise.withResolvers();
  window.sessionStorage.clear();
});

/** Open the CLI form's answers, as the form does each time it mounts. */
async function open() {
  const { useSetupAnswers } =
    await import("../../../screens/account/setup-answers");
  return act(async () =>
    renderHook(() =>
      useSetupAnswers({
        form: "cli",
        userId: reader,
        workspace,
        repositoryName: (typed) => typed,
      }),
    ),
  );
}

/** Name `repository`, send its create, and leave before the answer. */
async function createAndLeave(repository: string) {
  const form = await open();
  await act(async () => form.result.current.setRepository(repository));
  const creating = form.result.current.create({ repository });
  form.unmount();
  return async () => {
    created.resolve(Response.json({ slug: "site" }));
    await creating;
  };
}

test("a late create keeps the newer answers of a form that opened again", async () => {
  const answer = await createAndLeave("gitlab.com/acme/first");
  const again = await open();
  await act(async () =>
    again.result.current.setRepository("gitlab.com/acme/second"),
  );
  await answer();
  again.unmount();

  const later = await open();
  assert.equal(later.result.current.repository, "gitlab.com/acme/second");
});

test("a late create forgets the answers it sent, also after the form opened again", async () => {
  const answer = await createAndLeave("gitlab.com/acme/first");
  const again = await open();
  assert.equal(again.result.current.repository, "gitlab.com/acme/first");
  await answer();
  again.unmount();

  const later = await open();
  assert.equal(later.result.current.repository, "");
});
