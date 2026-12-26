import "../dom";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import { createElement } from "react";

import { ConfigurationProvider } from "../../data/configuration-provider";
import { branchPath } from "../../navigation/paths";
import { catalogueReads } from "../../viewer/catalogue-source.web";
import type { CatalogueTransport } from "../../viewer/catalogue-source.web";
import { latestPollIntervalMs } from "../../viewer/latest";
import { CatalogueSourceContext } from "../../viewer/source-context";
import { createCatalogueSources } from "../../viewer/source-store";
import { signedIn } from "../session/signed-in-doubles";

import { agentEntryFixture } from "./agent-entry-fixture";
import { fixtureDetail, fixtureIndex } from "./catalogue-file-fixture";
import { building, owner } from "./stage-view-fixtures";
import { registerViewerModules } from "./viewer-modules";

declare const happyDOM: DetachedWindowAPI;

async function open(t: TestContext, agent = false) {
  const app = agentEntryFixture(t, { ordinary: !agent });
  const first = app.save("first", undefined, "a".repeat(40));
  const project = {
    ...building,
    id: app.state.branch.projectId,
    visibility: "public",
  } as const;
  const branch = app.state.branch.name;
  const alias = branchPath(project.workspaceSlug, project.slug, branch);
  const address = new URL(alias + "/~/guide", "https://app.example");
  happyDOM.setURL(address.href);
  window.history.replaceState({ id: "ordinary-route" }, "", address.href);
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
  const session = new URL("../../session/context.tsx", import.meta.url).href;
  const sessionDouble = new URL(
    "../session/signed-in-doubles.ts",
    import.meta.url,
  ).href;
  const modules = registerViewerModules(new Map([[session, sessionDouble]]));
  t.after(() => modules.deregister());
  const { ViewerScreen } = await import("../../screens/viewer/viewer-screen");
  const held = Promise.withResolvers<boolean>();
  let asked = false;
  let newestOrigin: string | null = null;
  const fetchCatalogue: CatalogueTransport = async (url) => {
    if (url.origin === newestOrigin && url.pathname.includes("index.json")) {
      asked = true;
      if (!(await held.promise)) return new Response(null, { status: 503 });
    }
    const response =
      url.pathname === "/mokly-viewer/index.json"
        ? Response.json(fixtureIndex())
        : Response.json(
            fixtureDetail(
              url.pathname.endsWith("/product.json") ? "product" : "guide",
            ),
          );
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
  t.after(view.unmount);
  await act(async () => undefined);
  if (agent) await app.open();
  const origin = () => {
    const frame = view.container.querySelector("iframe");
    return frame ? new URL(frame.src).origin : undefined;
  };
  const pill = () =>
    view.getByTestId("viewer-publication").getAttribute("aria-label");
  const latest = () => view.getByRole("button", { name: "View latest" });
  const clickLatest = () => act(async () => fireEvent.click(latest()));
  return {
    view,
    origin,
    pill,
    clickLatest,
    async begin() {
      const next = app.save("next", undefined, "b".repeat(40));
      newestOrigin = next.catalogueUrl;
      if (agent) await app.notice("agent-branch", app.state.branch.id);
      else await app.tick(latestPollIntervalMs);
      assert.equal(origin(), first.catalogueUrl);
      await clickLatest();
      assert.equal(asked, true);
      return next;
    },
    release: (ready = true) => act(async () => held.resolve(ready)),
    alias,
    branch,
    first,
  };
}

test("View latest keeps the old commit in the pill until the new screens install", async (t) => {
  const viewer = await open(t);
  const next = await viewer.begin();
  assert.equal(viewer.origin(), viewer.first.catalogueUrl);
  assert.equal(viewer.pill(), `${viewer.branch}, aaaaaaa`);
  assert.ok(
    viewer.view
      .getAllByRole("status")
      .some((status) => status.textContent === "bbbbbbb getting ready"),
  );
  await viewer.release();
  assert.equal(viewer.origin(), next.catalogueUrl);
  assert.equal(viewer.pill(), `${viewer.branch}, bbbbbbb`);
});

test("an unsent draft cancels a pending View latest and the next press asks", async (t) => {
  const viewer = await open(t);
  await act(async () =>
    fireEvent.click(viewer.view.getByRole("tab", { name: "Comments" })),
  );
  const box = () => {
    const field = viewer.view.getByRole("textbox");
    assert.ok(field instanceof HTMLTextAreaElement);
    return field;
  };
  assert.equal(box().value, "");
  await viewer.begin();
  await act(async () =>
    fireEvent.change(box(), { target: { value: "Keep the old draft" } }),
  );
  assert.equal(box().value, "Keep the old draft");

  await viewer.release();
  assert.equal(box().value, "Keep the old draft");
  assert.equal(viewer.origin(), viewer.first.catalogueUrl);
  await viewer.clickLatest();
  assert.ok(viewer.view.getByText("Discard this draft?"));
});

test("Back to another screen cancels a pending View latest", async (t) => {
  const viewer = await open(t);
  await act(async () =>
    window.history.pushState(
      window.history.state,
      "",
      viewer.alias + "/~/product",
    ),
  );
  await viewer.begin();
  await act(async () => window.history.back());
  assert.equal(window.location.pathname, viewer.alias + "/~/guide");
  assert.equal(viewer.pill(), `${viewer.branch}, aaaaaaa`);
  assert.ok(viewer.view.getByRole("button", { name: "View latest" }));
  await viewer.release();
  assert.equal(viewer.origin(), viewer.first.catalogueUrl);
});

test("an agent branch keeps its old screens and View latest when the new catalogue fails", async (t) => {
  const viewer = await open(t, true);
  await viewer.begin();
  await viewer.release(false);
  assert.equal(viewer.origin(), viewer.first.catalogueUrl);
  assert.equal(viewer.pill(), `${viewer.branch}, aaaaaaa`);
  assert.ok(viewer.view.getByRole("button", { name: "View latest" }));
});
