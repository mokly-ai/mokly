import "../dom";
import "../app-page";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createElement } from "react";

import { assertSameElement } from "../../../../../tests/helpers/dom_assertions";
import type { ApiReason } from "../../api/reasons";
import type { Session } from "../../api/types";
import { forget, seen } from "../press-doubles";

import { answers, project, provided, requests } from "./app-route-fixture";

/**
 * Who opens a project's viewer routes: a public project opens for a reader
 * who is not signed in, and an answer that closes the project, or a settings
 * query, sends that reader to sign in with the whole address to return to.
 */

const address = "/acme/web/branches/main/~/home?view=changes";
const signIn = (from: string) =>
  "/sign-in?returnTo=" + encodeURIComponent(from);
/** The answers that close a project to a signed-out reader. */
const closed: readonly ApiReason[] = [
  "not-found",
  "permission-denied",
  "unauthenticated",
  "session-expired",
];

beforeEach(() => {
  forget();
  requests.length = 0;
  answers.session = "unauthenticated";
  answers.project = "ready";
  window.history.replaceState(null, "", address);
});

/** The reader's way to end the session, which the drawn page passes out. */
let signOut: (() => Promise<void>) | undefined;

/** The project's viewer route, whose page says who reads it. */
async function route() {
  const { PublicProjectRoute } =
    await import("../../screens/app/project-route");
  const { useSession } = await import("../../session/context");
  function Page({ session }: { session: Session | undefined }) {
    signOut = useSession().signOut;
    return session ? "Read by a person" : "Read by a visitor";
  }
  return provided(
    createElement(PublicProjectRoute, {
      workspaceSlug: "acme",
      projectSlug: "web",
      title: "Opening your project",
      waiting: (identity) => "Waiting " + identity.kind,
      children: ({ session }) => createElement(Page, { session }),
    }),
  );
}

async function permalink() {
  const { ProjectPermalinkRoute } =
    await import("../../screens/app/permalink-route");
  return provided(
    createElement(ProjectPermalinkRoute, { projectId: project.id }),
  );
}

/** The credentials mode of each read of the project. */
const projectReads = () =>
  requests
    .filter(({ path }) => path.includes("/projects/"))
    .map(({ credentials }) => credentials);

test("a public project opens for a reader who is not signed in, whose reads carry no ended session", async () => {
  answers.session = "session-expired";
  render(await route());
  await waitFor(() => screen.getByText("Read by a visitor"));
  assert.deepEqual(seen.replaced, []);
  assert.deepEqual(projectReads(), ["omit"]);
});

test("a public pull request opens for a reader who is not signed in, by the project's slugs and by its UUID", async () => {
  window.history.replaceState(null, "", "/acme/web/pull-requests/8");
  const view = render(await route());
  await waitFor(() => screen.getByText("Read by a visitor"));
  assert.deepEqual(seen.replaced, []);
  view.unmount();
  const link = "/projects/" + project.id + "/pull-requests/8";
  window.history.replaceState(null, "", link);
  render(await permalink());
  await waitFor(() =>
    assert.deepEqual(seen.replaced, ["/acme/web/pull-requests/8"]),
  );
});

test("an answer that closes the project sends a signed-out reader to sign in with the whole address", async () => {
  for (const reason of closed) {
    forget();
    answers.project = reason;
    const view = render(await route());
    await waitFor(() => assert.deepEqual(seen.replaced, [signIn(address)]));
    assertSameElement(screen.queryByText(/^Read by/), null, reason);
    view.unmount();
  }
});

test("another failure keeps a signed-out reader on the route with Try again", async () => {
  answers.project = "unavailable";
  render(await route());
  await waitFor(() => screen.getByText("This project couldn’t load"));
  assert.deepEqual(seen.replaced, []);
  answers.project = "ready";
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => screen.getByText("Read by a visitor"));
});

test("a settings query sends a signed-out reader to sign in before any project read", async () => {
  const settings = "/acme/web?settings=account";
  window.history.replaceState(null, "", settings);
  render(await route());
  await waitFor(() => assert.deepEqual(seen.replaced, [signIn(settings)]));
  assert.deepEqual(projectReads(), []);
});

test("a signed-in reader reads with their session, and a missing project sends them to the dashboard", async () => {
  answers.session = "signed-in";
  const view = render(await route());
  await waitFor(() => screen.getByText("Read by a person"));
  assert.deepEqual(projectReads(), ["include"]);
  view.unmount();
  answers.project = "not-found";
  render(await route());
  await waitFor(() => assert.deepEqual(seen.replaced, ["/dashboard"]));
});

test("a sign-out keeps a public project open and shows nothing more of a private one", async () => {
  answers.session = "signed-in";
  const view = render(await route());
  await waitFor(() => screen.getByText("Read by a person"));
  await act(async () => signOut?.());
  await waitFor(() => screen.getByText("Read by a visitor"));
  assert.deepEqual(seen.replaced, []);
  view.unmount();

  answers.session = "signed-in";
  render(await route());
  await waitFor(() => screen.getByText("Read by a person"));
  answers.project = "not-found";
  await act(async () => signOut?.());
  assertSameElement(screen.queryByText(/^Read by/), null);
  await waitFor(() => assert.deepEqual(seen.replaced, [signIn(address)]));
});

test("a project permalink opens a public project for a signed-out reader, and sends them to sign in from a closed one", async () => {
  const link = "/projects/" + project.id + "/builds/b1?panel=history";
  window.history.replaceState(null, "", link);
  const view = render(await permalink());
  await waitFor(() =>
    assert.deepEqual(seen.replaced, ["/acme/web/builds/b1?panel=history"]),
  );
  view.unmount();
  for (const reason of closed) {
    forget();
    window.history.replaceState(null, "", link);
    answers.project = reason;
    const refused = render(await permalink());
    await waitFor(() => assert.deepEqual(seen.replaced, [signIn(link)]));
    refused.unmount();
  }
});

test("a project permalink that needs an account sends a signed-out reader to sign in with that link, before any project read", async () => {
  for (const tail of ["/settings/access", "/setup", "/builds/b1?settings=x"]) {
    forget();
    const link = "/projects/" + project.id + tail;
    window.history.replaceState(null, "", link);
    const view = render(await permalink());
    await waitFor(() => assert.deepEqual(seen.replaced, [signIn(link)]));
    view.unmount();
  }
  assert.deepEqual(projectReads(), []);
});
