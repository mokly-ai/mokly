/** A viewer whose reader can turn on Highlight components beside the host. */

import assert from "node:assert/strict";

import { act, fireEvent } from "@testing-library/react";

import { flush } from "./data_fakes.js";
import { entryInstanceKey } from "./expected_keys.js";
import {
  elementHost,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";

/** The number of frames whose highlight mask shows. */
export const masks = () =>
  document.querySelectorAll(".mbk-highlight-layer").length;

/** A viewer whose instance and element lists `hold` can keep waiting. */
export async function componentsHost(t: Parameters<typeof elementHost>[0]) {
  const mounted = hostMount();
  const hold: { instances?: Promise<void>; elements?: Promise<void> } = {};
  let measured = 0;
  mounted.listInstanceBoundaries = async () => {
    await hold.instances;
    return [
      {
        key: entryInstanceKey("action"),
        ranges: [{ id: "r-0", boxes: [visibleBox] }],
      },
    ];
  };
  mounted.listElementBoundaries = async (elements) => {
    measured += 1;
    await hold.elements;
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  const host = await elementHost(t, { mounted });
  const toggle = host.rendered.getByRole("switch", {
    name: "Highlight components",
  });
  assert.ok(toggle instanceof HTMLInputElement);
  const press = () =>
    act(async () => {
      fireEvent.click(toggle);
      await flush();
    });
  return { hold, host, measured: () => measured, mounted, press, toggle };
}
