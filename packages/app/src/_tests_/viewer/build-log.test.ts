import assert from "node:assert/strict";
import { test } from "node:test";

import {
  emptyLog,
  keptTailBytes,
  outputLines,
  receiveWindow,
  windowFull,
} from "../../viewer/build-log";

import { chunk, logWindow } from "./build-fixtures";

test("windows append in order and continue after the last sequence", () => {
  let view = receiveWindow(
    emptyLog,
    logWindow([chunk(1, "a\n"), chunk(2, "b\n")]),
  );
  view = receiveWindow(view, logWindow([chunk(3, "c\n")]));
  assert.deepEqual(
    view.chunks.map((held) => held.sequence),
    [1, 2, 3],
  );
  assert.equal(view.after, 3);
  // A window with nothing new keeps where the reader is.
  view = receiveWindow(view, logWindow([], { nextAfter: 3, complete: true }));
  assert.equal(view.after, 3);
  assert.equal(view.complete, true);
});

test("a chunk already held is not held twice", () => {
  const first = receiveWindow(emptyLog, logWindow([chunk(1, "a\n")]));
  const again = receiveWindow(
    first,
    logWindow([chunk(1, "a\n"), chunk(2, "b\n")]),
  );
  assert.deepEqual(
    again.chunks.map((held) => held.sequence),
    [1, 2],
  );
});

test("a newer attempt replaces the output of the older one", () => {
  const older = receiveWindow(emptyLog, logWindow([chunk(1, "first try\n")]));
  const newer = receiveWindow(
    older,
    logWindow([chunk(9, "second try\n", { attempt: 2 })]),
  );
  assert.equal(newer.attempt, 2);
  assert.deepEqual(outputLines(newer), [{ kind: "ink", text: "second try" }]);
  // A late chunk of the older attempt is not shown over the newer one.
  const late = receiveWindow(newer, logWindow([chunk(10, "late\n")]));
  assert.deepEqual(outputLines(late), [{ kind: "ink", text: "second try" }]);
});

test("each output line belongs to one stream", () => {
  const view = receiveWindow(
    emptyLog,
    logWindow([
      chunk(1, "$ npm ci\n", { stream: "system" }),
      chunk(2, "added 1 pack"),
      chunk(3, "age\nwarn: old\n", { stream: "stderr" }),
      chunk(4, "partial"),
      chunk(5, "exit 0\n", { stream: "system" }),
      chunk(6, "one\n\nthree\n"),
    ]),
  );
  assert.deepEqual(outputLines(view), [
    { kind: "system", text: "$ npm ci" },
    { kind: "ink", text: "added 1 pack" },
    { kind: "ink", text: "age" },
    { kind: "ink", text: "warn: old" },
    { kind: "ink", text: "partial" },
    { kind: "system", text: "exit 0" },
    { kind: "ink", text: "one" },
    { kind: "ink", text: "" },
    { kind: "ink", text: "three" },
  ]);
});

test("a run of redraws folds into its newest text", () => {
  const view = receiveWindow(
    emptyLog,
    logWindow([
      chunk(1, "Loading configuration…\rLoading configuration (347ms)\n"),
      chunk(
        2,
        "Rendering catalogue…\rRendering catalogue · 1 of 3 documents\r" +
          "Rendering catalogue · 2 of 3 documents\rRendering catalogue (1.2s)\n",
      ),
    ]),
  );
  assert.deepEqual(outputLines(view), [
    { kind: "ink", text: "Loading configuration (347ms)" },
    { kind: "ink", text: "Rendering catalogue (1.2s)" },
  ]);
});

test("a redraw split over two chunks replaces the open line", () => {
  let view = receiveWindow(
    emptyLog,
    logWindow([chunk(1, "Rendering catalogue · 1 of 3 documents\r")]),
  );
  view = receiveWindow(
    view,
    logWindow([chunk(2, "Rendering catalogue · 2 of 3 documents\r")]),
  );
  assert.deepEqual(outputLines(view), [
    { kind: "ink", text: "Rendering catalogue · 2 of 3 documents" },
  ]);
  // The text after the carriage return can itself arrive in two chunks.
  view = receiveWindow(
    view,
    logWindow([chunk(3, "Rendering catalogue (1."), chunk(4, "2s)\n")]),
  );
  assert.deepEqual(outputLines(view), [
    { kind: "ink", text: "Rendering catalogue (1.2s)" },
  ]);
});

test("a carriage return before a newline ends the line in a chunk and across two", () => {
  const view = receiveWindow(
    emptyLog,
    logWindow([
      chunk(1, "first draft\rfirst line\r"),
      chunk(2, "\nsecond line\r\nthird line\n"),
    ]),
  );
  assert.deepEqual(outputLines(view), [
    { kind: "ink", text: "first line" },
    { kind: "ink", text: "second line" },
    { kind: "ink", text: "third line" },
  ]);
});

test("a line of the other stream ends a waiting redraw and keeps the log's order", () => {
  const view = receiveWindow(
    emptyLog,
    logWindow([
      chunk(1, "Rendering catalogue · 1 of 3 documents\r"),
      chunk(2, "warning: slow screen\n", { stream: "stderr" }),
      chunk(
        3,
        "Rendering catalogue · 2 of 3 documents\r" +
          "Rendering catalogue · 3 of 3 documents\r",
      ),
    ]),
  );
  assert.deepEqual(outputLines(view), [
    { kind: "ink", text: "Rendering catalogue · 1 of 3 documents" },
    { kind: "ink", text: "warning: slow screen" },
    { kind: "ink", text: "Rendering catalogue · 3 of 3 documents" },
  ]);
  // A chunk of the other stream that held only terminal escapes has no text,
  // so the redraw after it still replaces the waiting line.
  const quiet = receiveWindow(
    emptyLog,
    logWindow([
      chunk(1, "Rendering catalogue · 1 of 3 documents\r"),
      chunk(2, "", { stream: "stderr" }),
      chunk(3, "Rendering catalogue · 2 of 3 documents\r"),
    ]),
  );
  assert.deepEqual(outputLines(quiet), [
    { kind: "ink", text: "Rendering catalogue · 2 of 3 documents" },
  ]);
});

test("a stopped redraw keeps its last text", () => {
  const view = receiveWindow(
    emptyLog,
    logWindow(
      [
        chunk(
          1,
          "Receiving objects:  48% (1031/2148)\r" +
            "Receiving objects:  73% (1569/2148)\r",
          { stream: "stderr" },
        ),
      ],
      { complete: true },
    ),
  );
  assert.deepEqual(outputLines(view), [
    { kind: "ink", text: "Receiving objects:  73% (1569/2148)" },
  ]);
});

for (const [name, first, last, latest] of [
  ["trailing", "first count\r", "last count\r", "last count"],
  ["leading", "\rcount 1", "\rcount 2", "count 2"],
]) {
  test(`${name} carriage returns redraw counts without erasing a warning`, () => {
    const view = receiveWindow(
      emptyLog,
      logWindow([
        chunk(1, "warning: slow screen", { stream: "stderr" }),
        chunk(2, first),
        chunk(3, last),
      ]),
    );
    assert.deepEqual(outputLines(view), [
      { kind: "ink", text: "warning: slow screen" },
      { kind: "ink", text: latest },
    ]);
  });
}

test("a system line after a waiting redraw starts a line of its own", () => {
  const view = receiveWindow(
    emptyLog,
    logWindow([
      chunk(1, "$ mokly publish\n", { stream: "system" }),
      chunk(2, "Rendering catalogue · 2 of 3 documents\r"),
      chunk(3, "stopped at the time limit\n", { stream: "system" }),
    ]),
  );
  assert.deepEqual(outputLines(view), [
    { kind: "system", text: "$ mokly publish" },
    { kind: "ink", text: "Rendering catalogue · 2 of 3 documents" },
    { kind: "system", text: "stopped at the time limit" },
  ]);
});

test("one line marks where retained output was dropped", () => {
  const elision = { afterSequence: 2, bytes: 1_412_866 };
  const view = receiveWindow(
    emptyLog,
    logWindow(
      [chunk(1, "head\n"), chunk(2, "end of head\n"), chunk(9, "tail\n")],
      {
        elision,
      },
    ),
  );
  assert.deepEqual(outputLines(view), [
    { kind: "ink", text: "head" },
    { kind: "ink", text: "end of head" },
    { kind: "elision", text: "1.4 MB of output not kept" },
    { kind: "ink", text: "tail" },
  ]);
  // Before any later output arrives, the line closes what is shown.
  const headOnly = receiveWindow(
    emptyLog,
    logWindow([chunk(1, "head\n")], { elision }),
  );
  assert.equal(outputLines(headOnly).at(-1)?.kind, "elision");
});

test("a reader keeps no more output after the head than Mokly keeps", () => {
  const block = "x".repeat(60_000) + "\n";
  const chunks = Array.from({ length: 20 }, (_, index) =>
    chunk(index + 3, block),
  );
  const view = receiveWindow(
    emptyLog,
    logWindow([chunk(1, "head\n"), ...chunks], {
      elision: { afterSequence: 1, bytes: 500_000 },
    }),
  );
  const tail = view.chunks.filter((held) => held.sequence > 1);
  const bytes = tail.reduce((total, held) => total + held.bytes, 0);
  assert.ok(bytes <= keptTailBytes, "the tail is within what Mokly keeps");
  assert.equal(view.chunks[0].sequence, 1, "the head stays");
  assert.equal(view.chunks.at(-1)?.sequence, 22, "the newest output stays");
  // Without an elision Mokly has dropped nothing, so neither does the reader.
  const whole = receiveWindow(
    emptyLog,
    logWindow([chunk(1, "head\n"), ...chunks]),
  );
  assert.equal(whole.chunks.length, 21);
});

test("a window is full at its chunk limit or near its text limit", () => {
  assert.equal(windowFull(logWindow([chunk(1, "a")])), false);
  const hundred = Array.from({ length: 100 }, (_, index) =>
    chunk(index + 1, "a"),
  );
  assert.equal(windowFull(logWindow(hundred)), true);
  const large = [chunk(1, "x".repeat(200_000))];
  assert.equal(windowFull(logWindow(large)), true);
});
