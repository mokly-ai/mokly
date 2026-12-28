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

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import type { Drafts } from "../../../viewer/comments/drafts";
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
  const { DiscardQuestion } = await import("../../../viewer/comments/composer");
  const did: string[] = [];
  const drafts: Drafts = {
    text: () => "",
    set: () => undefined,
    edit: () => undefined,
    setEdit: () => undefined,
    unsent,
    clear: () => did.push("clear drafts"),
  };
  const guard = renderHook(() => useDraftGuard(router)).result.current;
  function Host() {
    const panel = usePanelOwner();
    const question = useDiscardQuestion({
      shown: true,
      guard,
      drafts,
      panel,
      clearPick: () => did.push("clear pick"),
    });
    return question.asked
      ? createElement(DiscardQuestion, question.asked)
      : null;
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
  assertSameElement(screen.queryByText("Discard this draft?"), null);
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
  assertSameElement(screen.queryByText("Discard this draft?"), null);
});

test("only the keys that name the screen and the publication make another stage", async () => {
  const { sameStage } = await import("../../../viewer/comments/discard");
  const at = (path: string) => "https://mokly.test" + path;
  const home = at("/acme/site/branches/main/~/app/home?view=all");
  assert.equal(sameStage(home, home + "&thread=1&viewport=mobile"), true);
  assert.equal(sameStage(home, at("/acme/site/branches/main/~/b")), false);
  assert.equal(sameStage(home, home.replace("/main/", "/next/")), false);
  assert.equal(sameStage(home, at("/dashboard")), false);
  // An earlier link and the address that the viewer replaces it with.
  assert.equal(
    sameStage(
      home,
      at("/acme/site/branches?branch=main&catalogueScreen=app%2Fhome"),
    ),
    true,
  );
});

test("Back to another screen asks first, and a step on the same screen does not", async () => {
  const { judgeGesture } = await import("../../../settings/gestures");
  await drawQuestion(true);
  const here = new URL(window.location.href);
  const same = new URL(here);
  same.searchParams.set("thread", "one");
  assert.equal(judgeGesture(same.href).stop, false);
  const other = new URL(here);
  other.searchParams.set("catalogueScreen", "app/settings");
  act(() => {
    assert.deepEqual(judgeGesture(other.href), { stop: true, restore: true });
  });
  assert.ok(screen.getByText("Discard this draft?"));
  assert.notEqual(window.onbeforeunload, null);
});

test("without an unsent draft, Back and a reload go at once", async () => {
  const { judgeGesture } = await import("../../../settings/gestures");
  await drawQuestion(false);
  assert.equal(judgeGesture("https://mokly.test/dashboard").stop, false);
  assert.equal(window.onbeforeunload, null);
});
