import assert from "node:assert/strict";
import test from "node:test";

import { postMessageAdapter } from "../packages/frame/dist/adapters/post_message_adapter.js";

import { fakeFrame, frameView } from "./helpers/fake_frame.js";

test("postMessage mount accepts an application-scheme host and refuses an opaque or file host", async () => {
  const shell = fakeFrame("example-app://shell");
  const mount = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(shell.frame, frameView);
  shell.load();
  shell.send({ type: "ready" }, shell.nonce());
  const mounted = await mount;
  assert.deepEqual(
    new URL(shell.replacements[0]!).searchParams.getAll("mokly-host"),
    ["example-app://shell"],
  );
  mounted.dispose();
  for (const host of ["null", "file://", "example-app://shell/"])
    await assert.rejects(
      postMessageAdapter({ frameOrigin: "https://frames.test" }).mount(
        fakeFrame(host).frame,
        frameView,
      ),
      { code: "origin" },
      host,
    );
});
