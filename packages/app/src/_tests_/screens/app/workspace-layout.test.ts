import "../../dom";

import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { render } from "@testing-library/react";
import { createElement } from "react";

import { forget, seen } from "../../press-doubles";
import { setPageAddress } from "../../viewer/local-serve-fixture";
import { registerViewerModules } from "../../viewer/viewer-modules";

async function mountWorkspace(t: TestContext, pathname: string) {
  setPageAddress(t, `https://app.example.test${pathname}`);
  const modules = registerViewerModules();
  t.after(() => modules.deregister());
  const { default: Layout } =
    await import("../../../../app/[workspace]/_layout");
  forget();
  return render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(Layout),
    }),
  );
}

for (const pathname of [
  "/local/0123456789abcdef/settings/access",
  "/local/-/new",
]) {
  test(`the workspace layout shows not-found before its child can render at ${pathname}`, async (t) => {
    const view = await mountWorkspace(t, pathname);
    assert.equal(
      view.queryByRole("heading", { name: "Page not found" })?.textContent,
      "Page not found",
    );
    assert.equal(seen.slots, 0);
  });
}

test("the workspace layout renders its child for /local-team/-/new", async (t) => {
  const view = await mountWorkspace(t, "/local-team/-/new");
  assert.equal(
    view.queryByText("Workspace child")?.textContent,
    "Workspace child",
  );
  assert.equal(seen.slots, 1);
});
