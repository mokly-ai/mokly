import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import { createElement } from "react";

import { ConfigurationProvider } from "../../data/configuration-provider";
import { branchPath } from "../../navigation/paths";
import { catalogueReads } from "../../viewer/catalogue-source.web";
import type { CatalogueTransport } from "../../viewer/catalogue-source.web";
import { CatalogueSourceContext } from "../../viewer/source-context";
import { createCatalogueSources } from "../../viewer/source-store";
import { forget, seen } from "../press-doubles";
import { signedIn } from "../screens/account/connect-desktop-doubles";

import { agentEntryFixture } from "./agent-entry-fixture";
import { fixtureDetail, fixtureIndex } from "./catalogue-file-fixture";
import { building, owner } from "./stage-view-fixtures";
import { registerViewerModules } from "./viewer-modules";

const session = new URL("../../session/context.tsx", import.meta.url).href;
const sessionDouble = new URL(
  "../screens/account/connect-desktop-doubles.ts",
  import.meta.url,
).href;
declare const happyDOM: DetachedWindowAPI;

test("View latest on an agent branch opens the new publication at the same address", async (t) => {
  forget();
  const app = agentEntryFixture(t);
  const first = app.save("first");
  const project = {
    ...building,
    id: app.state.branch.projectId,
    visibility: "public",
  } as const;
  const branch = app.state.branch.name;
  const address = new URL(
    branchPath(project.workspaceSlug, project.slug, branch),
    "https://app.example",
  );
  address.searchParams.set("catalogueScreen", "guide");
  address.searchParams.set("viewport", "desktop");
  address.searchParams.set("from", "review");
  const { pathname, search } = address;
  happyDOM.setURL(address.href);
  window.history.replaceState({ id: "agent-route" }, "", address.href);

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

  const origins = new Set([first.catalogueUrl]);
  const index = fixtureIndex();
  const detail = fixtureDetail("guide");
  const fetchCatalogue: CatalogueTransport = async (url, init) => {
    assert.ok(origins.has(url.origin), url.href);
    assert.equal(init.credentials, "omit");
    const response =
      url.pathname === "/mokly-viewer/index.json"
        ? Response.json(index)
        : url.pathname === "/mokly-viewer/entries/guide.json"
          ? Response.json(detail)
          : new Response(null, { status: 404 });
    Object.defineProperty(response, "url", { value: url.href });
    return response;
  };
  const view = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(CatalogueSourceContext.Provider, {
        value: createCatalogueSources(catalogueReads(fetchCatalogue)),
        children: createElement(ConfigurationProvider, {
          children: createElement(ViewerScreen, {
            session: signedIn,
            project,
            projectRead: {
              writeSpent: () => undefined,
              recheck: () => undefined,
            },
            workspace: owner,
            publicationRef: { kind: "branch", name: branch },
            onRetryWorkspace: () => undefined,
          }),
        }),
      }),
    }),
  );
  await act(async () => undefined);
  const previewOrigin = () => {
    const frame = view.container.querySelector("iframe");
    return frame ? new URL(frame.src).origin : undefined;
  };
  assert.equal(previewOrigin(), first.catalogueUrl);
  assert.equal(window.location.pathname, pathname);
  assert.equal(window.location.search, search);

  await app.open();
  const latest = app.save("latest");
  origins.add(latest.catalogueUrl);
  await app.notice("agent-branch", app.state.branch.id);
  assert.equal(previewOrigin(), first.catalogueUrl);
  const name = "View latest";
  assert.equal(view.queryAllByRole("button", { name }).length, 1);
  await act(async () => fireEvent.click(view.getByRole("button", { name })));

  assert.equal(previewOrigin(), latest.catalogueUrl);
  assert.deepEqual(seen.pushed, []);
  assert.equal(window.location.pathname, pathname);
  assert.equal(window.location.search, search);
});
