import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { SlotInput } from "../../../screens/viewer/slots";
import "../../server-render";

import { slotInput, slots } from "./slot-input";

test("the full bar draws the cloud of a machine, and More holds its status on the compact bar", async () => {
  const { viewerSlots, barPlacement } = await slots();
  const input = await slotInput({ pullRequest: null });
  assert.equal(viewerSlots(input).cloud, undefined);
  const cloud = {
    machine: { state: "running", showing: "live" },
    canWake: false,
  } as const;
  const { packageSlots } = await import("../../../viewer/bar");
  const { CompactBarProvider } = await import("../../../viewer/bar-width");
  const end = (compact: boolean) =>
    renderToStaticMarkup(
      createElement(CompactBarProvider, {
        compact,
        labels: true,
        children: packageSlots(
          viewerSlots({ ...input, cloud, placement: barPlacement(compact) }),
        )?.topBarEnd,
      }),
    );
  const full = end(false);
  const at = (part: string) => full.indexOf(part);
  assert.ok(at("Cloud machine, Running") > 0);
  assert.ok(at("Cloud machine, Running") < at("History"));
  assert.equal(end(true).includes("Cloud machine"), false);
  const { MoreRows, moreItems } =
    await import("../../../screens/viewer/more-menu");
  const rows = (more: SlotInput) =>
    renderToStaticMarkup(
      createElement(MoreRows, {
        input: more,
        rows: moreItems({ ...more, projects: true }),
      }),
    );
  const compact = { ...input, placement: barPlacement(true) };
  const more = rows({ ...compact, cloud });
  assert.ok(more.indexOf("Cloud machine") > 0);
  assert.ok(more.indexOf("Cloud machine") < more.indexOf("History"));
  assert.equal(rows(compact).includes("Cloud machine"), false);
});
