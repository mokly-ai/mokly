import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { render } from "@testing-library/react";
import { createElement, Fragment } from "react";

import type { ViewerSlots } from "../../../viewer/host";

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

/*
 * While a pick of a part runs, its prompt stands in the publication pill's
 * place in the bar's centre slot, and the compact bar hides More. The host
 * tabs come in the order Comments, then Agent.
 */
async function drawBar(slots: ViewerSlots, compact: boolean) {
  const { packageSlots } = await import("../../../viewer/bar");
  const { CompactBarProvider } = await import("../../../viewer/bar-width");
  const composed = packageSlots(slots);
  render(
    createElement(CompactBarProvider, {
      compact,
      labels: true,
      children: createElement(
        Fragment,
        null,
        composed?.topBarCenter,
        composed?.topBarEnd,
      ),
    }),
  );
  return composed;
}

const slots: ViewerSlots = {
  publication: "Pill",
  more: "More",
};

test("the pick's prompt takes the pill's place, and the compact bar hides More", async () => {
  await drawBar({ ...slots, pick: "Prompt" }, true);
  assert.equal(document.body.textContent, "Prompt");
  document.body.replaceChildren();
  await drawBar(slots, true);
  assert.equal(document.body.textContent, "PillMore");
});

test("the host tabs are Comments, then Agent", async () => {
  const tab = (id: string) => ({ id, label: id, icon: null, content: null });
  const composed = await drawBar(
    { ...slots, agent: tab("agent"), comments: tab("comments") },
    false,
  );
  assert.deepEqual(
    composed?.hostTabs?.map((item) => item.id),
    ["comments", "agent"],
  );
});
