import "../dom";

import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { act, render } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";

import type { ClientEvent, PresenceLocation } from "../../api/types";
import {
  branchPath,
  pullRequestPath,
  referencePath,
} from "../../navigation/paths";
import { screenPath } from "../../navigation/viewer-path";
import type { ViewerUrlState } from "../../viewer/selection";

import { place, tab } from "./fixture";
import {
  agentProject,
  loaded,
  project,
  reader,
  signedIn,
  startPublication,
} from "./scope-fixture";

declare const happyDOM: DetachedWindowAPI;

function places(events: readonly ClientEvent[]) {
  return events.flatMap((event) =>
    event.type === "location" ? [event.location] : [],
  );
}

test("a project page without a viewer keeps a direct member present with no place, and the reader leaves a grace after the project's pages", async () => {
  const { clock, madeOf, pages, viewerPage, settingsPage } = await loaded;
  const view = render(pages("acme/web", viewerPage(project.id, reader)));
  const [held] = madeOf(project.id);
  if (!held) throw new Error("the viewer page holds no presence");
  act(() => held.socket.open());

  view.rerender(pages("acme/web", settingsPage(signedIn)));
  act(() => clock.tick(60_000));
  assert.deepEqual(places(held.socket.sent), [place("specs/home"), null]);
  assert.equal(held.socket.listened(), true);

  view.unmount();
  act(() => clock.tick(9_999));
  assert.equal(held.socket.listened(), true);
  act(() => clock.tick(1));
  assert.equal(held.socket.listened(), false);
  assert.equal(madeOf(project.id).length, 1);
});

test("a page that reports nothing keeps the presence, and another reader or another project's address lets it go after the grace", async () => {
  const { clock, madeOf, pages, viewerPage } = await loaded;
  const view = render(pages("acme/second", viewerPage("second", reader)));
  view.rerender(pages("acme/second", null));
  act(() => clock.tick(60_000));
  const [first] = madeOf("second");
  assert.equal(first?.socket.listened(), true);

  view.rerender(pages("acme/second", viewerPage("second", "another")));
  act(() => clock.tick(9_999));
  const [, second] = madeOf("second");
  assert.deepEqual(
    [first?.socket.listened(), second?.reader, second?.socket.listened()],
    [true, "another", true],
  );
  act(() => clock.tick(1));
  assert.equal(first?.socket.listened(), false);

  view.rerender(pages("acme/other", null));
  act(() => clock.tick(9_999));
  assert.equal(second?.socket.listened(), true);
  act(() => clock.tick(1));
  assert.equal(second?.socket.listened(), false);
  view.unmount();
});

test("a reader who signs out on the project's pages leaves the presence after the grace", async () => {
  const { clock, madeOf, pages, viewerPage } = await loaded;
  const view = render(
    pages("acme/public", viewerPage("public", reader), reader),
  );
  const [held] = madeOf("public");
  if (!held) throw new Error("the viewer page holds no presence");
  act(() => clock.tick(60_000));
  assert.equal(held.socket.listened(), true);

  view.rerender(pages("acme/public", null));
  act(() => clock.tick(10_000));
  assert.equal(held.socket.listened(), false);
  view.unmount();
});

test("leaving the project's pages ends Follow, so a move of the person in the grace opens nothing when the reader comes back", async () => {
  const { clock, madeOf, openingPage, pages, presenceOf } = await loaded;
  const opened: PresenceLocation[] = [];
  const view = render(pages("acme/follow", openingPage("follow", opened)));
  const [held] = madeOf("follow");
  const presence = presenceOf("follow");
  if (!held || !presence) throw new Error("the page holds no presence");
  act(() => held.socket.open(tab("maya-1", "maya", { location: place() })));
  act(() => presence.startFollowing("maya"));
  assert.equal(presence.bar().following?.id, "maya");

  view.rerender(pages("acme/other", null));
  act(() =>
    held.socket.hear({
      type: "location",
      connection: "maya-1",
      location: place("specs/pricing"),
    }),
  );
  act(() => clock.tick(5_000));
  view.rerender(pages("acme/follow", openingPage("follow", opened)));
  assert.equal(presenceOf("follow"), presence);
  assert.deepEqual(opened, []);
  assert.equal(presence.bar().following, undefined);
  view.unmount();
});

test("a reader without member access takes no part on the project's pages", async (t) => {
  const { madeOf, pages, viewerPage, settingsPage, agentPage } = await loaded;
  const view = render(pages("acme/open", viewerPage("open", reader, false)));
  assert.deepEqual(madeOf("open"), []);
  view.unmount();

  const publicProject = { ...project, visibility: "public" as const };
  await t.test("a viewer without a session opens no presence socket", () => {
    const shown = { ...publicProject, id: "guest-viewer" };
    assert.doesNotThrow(() =>
      render(
        pages(
          "acme/guest-viewer",
          agentPage({
            live: true,
            session: undefined,
            project: shown,
            go: () => {},
            open: () => {},
          }),
        ),
      ),
    );
    assert.deepEqual(madeOf(shown.id), []);
  });
  await t.test(
    "a page without a session or a viewer opens no presence socket",
    () => {
      const shown = { ...publicProject, id: "guest-page" };
      assert.doesNotThrow(() =>
        render(pages("acme/guest-page", settingsPage(undefined, shown))),
      );
      assert.deepEqual(madeOf(shown.id), []);
    },
  );
});

test("an agent branch reports the shown commit under its own name, and its branch with no commit when live screens take over", async (t) => {
  const { madeOf, pages, agentPage, presenceOf } = await loaded;
  const go = mock.fn<(next: ViewerUrlState, push: boolean) => void>();
  const open = mock.fn<(href: string) => void>();
  const { workspaceSlug, slug } = agentProject;
  const branch = "jo/london-1234";
  const commit = startPublication.headSha;
  const previous = window.location.href;
  t.after(() => happyDOM.setURL(previous));
  happyDOM.setURL(
    "https://app.example" +
      referencePath(
        workspaceSlug,
        slug,
        { kind: "branch", name: branch },
        commit,
      ),
  );
  const view = render(
    pages(
      "acme/agent-project",
      agentPage({ live: false, session: signedIn, go, open }),
    ),
  );
  const [held] = madeOf(agentProject.id);
  const presence = presenceOf(agentProject.id);
  if (!held || !presence) throw new Error("the agent page holds no presence");
  const target = place("specs/home", commit, { branch });
  act(() => held.socket.open(tab("maya-1", "maya", { location: target })));
  act(() => presence.goTo("maya"));
  assert.deepEqual(
    go.mock.calls.map(({ arguments: [next, push] }) => [next, push]),
    [
      [
        {
          selection: {
            view: "all",
            screen: "specs/home",
            viewport: "both",
            scheme: "light",
            search: "",
            tags: [],
          },
          panel: undefined,
        },
        false,
      ],
    ],
  );
  assert.equal(open.mock.callCount(), 0);

  for (const [location, path] of [
    [
      { ...target, branch: "main", pullRequest: 7 },
      pullRequestPath(workspaceSlug, slug, 7),
    ],
    [
      { ...target, branch: "jo/live", commit: null },
      branchPath(workspaceSlug, slug, "jo/live"),
    ],
  ] as const) {
    act(() =>
      held.socket.hear({ type: "location", connection: "maya-1", location }),
    );
    act(() => presence.goTo("maya"));
    const href = open.mock.calls.at(-1)?.arguments[0];
    assert.notEqual(href, undefined);
    const arrived = new URL(href ?? "", window.location.href);
    assert.equal(arrived.pathname, screenPath(path, "specs/home"));
    assert.equal(arrived.searchParams.get("commit"), location.commit);
  }
  assert.equal(go.mock.callCount(), 1);
  assert.equal(open.mock.callCount(), 2);

  view.rerender(
    pages(
      "acme/agent-project",
      agentPage({ live: true, session: signedIn, go, open }),
    ),
  );
  assert.deepEqual(places(held.socket.sent), [
    {
      commit,
      branch,
      pullRequest: null,
      screenPath: null,
      viewport: "both",
      colorScheme: "light",
    },
    {
      commit: null,
      branch,
      pullRequest: null,
      screenPath: null,
      viewport: "both",
      colorScheme: "light",
    },
  ]);
  view.unmount();
});
