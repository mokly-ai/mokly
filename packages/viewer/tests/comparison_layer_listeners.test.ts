import assert from "node:assert/strict";
import { test } from "node:test";

import { withMembers } from "../../../tests/helpers/document_members.js";
import { listenToLayerDocument } from "../src/shell/comparison_layer_listeners.js";

/** A layer document: the events that the listeners hear, and its fonts. */
function layerDocument(): EventTarget & { fonts: EventTarget } {
  const members = { fonts: new EventTarget() };
  return withMembers(new EventTarget(), members) as EventTarget &
    typeof members;
}

test("a wheel that the canvas takes is no reader action of a layer document, and any other wheel is", () => {
  const doc = layerDocument();
  // The canvas input of a frame that is not active cancels the plain wheel
  // and stops it before the document's listeners.
  const take = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  doc.addEventListener("wheel", take, { capture: true });
  let actions = 0;
  const listeners = listenToLayerDocument(doc as unknown as Document, {
    acted: () => (actions += 1),
    changed: () => undefined,
    keyed: () => undefined,
    parsed: () => undefined,
    scrolled: () => undefined,
  });
  try {
    doc.dispatchEvent(new Event("wheel", { bubbles: true, cancelable: true }));
    assert.equal(actions, 0);
    doc.removeEventListener("wheel", take, { capture: true });
    doc.dispatchEvent(new Event("wheel", { bubbles: true, cancelable: true }));
    assert.equal(actions, 1);
  } finally {
    listeners.release();
  }
});
