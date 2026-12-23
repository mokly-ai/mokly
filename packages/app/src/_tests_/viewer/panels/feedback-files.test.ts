import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  accepted,
  addedFile,
  base64Of,
  judged,
  nextToRead,
  pastedFiles,
  readFile,
  roomed,
  sizeWords,
} from "../../../viewer/panels/feedback-files";
import type { FeedbackFile } from "../../../viewer/panels/feedback-files";
import { feedbackPage, waitWords } from "../../../viewer/panels/feedback-state";

/**
 * The rules of a feedback message's files, without the dialog: what a file's
 * name, size and bytes refuse, how the files share the total, and the names
 * that pasted pictures take.
 */

const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0];
const riff = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4];

function file(name: string, bytes: readonly number[]): File {
  return new File([new Uint8Array(bytes)], name);
}

test("the dialog takes a file only when its bytes are what its name says", async () => {
  const cases: [string, readonly number[], string | undefined][] = [
    ["shot.png", png, undefined],
    ["SHOT.PNG", png, undefined],
    // A picture's name can give another of the four types.
    ["shot.jpg", png, undefined],
    ["shot.jpeg", [0xff, 0xd8, 0xff, 0xe0], undefined],
    ["shot.gif", [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], undefined],
    ["shot.webp", [...riff, 0x57, 0x45, 0x42, 0x50], undefined],
    ["sound.webp", [...riff, 0x57, 0x41, 0x56, 0x45], "Can’t send this type"],
    ["page.png", [0x3c, 0x68, 0x74, 0x6d, 0x6c], "Can’t send this type"],
    ["log.txt", [0x68, 0x69], undefined],
    ["notes.md", [0x23, 0x20, 0x41], undefined],
    ["wide.txt", [0xff, 0xfe, 0x68, 0], undefined],
    ["program.txt", [0x4d, 0x5a, 0, 1], "Can’t send this type"],
    ["logs.zip", [0x50, 0x4b, 3, 4], undefined],
    ["none.zip", [0x50, 0x4b, 5, 6], undefined],
    ["logs.zip", [0x4d, 0x5a, 3, 4], "Can’t send this type"],
    ["logo.svg", [0x3c, 0x73, 0x76, 0x67], "Can’t send this type"],
    ["run.zip.exe", [0x50, 0x4b, 3, 4], "Can’t send this type"],
    ["png", png, "Can’t send this type"],
    ["log.txt", [], "Empty file"],
  ];
  for (const [name, bytes, cause] of cases) {
    const added = addedFile("key", file(name, bytes));
    const read = added.cause === undefined ? await readFile(added) : added;
    assert.equal(read.cause, cause, `${name} ${bytes.join(" ")}`);
    assert.equal(read.data === undefined, cause !== undefined, name);
    if (read.data !== undefined)
      assert.deepEqual([...Buffer.from(base64Of(read.data), "base64")], bytes);
  }
  assert.equal(accepted, ".png,.jpg,.jpeg,.gif,.webp,.txt,.md,.zip");
});

test("a file above the whole total is refused with no read of it", () => {
  const large = file("large.txt", [0x68]);
  Object.defineProperty(large, "size", { value: 7_000_001 });
  const added = addedFile("key", large);
  assert.equal(added.cause, "Over 7 MB in total");
  assert.equal(nextToRead(judged([added])), undefined);
});

test("the files share 7 MB and 20 places in their order, and a removal makes room", () => {
  const held = (key: string, bytes: number, cause?: string): FeedbackFile => ({
    key,
    name: key,
    bytes,
    kind: "text",
    source: file(key, []),
    ...(cause === undefined ? { data: "data:," } : { cause }),
  });
  const causes = (files: FeedbackFile[]) =>
    judged(files).map(({ cause }) => cause);
  const first = held("first", 4_000_000);
  const second = held("second", 3_000_001);
  const third = held("third", 3_000_000);
  assert.deepEqual(causes([first, second, third]), [
    undefined,
    "Over 7 MB in total",
    undefined,
  ]);
  assert.deepEqual(causes([second, third]), [undefined, undefined]);
  assert.deepEqual(causes([held("bad", 6_000_000, "Empty file"), first]), [
    "Empty file",
    undefined,
  ]);
  const many = Array.from({ length: 21 }, (_, at) => held(String(at), 1));
  assert.deepEqual(causes(many).slice(19), [undefined, "More than 20 files"]);

  const unread = [first, second, third].map(
    ({ data: _data, ...file }): FeedbackFile => file,
  );
  const next = (files: FeedbackFile[]) => nextToRead(judged(files))?.key;
  assert.equal(next(unread), "first");
  assert.equal(
    next([first, ...unread.slice(1)]),
    "third",
    "no room for second",
  );
  assert.equal(next([first, unread[1] as FeedbackFile, third]), undefined);
  assert.equal(next(unread.slice(1)), "second", "a removal made room");

  const wide = { ...(unread[1] as FeedbackFile), bytes: 5_000_000 };
  const [admitted, displaced] = roomed([wide, third]);
  assert.equal(admitted, wide);
  assert.equal(displaced?.data, undefined, "a displaced file keeps no bytes");
  assert.equal(roomed([first, third])[1], third);
});

/** What a paste carries, as the browser's clipboard event gives it. */
function clipboard(types: string[], files: File[]): DataTransfer {
  return { types, files } as unknown as DataTransfer;
}

test("pasted pictures take numbered names, and a paste with text attaches nothing", () => {
  const shot = file("image.png", png);
  const named = file("chart.png", png);
  const names = (files: File[]) => files.map(({ name }) => name);
  const notes = file("image.txt", [0x68]);
  assert.deepEqual(names(pastedFiles(clipboard(["Files"], [notes]), [])), [
    "image.txt",
  ]);
  assert.deepEqual(
    names(pastedFiles(clipboard(["Files"], [shot, shot, named]), [])),
    ["Pasted image.png", "Pasted image 2.png", "chart.png"],
  );
  assert.deepEqual(
    names(
      pastedFiles(clipboard(["Files"], [shot]), [
        "Pasted image.png",
        "Pasted image 2.png",
      ]),
    ),
    ["Pasted image 3.png"],
  );
  assert.deepEqual(
    pastedFiles(clipboard(["text/plain", "Files"], [shot]), []),
    [],
  );
  assert.deepEqual(pastedFiles(null, []), []);
});

test("sizes, waits and the page read as the dialog says them", () => {
  assert.deepEqual(
    [1, 999, 1_000, 184_400, 999_499, 999_500, 6_950_000].map(sizeWords),
    ["1 byte", "999 bytes", "1 KB", "184 KB", "999 KB", "1.0 MB", "7.0 MB"],
  );
  assert.deepEqual([1, 61, 3_540, 3_541, 3_601, 86_400].map(waitWords), [
    "1 minute",
    "2 minutes",
    "59 minutes",
    "1 hour",
    "2 hours",
    "24 hours",
  ]);
  const page = (pathname: string, search: string) =>
    feedbackPage({ pathname, search });
  assert.equal(page("/acme/web", "?panel=feedback"), "/acme/web");
  assert.equal(
    page("/acme/web/branches", "?branch=main&panel=feedback&screen=a%2Fb"),
    "/acme/web/branches?branch=main&screen=a%2Fb",
  );
  assert.equal(page("/a", `?q=${"x".repeat(3_000)}`).length, 2_048);
});
