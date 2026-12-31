import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, within } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import { createElement } from "react";

import { ConfigurationProvider } from "../../../data/configuration-provider";
import { branchPath } from "../../../navigation/paths";
import { catalogueReads } from "../../../viewer/catalogue-source.web";
import type { CatalogueTransport } from "../../../viewer/catalogue-source.web";
import { CatalogueSourceContext } from "../../../viewer/source-context";
import { createCatalogueSources } from "../../../viewer/source-store";
import { forget, seen } from "../../press-doubles";
import { signedIn } from "../../session/signed-in-doubles";
import { agentEntryFixture } from "../agent-entry-fixture";
import { fixtureDetail, fixtureIndex } from "../catalogue-file-fixture";
import { building, owner } from "../stage-view-fixtures";
import { registerViewerModules } from "../viewer-modules";

/*
 * A press on the current row of the Threads panel, through the viewer screen
 * that reads the address.
 */
const session = new URL("../../../session/context.tsx", import.meta.url).href;
const sessionDouble = new URL(
  "../../session/signed-in-doubles.ts",
  import.meta.url,
).href;
declare const happyDOM: DetachedWindowAPI;

const catalogue: CatalogueTransport = async (url) => {
  const response = Response.json(
    url.pathname === "/mokly-viewer/index.json"
      ? fixtureIndex()
      : fixtureDetail("guide"),
  );
  Object.defineProperty(response, "url", { value: url.href });
  return response;
};

test("the current row keeps the reader's screen at the branch's own address, and leads back to the branch from one commit", async (t) => {
  forget();
  const app = agentEntryFixture(t, { ordinary: true });
  const headSha = "a".repeat(40);
  app.save("first", "main", headSha);
  const project = {
    ...building,
    id: app.state.branch.projectId,
    visibility: "public",
  } as const;
  const main = branchPath(project.workspaceSlug, project.slug, "main");
  const modules = registerViewerModules(new Map([[session, sessionDouble]]));
  t.after(() => modules.deregister());
  const { ViewerScreen } =
    await import("../../../screens/viewer/viewer-screen");
  const pressAt = async (commit?: string) => {
    const address = main + "/~/guide" + (commit ? "?commit=" + commit : "");
    happyDOM.setURL("https://app.example" + address);
    window.history.replaceState({ id: "current-row" }, "", address);
    const view = render(
      createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: createElement(CatalogueSourceContext.Provider, {
          value: createCatalogueSources(catalogueReads(catalogue)),
          children: createElement(ConfigurationProvider, {
            children: createElement(ViewerScreen, {
              session: signedIn,
              project,
              projectRead: {
                writeSpent: () => undefined,
                recheck: () => undefined,
              },
              workspace: owner,
              publicationRef: { kind: "branch", name: "main" },
              commit,
              onRetryWorkspace: () => undefined,
            }),
          }),
        }),
      }),
    );
    await act(async () => undefined);
    const row = within(view.getByTestId("threads-panel")).getByRole("link", {
      name: "main",
    });
    assert.equal(row.getAttribute("aria-current"), "page");
    const frame = view.container.querySelector("iframe");
    assert.ok(frame);
    await act(async () => fireEvent.click(row));
    assert.equal(view.container.querySelector("iframe"), frame);
    const { pathname, search } = window.location;
    assert.equal(pathname + search, address);
    view.unmount();
    return seen.pushed.splice(0);
  };
  assert.deepEqual(await pressAt(), []);
  assert.deepEqual(await pressAt(headSha), [main]);
});
