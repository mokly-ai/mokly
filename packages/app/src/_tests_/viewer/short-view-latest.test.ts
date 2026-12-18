import "../dom";

import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../api/client";
import type { Publication } from "../../api/types";
import { ConfigurationProvider } from "../../data/configuration-provider";
import {
  branchPath,
  publicationPath,
  pullRequestPath,
} from "../../navigation/paths";
import type { ViewerScreen as Screen } from "../../screens/viewer/viewer-screen";
import { catalogueReads } from "../../viewer/catalogue-source.web";
import type { CatalogueTransport } from "../../viewer/catalogue-source.web";
import { latestPollIntervalMs } from "../../viewer/latest";
import { CatalogueSourceContext } from "../../viewer/source-context";
import { createCatalogueSources } from "../../viewer/source-store";
import { forget, seen } from "../press-doubles";
import { signedIn } from "../session/signed-in-doubles";

import {
  fixtureDetail,
  fixtureIndex,
  fixtureRemovedDetail,
} from "./catalogue-file-fixture";
import { removed } from "./fixtures";
import { pullNumber, referenceEntryFixture } from "./reference-entry-fixture";
import { building, owner } from "./stage-view-fixtures";
import { registerViewerModules } from "./viewer-modules";

const session = new URL("../../session/context.tsx", import.meta.url).href;
const sessionDouble = new URL(
  "../session/signed-in-doubles.ts",
  import.meta.url,
).href;
declare const happyDOM: DetachedWindowAPI;

type ScreenProps = Parameters<typeof Screen>[0];

/** Where the catalogue fixture's comparison keeps the removed screen's file. */
const removedFile =
  "/mokly-viewer/diffs/generations/" +
  "c".repeat(64) +
  "/entries/product/browse/home/retired.json";

/**
 * Open the viewer route at `href` with the route's own props, and give the
 * origin of the catalogue that its stage frames.
 */
async function openViewer(
  t: TestContext,
  href: string,
  props: Pick<ScreenProps, "project" | "publicationId" | "publicationRef">,
) {
  forget();
  happyDOM.setURL(new URL(href, "https://app.example").href);
  window.history.replaceState({ id: "viewer-route" }, "", href);
  const measure = Element.prototype.getBoundingClientRect;
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      return this.classList.contains("fo-viewer-bar-probe")
        ? new DOMRect(0, 0, 1, 1)
        : measure.call(this);
    },
  );
  const modules = registerViewerModules(new Map([[session, sessionDouble]]));
  t.after(() => modules.deregister());
  const { ViewerScreen } = await import("../../screens/viewer/viewer-screen");

  const indexes: string[] = [];
  const files = new Map([
    ["/mokly-viewer/index.json", fixtureIndex()],
    ["/mokly-viewer/entries/guide.json", fixtureDetail("guide")],
    [removedFile, fixtureRemovedDetail(removed.snapshotId)],
  ]);
  const fetchCatalogue: CatalogueTransport = async (url) => {
    if (url.pathname === "/mokly-viewer/index.json") indexes.push(url.origin);
    assert.match(url.origin, /^https:\/\/p-[a-z0-9]+\.catalogues\.example$/);
    const file = files.get(url.pathname);
    const response =
      file === undefined
        ? new Response(null, { status: 404 })
        : Response.json(file);
    Object.defineProperty(response, "url", { value: url.href });
    return response;
  };
  // The package reads a removed record's previous version with the global
  // fetch, which answers from the same files and never reaches the network.
  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      return fetchCatalogue(url, init ?? {});
    },
  );
  const view = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(CatalogueSourceContext.Provider, {
        value: createCatalogueSources(catalogueReads(fetchCatalogue)),
        children: createElement(ConfigurationProvider, {
          children: createElement(ViewerScreen, {
            session: signedIn,
            projectRead: {
              writeSpent: () => undefined,
              recheck: () => undefined,
            },
            workspace: owner,
            onRetryWorkspace: () => undefined,
            ...props,
          }),
        }),
      }),
    }),
  );
  t.after(view.unmount);
  await act(async () => undefined);
  return {
    view,
    /** The origin of each catalogue index that the stage read, in order. */
    indexes,
    origin() {
      const frame = view.container.querySelector("iframe");
      return frame ? new URL(frame.src).origin : undefined;
    },
    async viewLatest() {
      const name = "View latest";
      assert.equal(view.queryAllByRole("button", { name }).length, 1);
      await act(async () =>
        fireEvent.click(view.getByRole("button", { name })),
      );
    },
  };
}

/** The query of a screen whose detail the catalogue double serves. */
const guide = "?catalogueScreen=guide";

function projectOf(projectId: string) {
  return { ...building, id: projectId, visibility: "public" } as const;
}

test("a branch address shows the new publication in place and drops only the snapshot", async (t) => {
  const read = Promise.withResolvers<Response>();
  let publicationReads = 0;
  const http: Middleware = {
    onRequest({ schemaPath, params }) {
      if (
        schemaPath ===
          "/v1/projects/{projectId}/publications/{publicationId}" &&
        params.path?.publicationId === "p2"
      ) {
        publicationReads += 1;
        return read.promise;
      }
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  const app = referenceEntryFixture(t);
  const project = projectOf(app.projectId);
  const ref = { kind: "branch", name: "main" } as const;
  const first = app.publish("p1", ref);
  const { pathname } = new URL(
    branchPath(project.workspaceSlug, project.slug, ref.name),
    "https://app.example",
  );
  // Each pair other than the snapshot is in a form that a rebuilt query would
  // change: a screen path with bare slashes, the default viewport, an encoded
  // space, and the default scheme, which is light when the browser states no
  // preference.
  const search =
    "?branch=main&catalogueScreen=product/browse/home/retired" +
    `&catalogueSnapshot=${removed.snapshotId}` +
    "&viewport=both&from=one%20two&scheme=light";
  const viewer = await openViewer(t, pathname + search, {
    project,
    publicationRef: ref,
  });
  // The removed screen's previous version draws no frame here, so the pill's
  // commit and the catalogue reads say which publication shows.
  const pill = ({ headSha }: Publication) => {
    assert.ok(headSha);
    const name = new RegExp(headSha.slice(0, 7));
    return viewer.view.queryAllByRole("button", { name }).length;
  };
  assert.equal(pill(first), 1);
  assert.deepEqual(viewer.indexes, [first.catalogueUrl]);
  assert.equal(window.location.search, search);
  const latestButtons = () =>
    viewer.view.queryAllByRole("button", { name: "View latest" }).length;
  assert.equal(latestButtons(), 0);

  const latest = app.publish("p2", ref);
  const entries = window.history.length;
  const push = t.mock.method(window.history, "pushState");
  await app.tick(60_000);
  assert.equal(publicationReads, 1);
  assert.equal(latestButtons(), 0);
  assert.equal(pill(first), 1);
  assert.deepEqual(viewer.indexes, [first.catalogueUrl]);
  assert.equal(window.location.search, search);

  await act(async () => {
    const selected = search.replace("viewport=both", "viewport=desktop");
    // The browser address changes before the viewer receives the new selection.
    History.prototype.replaceState.call(
      window.history,
      window.history.state,
      "",
      pathname + selected,
    );
    read.resolve(Response.json(latest));
  });

  assert.equal(pill(latest), 1);
  assert.equal(pill(first), 0);
  assert.deepEqual(viewer.indexes, [first.catalogueUrl, latest.catalogueUrl]);
  assert.equal(latestButtons(), 0);
  assert.deepEqual(seen.pushed, []);
  assert.equal(push.mock.callCount(), 0);
  assert.equal(window.location.pathname, pathname);
  assert.equal(
    window.location.search,
    "?branch=main&catalogueScreen=product/browse/home/retired&viewport=desktop&from=one%20two&scheme=light",
  );
  assert.equal(window.history.length, entries);
});

test("a pull request address polls its pull request, not its branch", async (t) => {
  const app = referenceEntryFixture(t);
  const project = projectOf(app.projectId);
  const ref = { kind: "pull-request", number: pullNumber } as const;
  const first = app.publish("p1", ref);
  const pathname = pullRequestPath(
    project.workspaceSlug,
    project.slug,
    ref.number,
  );
  const viewer = await openViewer(t, pathname + guide, {
    project,
    publicationRef: ref,
  });
  assert.equal(viewer.origin(), first.catalogueUrl);

  const latest = app.publish("p2", ref);
  await app.tick(60_000);

  assert.equal(viewer.origin(), latest.catalogueUrl);
  assert.equal(window.location.pathname, pathname);
  // The entry's read, the checks when P1 shows and one minute later, the
  // read of P2, and the check when P2 shows all use the pull request.
  assert.deepEqual(app.reads, [
    "pull-requests",
    "publication:p1",
    "pull-requests",
    "pull-requests",
    "publication:p2",
    "pull-requests",
  ]);
});

test("View latest on a publication address opens the new publication's address", async (t) => {
  const app = referenceEntryFixture(t);
  const project = projectOf(app.projectId);
  const ref = { kind: "branch", name: "main" } as const;
  const first = app.publish("p1", ref);
  const href = publicationPath(project.workspaceSlug, project.slug, first.id);
  const viewer = await openViewer(t, href + guide, {
    project,
    publicationId: first.id,
  });
  assert.equal(viewer.origin(), first.catalogueUrl);

  app.publish("p2", ref);
  await app.tick(latestPollIntervalMs);
  await viewer.viewLatest();

  assert.deepEqual(seen.pushed, [
    publicationPath(project.workspaceSlug, project.slug, "p2"),
  ]);
});
