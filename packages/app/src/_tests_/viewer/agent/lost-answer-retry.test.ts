import assert from "node:assert/strict";
import { test } from "node:test";

import { registerViewerModules } from "../viewer-modules";

import { drawnStop, first, second } from "./stopped-retry-fixture";

/*
 * A Try again of a failed turn whose answer is lost after Mokly took the
 * message, and a Stop in another window.
 */
registerViewerModules();

test("no message waits for Try again when a Stop in another window came after a message whose answer was lost", async (t) => {
  const { page, stopElsewhere, state } = await drawnStop(t);
  await page.retryTurn();
  page.does();
  stopElsewhere();
  await page.refuse("unavailable");
  await page.read();
  assert.deepEqual(state(), { send: "Send", sent: [first], stops: 0 });
});

test("the messages after one whose answer was lost still wait for Try again after a later Stop in another window, also when a read got only the start of the log", async (t) => {
  const { page, stopElsewhere, cutLog } = await drawnStop(t);
  await page.retryTurn();
  page.does();
  cutLog()();
  await page.refuse("unavailable");
  await page.read();
  cutLog(Infinity)();
  stopElsewhere();
  await page.read();
  await page.send();
  assert.deepEqual(page.sent, [first, second]);
});

test("a Stop in another window between two lost answers to the same message leaves the rest for Try again", async (t) => {
  const { page, stopElsewhere, state } = await drawnStop(t);
  await page.retryTurn();
  page.does();
  stopElsewhere();
  await page.refuse("unavailable");
  await page.send();
  page.does();
  await page.refuse("unavailable");
  await page.read();
  assert.equal(state().send, "Try again");
});

test("a Stop in another window leaves the rest for Try again while the log can still show a later send of the message whose answer was lost", async (t) => {
  const { page, stopElsewhere, sendElsewhere, cutLog } = await drawnStop(t);
  await page.retryTurn();
  page.does();
  await page.read();
  stopElsewhere();
  cutLog()();
  sendElsewhere(first);
  await page.read();
  await page.refuse("unavailable");
  cutLog(Infinity)();
  await page.read();
  await page.send();
  assert.deepEqual(page.sent, [first, second]);
});

test("a Stop that the window read before a Try again does not end it, also when a later viewer read only the start of the log", async (t) => {
  const { page, stopElsewhere, sendElsewhere, cutLog } = await drawnStop(t);
  const cut = cutLog();
  sendElsewhere(first);
  stopElsewhere();
  await page.read();
  cut();
  await page.openThreads("two", "one");
  await page.retryTurn();
  await page.refuse("unavailable");
  cutLog(Infinity)();
  await page.read();
  await page.send();
  await page.take();
  assert.deepEqual(page.sent, [first, first, second]);
});
