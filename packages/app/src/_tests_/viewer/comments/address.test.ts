import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import {
  readThreadKey,
  threadHref,
  useThreadAddress,
} from "../../../viewer/comments/address";

const first = "0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b";
const second = "0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6c";
const path = "/acme/shop/branches";

afterEach(() => window.history.replaceState(null, "", "/"));

test("the key names one thread by its UUID, and another value is a correction", () => {
  assert.deepEqual(readThreadKey("?thread=" + first), {
    thread: first,
    corrected: false,
  });
  assert.deepEqual(readThreadKey("?branch=main"), {
    thread: undefined,
    corrected: false,
  });
  assert.deepEqual(readThreadKey("?thread=nope"), {
    thread: undefined,
    corrected: true,
  });
  assert.deepEqual(readThreadKey(`?thread=${first}&thread=${second}`), {
    thread: undefined,
    corrected: true,
  });
});

test("the key changes alone, and every other key stays as it was", () => {
  assert.equal(
    threadHref(path, "?branch=main&catalogueScreen=app%2Fhome", first),
    `${path}?branch=main&catalogueScreen=app%2Fhome&thread=${first}`,
  );
  assert.equal(
    threadHref(path, `?thread=${first}&branch=main`, undefined),
    `${path}?branch=main`,
  );
});

test("opening a thread pushes one entry, another thread replaces it, and the way back removes it", () => {
  window.history.replaceState(null, "", path + "?branch=main");
  const start = window.history.length;
  const { result, unmount } = renderHook(() => useThreadAddress(path));
  act(() => result.current.open(first));
  assert.equal(window.history.length, start + 1);
  assert.equal(result.current.thread, first);
  act(() => result.current.open(second));
  assert.equal(window.history.length, start + 1);
  assert.equal(result.current.thread, second);
  act(() => result.current.drop());
  assert.equal(result.current.thread, undefined);
  assert.equal(window.location.search, "?branch=main");
  unmount();
});
