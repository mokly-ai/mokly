import "../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { act, render } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";

import type { ClientEvent, PresenceLocation, Project } from "../../api/types";
import type { ReaderPlace } from "../../presence/store";
import { session } from "../session/fixture";

import { place, publication, tab } from "./fixture";

// The scope and the hooks read the document's presence from `./document`. It
// resolves to the double, whose presence runs on the test's clock.
const double = new URL("./document-double.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier === "./document" &&
      context.parentURL?.includes("/src/presence/")
    )
      return { url: double, shortCircuit: true };
    return next(specifier, context);
  },
});

const signedIn = session(false);
const reader = signedIn.user.id;

/** A project that the reader can request builds of, so a member of it. */
const project: Project = {
  id: "project",
  workspaceId: "workspace",
  workspaceSlug: "acme",
  slug: "web",
  name: "Web",
  repository: "acme/web",
  configPath: "mokly.config.json",
  visibility: "private",
  requireApproval: false,
  canAdmin: false,
  publishingAllowed: true,
  automaticBuilds: false,
  buildsAvailable: true,
  canRequestBuilds: true,
  version: 1,
};

const onHome: ReaderPlace = { publication, location: place("specs/home") };

/** The project's pages over the double, loaded once the hook is in place. */
async function load() {
  const { clock, documentPresence, made } = await import("./document-double");
  const { ProjectPresenceScope } = await import("../../presence/scope");
  const { PresenceWithoutPlace } = await import("../../presence/page");
  const { usePresencePage, usePresencePlace, useProjectPresence } =
    await import("../../presence/use-presence");

  /** A viewer page of a project, which reports the screen it shows. */
  function ViewerPage(props: {
    projectId: string;
    viewer: string;
    member: boolean;
  }) {
    const { projectId, viewer, member } = props;
    usePresencePlace(useProjectPresence(projectId, viewer, member), onHome);
    return null;
  }

  /** A viewer page that also opens each place that presence asks it to. */
  function OpeningPage(props: {
    projectId: string;
    opened: PresenceLocation[];
  }) {
    const presence = useProjectPresence(props.projectId, reader, true);
    usePresencePage(presence, onHome, (at) => props.opened.push(at));
    return null;
  }

  return {
    clock,
    /** The reader's presence of a project, held or still in its grace. */
    presenceOf: (projectId: string) => documentPresence.peek(projectId, reader),
    /** Each presence that the registry made of a project, in order. */
    madeOf: (projectId: string) =>
      made.filter((entry) => entry.projectId === projectId),
    /** The project's layout over one page, at an address of a project. */
    pages: (address: string, page: ReactNode) =>
      createElement(ProjectPresenceScope, { project: address, children: page }),
    viewerPage: (projectId: string, viewer: string, member = true) =>
      createElement(ViewerPage, { projectId, viewer, member }),
    openingPage: (projectId: string, opened: PresenceLocation[]) =>
      createElement(OpeningPage, { projectId, opened }),
    settingsPage: () =>
      createElement(PresenceWithoutPlace, { session: signedIn, project }),
  };
}

const loaded = load();

function places(events: readonly ClientEvent[]) {
  return events.flatMap((event) =>
    event.type === "location" ? [event.location] : [],
  );
}

test("a project page without a viewer keeps the reader present with no place, and the reader leaves a grace after the project's pages", async () => {
  const { clock, madeOf, pages, viewerPage, settingsPage } = await loaded;
  const view = render(pages("acme/web", viewerPage(project.id, reader)));
  const [held] = madeOf(project.id);
  if (!held) throw new Error("the viewer page holds no presence");
  act(() => held.socket.open());

  view.rerender(pages("acme/web", settingsPage()));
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

test("a reader without member access takes no part on the project's pages", async () => {
  const { madeOf, pages, viewerPage } = await loaded;
  const view = render(pages("acme/open", viewerPage("open", reader, false)));
  assert.deepEqual(madeOf("open"), []);
  view.unmount();
});
