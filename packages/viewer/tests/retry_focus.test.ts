import assert from "node:assert/strict";
import { test } from "node:test";

import { RetryFocus } from "../src/shell/retry_focus.js";

interface FakeDocument {
  activeElement: unknown;
  body: unknown;
}

/**
 * One element of a fake document, which counts the focus that it takes. As in
 * a browser, an element that does not show or that is inert takes none.
 */
function fakeElement(document: FakeDocument, shows = true) {
  const element = {
    focused: 0,
    inert: false,
    isConnected: true,
    shows,
    ownerDocument: document,
    getClientRects: () => (element.isConnected && element.shows ? [{}] : []),
    focus() {
      if (element.inert || !element.getClientRects().length) return;
      element.focused += 1;
      document.activeElement = element;
    },
    remove() {
      element.isConnected = false;
    },
  };
  return element as unknown as typeof element & HTMLElement;
}

/** A failed state whose focused Try again the reader presses. */
function pressed() {
  const body = {};
  const document: FakeDocument = { activeElement: body, body };
  const focus = new RetryFocus();
  let retried = 0;
  const button = fakeElement(document);
  button.focus();
  focus.retry(() => (retried += 1))!();
  // React removes the button, so focus falls back to the body.
  document.activeElement = body;
  return { body, document, focus, retried: () => retried };
}

/** React detaches the ref of the status, then removes the status. */
function leave(focus: RetryFocus, document: FakeDocument) {
  focus.status(null);
  document.activeElement = document.body;
}

/** A pressed Try again whose status took focus and left: the content is next. */
function waitingForContent() {
  const state = pressed();
  state.focus.status(fakeElement(state.document));
  leave(state.focus, state.document);
  return state;
}

test("Try again focuses the status, then the first element of the content", () => {
  const { document, focus, retried } = pressed();
  assert.equal(retried(), 1);
  const status = fakeElement(document);
  focus.status(status);
  assert.equal(status.focused, 1);
  leave(focus, document);
  const first = fakeElement(document);
  const second = fakeElement(document);
  focus.content(first);
  focus.content(second);
  assert.deepEqual([first.focused, second.focused], [1, 0]);
  // A later content commit takes no focus.
  document.activeElement = document.body;
  focus.content(first);
  assert.equal(first.focused, 1);
});

test("content that commits while the status shows waits until the status leaves", () => {
  const { document, focus } = pressed();
  focus.status(fakeElement(document));
  const content = fakeElement(document);
  focus.content(content);
  assert.equal(content.focused, 0);
  leave(focus, document);
  focus.content(content);
  assert.equal(content.focused, 1);
});

test("after the reader moved focus during the load, the content takes none", () => {
  const { document, focus } = pressed();
  focus.status(fakeElement(document));
  fakeElement(document).focus();
  // The element that the reader chose leaves too, so focus is on the body.
  document.activeElement = document.body;
  leave(focus, document);
  const content = fakeElement(document);
  focus.content(content);
  assert.equal(content.focused, 0);
});

test("a status and content without Try again take no focus", () => {
  const body = {};
  const document: FakeDocument = { activeElement: body, body };
  const focus = new RetryFocus();
  const status = fakeElement(document);
  focus.status(status);
  leave(focus, document);
  const content = fakeElement(document);
  focus.content(content);
  assert.deepEqual([status.focused, content.focused], [0, 0]);
  assert.equal(focus.retry(undefined), undefined);
});

test("a first element that takes no focus yet keeps the step, and takes focus once it can", () => {
  const { document, focus } = waitingForContent();
  // Two held frames claim the step: only the first one keeps it.
  const first = fakeElement(document);
  const later = fakeElement(document);
  focus.claim(first);
  focus.claim(later);
  // The later frame takes input first.
  focus.content(later);
  assert.deepEqual([first.focused, later.focused], [0, 0]);
  focus.content(first);
  assert.deepEqual([first.focused, later.focused], [1, 0]);
});

test("a claimed element takes no focus after the reader moved focus, and the step ends", () => {
  const { document, focus } = waitingForContent();
  const first = fakeElement(document);
  focus.claim(first);
  const chosen = fakeElement(document);
  chosen.focus();
  focus.content(first);
  assert.equal(first.focused, 0);
  assert.equal(document.activeElement, chosen);
  // The element that the reader chose leaves, so focus is on the body again.
  document.activeElement = document.body;
  focus.content(first);
  assert.equal(first.focused, 0);
});

test("the element that replaces a claimed element that left the page takes the claim", () => {
  const { document, focus } = waitingForContent();
  const first = fakeElement(document);
  focus.claim(first);
  // The frame loads changed bytes in a new element while it is held.
  first.remove();
  const replacement = fakeElement(document);
  focus.claim(replacement);
  const later = fakeElement(document);
  focus.content(later);
  focus.content(replacement);
  assert.deepEqual([later.focused, replacement.focused], [0, 1]);
});

test("a first element that takes no focus leaves the step to the first one that does", () => {
  const { document, focus } = waitingForContent();
  const hidden = fakeElement(document, false);
  const inert = fakeElement(document);
  inert.inert = true;
  const first = fakeElement(document);
  const second = fakeElement(document);
  focus.content(hidden);
  focus.content(inert);
  focus.content(first);
  focus.content(second);
  assert.deepEqual([hidden.focused, first.focused, second.focused], [0, 1, 0]);
});

test("an element that does not show claims no step, also after its claim", () => {
  const { document, focus } = waitingForContent();
  const hidden = fakeElement(document, false);
  const first = fakeElement(document);
  const second = fakeElement(document);
  focus.claim(hidden);
  // The reader shows the hidden one, which made no claim while it was hidden.
  hidden.shows = true;
  focus.claim(first);
  focus.claim(second);
  focus.content(second);
  assert.equal(second.focused, 0);
  // The reader's window narrows, and the compact layout hides the first one.
  first.shows = false;
  focus.claim(second);
  focus.content(second);
  assert.deepEqual([hidden.focused, first.focused, second.focused], [0, 0, 1]);
});
