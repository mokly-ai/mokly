import { Console } from "node:console";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { performance } from "node:perf_hooks";

import type { Request } from "./generated/sidecar/Request.js";
import { SidecarError, detail } from "./sidecar/errors.js";
import { configureHeapGrowth } from "./sidecar/heap_growth.js";
import { observeLateLoads } from "./sidecar/late-preload-loads.js";
import { parentInput } from "./sidecar/parent-input.js";
import { guardParentOutput } from "./sidecar/parent-output.js";
import { drained, endIdleProcess } from "./sidecar/process-end.js";
import { mainLoadFrame } from "./sidecar/storybook-main-messages.js";
import { timingOutput } from "./sidecar/timing-output.js";
import { Timings } from "./sidecar/timings.js";
import { encodeFrame, encodeResponse, frames } from "./sidecar/transport.js";

observeLateLoads();
configureHeapGrowth(process.env.MOKLY_HEAP_GROWTH_PERCENT);
const { observeMainLoads } = await import("./sidecar/load-storybook-main.js");
const { Session } = await import("./sidecar/session.js");

const version = (
  JSON.parse(
    fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as { version: string }
).version;
guardParentOutput();
const own = process.getActiveResourcesInfo();
const deliver = process.stdout.write.bind(process.stdout);
/** What starts each frame, because project code can write other text to the same output. */
let mark = "";
const write = (frame: string, done?: (error?: Error | null) => void) =>
  deliver(mark + frame, done);
const output = timingOutput(process.stderr);
const timings = new Timings(performance, output, process.pid, randomUUID());
// Consumer code can replace the writer of the stream.
const writeError = process.stderr.write.bind(process.stderr);
globalThis.console = new Console(process.stderr, process.stderr);
process.stdout.write = writeError;
const send = async (id: number, outcome: object) => {
  const frame = encodeResponse(id, outcome);
  await new Promise<void>((resolve, reject) =>
    write(frame, (error) => (error ? reject(error) : resolve())),
  );
};
const session = new Session(
  version,
  (message) => process.stderr.write(message),
  undefined,
  (operation) => {
    write(
      encodeFrame({
        event: "operation",
        params: { operation, pid: process.pid },
      }),
    );
  },
  timings,
  (line) =>
    write(
      encodeFrame({
        event: "diagnostic",
        params: { message: line },
      }),
    ),
);
observeMainLoads((load) => write(mainLoadFrame(load)));
const input = parentInput();
try {
  for await (const value of frames(input.stream)) {
    // The same-version Rust binary writes typed requests with ids 0 and 1.
    const call = value as Request;
    const received = timings.received();
    let finish: (status: "ok" | "error") => void = () => {};
    let stop = false;
    try {
      finish = timings.begin(call, received);
      output.quiet(call.quiet ?? false);
      // A core of another version reads the answer and names the two versions.
      if (call.method === "hello" && call.params.marks) mark = "\x1e";
      const result = await session
        .call(call)
        .finally(() => output.quiet(false));
      if (call.method === "hello") timings.enable(call.params.timings ?? false);
      await send(call.id, { result });
      finish("ok");
      stop = call.method === "shutdown";
    } catch (error) {
      const code = error instanceof SidecarError ? error.code : "render-failed";
      await send(call.id, {
        error: {
          code,
          message: detail(error),
          ...(error instanceof SidecarError && error.postcss
            ? { postcss: error.postcss }
            : {}),
          ...(error instanceof SidecarError && error.lookups
            ? { lookups: error.lookups }
            : {}),
          ...(error instanceof SidecarError && error.folders?.length
            ? { folders: error.folders }
            : {}),
          ...(error instanceof SidecarError && error.changedLayouts
            ? { changedLayouts: error.changedLayouts }
            : {}),
          ...(error instanceof SidecarError && error.repositoryLoads
            ? { repositoryLoads: error.repositoryLoads }
            : {}),
        },
      });
      finish("error");
      stop = code === "sidecar-protocol";
      if (stop) process.exitCode = 1;
    }
    if (stop) {
      input.stream.destroy();
      break;
    }
  }
} catch (error) {
  process.stderr.write(`[mokly/sidecar-protocol] ${detail(error)}\n`);
  process.exitCode = 1;
} finally {
  await session.dispose();
  await input.close();
}
void endIdleProcess(own, () =>
  Promise.all([drained(deliver), drained(writeError)]),
);
