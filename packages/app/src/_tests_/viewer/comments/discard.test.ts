import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { createElement } from "react";

import type { Drafts } from "../../../viewer/comments/content";
import { usePanelOwner } from "../../../viewer/panel-owner";

/*
 * A change of the screen or of the publication while a draft is unsent asks
 * first: Keep writing keeps the draft and makes no change, and Discard drops
 * the drafts and makes the change.
 */
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return {
        url: new URL("../../press-doubles.ts", import.meta.url).href,
        shortCircuit: true,
      };
    return next(specifier, context);
  },
});

const router = { push: (href: string) => pushed.push(href) };
const pushed: string[] = [];

test("without a question, the guard makes each change at once, and the same screen always passes", async () => {
  const { useDraftGuard } = await import("../../../viewer/comments/discard");
  const did: string[] = [];
  const { result } = renderHook(() => useDraftGuard(router));
  result.current.hold(() => did.push("change"));
  result.current.ask(() => did.push("asked"));
  const go = result.current.screenGo(
    (next: { selection: { screen?: string } }) =>
      did.push("go " + String(next.selection.screen)),
    "app/home",
  );
  go({ selection: { screen: "app/home" } }, false);
  go({ selection: { screen: "app/settings" } }, false);
  assert.deepEqual(did, ["change", "go app/home", "asked"]);
});

async function drawQuestion(unsent: boolean) {
  const { useDiscardQuestion, useDraftGuard } =
    await import("../../../viewer/comments/discard");
  const did: string[] = [];
  const drafts: Drafts = {
    text: () => "",
    set: () => undefined,
    unsent,
    clear: () => did.push("clear drafts"),
  };
  const guard = renderHook(() => useDraftGuard(router)).result.current;
  function Host() {
    const panel = usePanelOwner();
    const question = useDiscardQuestion({
      guard,
      drafts,
      panel,
      clearPick: () => did.push("clear pick"),
    });
    return createElement("div", null, question.above);
  }
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(Host),
    }),
  );
  return { guard, did };
}

test("an unsent draft asks first, and Keep writing makes no change", async () => {
  const { guard, did } = await drawQuestion(true);
  act(() => guard.hold(() => did.push("change")));
  assert.ok(screen.getByText("Discard this draft?"));
  fireEvent.click(screen.getByRole("button", { name: "Keep writing" }));
  assert.equal(screen.queryByText("Discard this draft?"), null);
  assert.deepEqual(did, []);
});

test("Discard drops the drafts and the pick, then makes the change", async () => {
  const { guard, did } = await drawQuestion(true);
  act(() => guard.hold(() => did.push("change")));
  fireEvent.click(screen.getByRole("button", { name: "Discard" }));
  assert.deepEqual(did, ["clear drafts", "clear pick", "change"]);
});

test("with no unsent draft, the change goes at once", async () => {
  const { guard, did } = await drawQuestion(false);
  act(() => guard.hold(() => did.push("change")));
  assert.deepEqual(did, ["change"]);
  assert.equal(screen.queryByText("Discard this draft?"), null);
});
