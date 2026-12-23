import "../../dom";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { ToastProvider } from "@firna/ui/toast";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../../api/client";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { SessionProvider } from "../../../session/context";
import type { PaletteInput } from "../../../viewer/panels/command-palette";
import type { PaletteTab } from "../../../viewer/panels/palette-tabs";
import { apiFailure } from "../../api-responses";
import { repositoryRoot } from "../../root";

import { actionInput, index } from "./palette-fixtures";

/**
 * The command palette mounted in a DOM, on the tabs that read nothing: the
 * text typed in one tab's field stays in the next tab's field, because the
 * search is the palette's, not the tab's, and a row that chooses draws and
 * takes its press as a control.
 */

/**
 * The API is busy for every read, such as the page's configuration, so no
 * read reaches the network.
 */
const busy: Middleware = {
  onRequest() {
    const { status, body } = apiFailure("unavailable");
    return new Response(body, {
      status,
      headers: { "content-type": "application/json" },
    });
  },
};
before(() => api.use(busy));
after(() => api.eject(busy));

/** The palette's input on `tab`, over a ready catalogue. */
function input(tab: PaletteTab, actions = actionInput()): PaletteInput {
  const nothing = () => undefined;
  return {
    tab,
    tabHref: (to) => "/acme/catalogue/main?panel=" + to,
    onTab: nothing,
    onClose: nothing,
    projectId: "project",
    place: {
      workspaceSlug: "acme",
      projectSlug: "catalogue",
      onFollow: nothing,
    },
    history: {},
    screens: { status: "ready", index },
    selected: undefined,
    onSelectScreen: nothing,
    actions,
  };
}

/** The palette in the providers that the viewer screen gives it. */
async function drawn(tab: PaletteTab, actions = actionInput()) {
  const { CommandPalette } =
    await import("../../../viewer/panels/command-palette");
  return createElement(SharedUiThemeProvider, {
    theme: paletteUiTheme("light"),
    children: createElement(ConfigurationProvider, {
      children: createElement(SessionProvider, {
        children: createElement(ToastProvider, {
          children: createElement(CommandPalette, {
            input: input(tab, actions),
          }),
        }),
      }),
    }),
  });
}

/** The palette's search field, which each tab draws. */
function field(): HTMLInputElement {
  return screen.getByRole("combobox") as HTMLInputElement;
}

test("a change of the palette's tab keeps the typed text", async () => {
  const { rerender } = render(await drawn("screens"));
  // The configuration read settles before the reader types.
  await act(async () => undefined);
  fireEvent.change(field(), { target: { value: "browse" } });
  assert.equal(field().value, "browse");
  rerender(await drawn("actions"));
  assert.equal(field().value, "browse");
  rerender(await drawn("screens"));
  assert.equal(field().value, "browse");
});

// Catches a row that chooses drawn as plain text, which shows the text cursor
// over its label, where a row that leads somewhere shows its link's pointer.
test("an action's row that chooses shows the pointer over its label, and a press on it chooses", async (t) => {
  const sheet = document.createElement("style");
  sheet.textContent = readFileSync(
    resolve(repositoryRoot, "docs/mockups/styles/controls.css"),
    "utf8",
  );
  document.head.append(sheet);
  t.after(() => sheet.remove());
  const schemes: string[] = [];
  render(
    await drawn(
      "actions",
      actionInput({ onTheme: (scheme) => schemes.push(scheme) }),
    ),
  );
  await act(async () => undefined);
  const label = screen.getByText("Switch to dark theme");
  assert.equal(getComputedStyle(label).cursor, "pointer");
  fireEvent.click(label);
  assert.deepEqual(schemes, ["dark"]);
});
