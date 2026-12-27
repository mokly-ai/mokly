import "../dom";

import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { act, render } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";

import type { ClientEvent } from "../../api/types";
import type { ViewSandbox } from "../../data/view-sandboxes";
import { writeAddress } from "../../navigation/address";
import { claimNavigation, newNavigation } from "../../navigation/navigation-id";
import { referencePath } from "../../navigation/paths";
import type { ViewerEntry } from "../../viewer/entry";
import type { ViewerUrlState } from "../../viewer/selection";
import { publication } from "../viewer/fixtures";

import { commit, otherCommit, place, tab } from "./fixture";
import { loaded, project } from "./scope-fixture";

declare const happyDOM: DetachedWindowAPI;

const branch = place().branch;
const reference = { kind: "branch", name: branch } as const;

/** The stored screens of the branch's head, at the commit of the fixture. */
const stored: ViewerEntry = {
  kind: "publication",
  publication: publication({ projectId: project.id, branch, headSha: commit }),
};

function sandbox(headSha: string): ViewSandbox {
  return {
    id: "view-sandbox",
    projectId: project.id,
    reference,
    commit: headSha,
    headSha,
    sandbox: { state: "running", step: null, link: null },
  };
}

function places(events: readonly ClientEvent[]) {
  return events.flatMap((event) =>
    event.type === "location" ? [event.location] : [],
  );
}

/** The project's viewer page at the branch's own address, with no commit. */
async function onBranch(t: { after: (done: () => void) => void }) {
  const { clock, madeOf, pages, presenceOf, stagePage } = await loaded;
  const go =
    mock.fn<
      (next: ViewerUrlState, push: boolean, navigation: string) => void
    >();
  // The guard of the viewer claims the address as it asks the router.
  const open = mock.fn(claimNavigation);
  const previous = window.location.href;
  t.after(() => happyDOM.setURL(previous));
  happyDOM.setURL(
    "https://app.example" + referencePath("acme", "web", reference),
  );
  const page = (entry: ViewerEntry) =>
    pages("acme/web", stagePage(entry, { go, open }));
  const view = render(page(stored));
  t.after(() => {
    view.unmount();
    act(() => clock.tick(10_000));
  });
  const held = madeOf(project.id).at(-1);
  const presence = presenceOf(project.id);
  if (!held || !presence) throw new Error("the page holds no presence");
  return {
    go,
    open,
    held,
    presence,
    show: (entry: ViewerEntry) => view.rerender(page(entry)),
    /** The project's route shows no viewer, as while it reads the project. */
    leave: () => view.rerender(pages("acme/web", null)),
  };
}

test("Go to opens a place in place, with no commit in the address, when the stage shows the same screens on the same reference", async (t) => {
  const { go, open, held, presence } = await onBranch(t);
  act(() =>
    held.socket.open(
      tab("maya-1", "maya", { location: place("specs/pricing", commit) }),
    ),
  );
  act(() => presence.goTo("maya"));
  assert.equal(open.mock.callCount(), 0);
  assert.deepEqual(
    go.mock.calls.map(({ arguments: [next, push] }) => [next, push]),
    [
      [
        {
          selection: {
            view: "all",
            screen: "specs/pricing",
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
});

test("Follow keeps going while the view sandbox of the commit that it opened starts, and the page sends no place until the live screens show", async (t) => {
  const { go, open, held, presence, show } = await onBranch(t);
  const target = place("specs/pricing", otherCommit);
  act(() => held.socket.open(tab("maya-1", "maya", { location: target })));
  act(() => presence.startFollowing("maya"));
  const href = open.mock.calls[0]?.arguments[0];
  if (href === undefined) throw new Error("Follow opened no address");
  show({ kind: "loading" });
  act(() => window.history.pushState(null, "", href));
  show({
    kind: "view-sandbox",
    reference,
    commit: otherCommit,
    sandbox: { kind: "starting" },
  });
  assert.equal(presence.bar().following?.id, "maya");
  assert.equal(places(held.socket.sent).at(-1), null);

  show({
    kind: "view-sandbox",
    reference,
    commit: otherCommit,
    sandbox: { kind: "live", sandbox: sandbox(otherCommit) },
  });
  assert.equal(presence.bar().following?.id, "maya");
  assert.deepEqual(places(held.socket.sent).at(-1), target);

  const next = place("specs/team", otherCommit);
  act(() =>
    held.socket.hear({
      type: "location",
      connection: "maya-1",
      location: next,
    }),
  );
  assert.deepEqual(
    go.mock.calls.map((call) => call.arguments[0].selection.screen),
    ["specs/team"],
  );
  assert.equal(open.mock.callCount(), 1);
});

test("a move of the followed person while the next page loads opens nothing, whether the viewer resolves the address or its route reads the project", async (t) => {
  type Page = Awaited<ReturnType<typeof onBranch>>;
  const cases: [string, (page: Page) => void][] = [
    ["the viewer resolves", ({ show }) => show({ kind: "loading" })],
    ["the route reads the project", ({ leave }) => leave()],
  ];
  for (const [name, load] of cases)
    await t.test(name, async (t) => {
      const page = await onBranch(t);
      const { go, open, held, presence, show } = page;
      const home = place(null, commit);
      act(() => held.socket.open(tab("maya-1", "maya", { location: home })));
      act(() => presence.startFollowing("maya"));
      load(page);
      act(() =>
        held.socket.hear({
          type: "location",
          connection: "maya-1",
          location: place("specs/pricing", commit),
        }),
      );
      show({ kind: "loading" });
      assert.equal(presence.bar().following?.id, "maya");
      show({
        kind: "publication",
        publication: publication({
          projectId: project.id,
          branch: "other",
          headSha: otherCommit,
        }),
      });
      assert.equal(presence.bar().following, undefined);
      assert.deepEqual([go.mock.callCount(), open.mock.callCount()], [0, 0]);
    });
});

test("the reader's own page stops Follow while the page that Follow opened loads, also when both open the same address", async (t) => {
  const { open, held, presence, show } = await onBranch(t);
  const target = place("specs/pricing", otherCommit);
  act(() => held.socket.open(tab("maya-1", "maya", { location: target })));
  act(() => presence.startFollowing("maya"));
  const href = String(open.mock.calls[0]?.arguments[0]);
  show({ kind: "loading" });
  act(() => window.history.pushState(null, "", href));
  assert.equal(presence.bar().following?.id, "maya");

  act(() => window.history.pushState(null, "", href));
  show({
    kind: "publication",
    publication: publication({
      projectId: project.id,
      branch,
      headSha: otherCommit,
    }),
  });
  assert.deepEqual(places(held.socket.sent).at(-1), target);
  assert.equal(presence.bar().following, undefined);
});

test("Follow writes its own place in the address of the shown page, and the reader's press on another screen stops it", async (t) => {
  const { go, held, presence } = await onBranch(t);
  go.mock.mockImplementation((next, _push, navigation) =>
    writeAddress(
      window.location.pathname +
        "?catalogueScreen=" +
        String(next.selection.screen),
      true,
      navigation,
    ),
  );
  const hears = (screenPath: string) =>
    act(() =>
      held.socket.hear({
        type: "location",
        connection: "maya-1",
        location: place(screenPath, commit),
      }),
    );
  act(() => held.socket.open(tab("maya-1", "maya", { location: place(null) })));
  act(() => presence.startFollowing("maya"));
  hears("specs/pricing");
  hears("specs/team");
  assert.equal(presence.bar().following?.id, "maya");
  assert.equal(go.mock.callCount(), 2);

  const [pricing] = go.mock.calls[0].arguments;
  act(() => go(pricing, false, newNavigation()));
  assert.equal(presence.bar().following, undefined);
});
