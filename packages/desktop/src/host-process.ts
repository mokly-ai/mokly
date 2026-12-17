import type { Readable, Writable } from "node:stream";

import type { HostLine } from "./generated/host/HostLine.js";
import type { HostRequest } from "./generated/host/HostRequest.js";
import type { RequestErrorCode } from "./generated/host/RequestErrorCode.js";
import { CLI_VERSION_FLOOR } from "./host-cli.js";
import { hostLineReader, parseHostLine } from "./host-lines.js";
import type { HostState } from "./local-bridge.js";

export const HOST_PROTOCOL_VERSION = 1;
const STDERR_LIMIT = 64 * 1024;
const STOP_DELAY = 10_000;
const REQUEST_ERROR_DIAGNOSTICS: Record<RequestErrorCode, string> = {
  "invalid-request": "HOST_INVALID_REQUEST",
  "unknown-request": "HOST_UNKNOWN_REQUEST",
};

export interface HostChild {
  stdin: Writable;
  stdout: Readable;
  stderr: Readable;
  once(event: "spawn" | "exit" | "close", listener: () => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  kill(signal: "SIGTERM" | "SIGKILL"): boolean;
}

export type Schedule = (callback: () => void, delay: number) => () => void;

interface HostProcessDependencies {
  schedule: Schedule;
  warn(error: unknown): void;
  publish(state: HostState): void;
}

type Running = Extract<HostState, { state: "running" }>;

/** Follow one child's streams. The close event follows the last output byte. */
export function followHost(
  child: HostChild,
  dependencies: HostProcessDependencies,
) {
  const { schedule, warn, publish } = dependencies;
  const closed = Promise.withResolvers<void>();
  let stderr = Buffer.alloc(0);
  let running: Running | undefined;
  let rejection: "invalid" | "version" | undefined;
  let spawned = false;
  let spawnError: string | null = null;
  let exited = false;
  let inputEnded = false;
  let requested = false;
  let cancelSignal: (() => void) | undefined;
  let requestId = 0;

  const cancelSignals = () => {
    cancelSignal?.();
    cancelSignal = undefined;
  };

  function startupMessage() {
    let start = 0;
    while ((stderr[start] & 0xc0) === 0x80) start++;
    return stderr.toString("utf8", start).trim() || null;
  }

  function endInput(escalate: boolean, expected: boolean) {
    if (!escalate) cancelSignals();
    if (inputEnded || exited) return;
    inputEnded = true;
    requested = expected;
    child.stdin.end();
    if (escalate) {
      cancelSignal = schedule(() => {
        child.kill("SIGTERM");
        if (!exited)
          cancelSignal = schedule(() => child.kill("SIGKILL"), STOP_DELAY);
      }, STOP_DELAY);
    }
  }

  function hello(line: HostLine | null | undefined) {
    if (line?.type !== "hello") {
      rejection = "invalid";
      endInput(true, false);
      publish({ state: "failed", message: startupMessage() });
    } else if (line.hostVersion !== HOST_PROTOCOL_VERSION) {
      rejection = "version";
      endInput(true, false);
      publish(
        line.hostVersion > HOST_PROTOCOL_VERSION
          ? { state: "cli-new", version: line.version }
          : {
              state: "cli-old",
              version: line.version,
              floor: CLI_VERSION_FLOOR,
            },
      );
    } else {
      stderr = Buffer.alloc(0);
      running = {
        state: "running",
        version: line.version,
        serve: { state: "starting" },
        branch: null,
      };
      publish(running);
    }
  }

  function lineReceived(line: HostLine | null | undefined) {
    if (rejection) return;
    if (!running) {
      hello(line);
      return;
    }
    switch (line?.type) {
      case "serve": {
        const { type: _type, ...serve } = line;
        running = { ...running, serve };
        publish(running);
        break;
      }
      case "branch":
        running = { ...running, branch: line.branch };
        publish(running);
        break;
      case "answer":
        if (line.error)
          warn({ code: REQUEST_ERROR_DIAGNOSTICS[line.error.code] });
    }
  }

  child.stdout.on(
    "data",
    hostLineReader(
      (bytes) => {
        const line = parseHostLine(bytes);
        if (line === null || (!running && !rejection && line?.type !== "hello"))
          warn({ code: "HOST_LINE_UNREADABLE" });
        lineReceived(line);
      },
      () => {
        warn({ code: "HOST_LINE_TOO_LONG" });
        lineReceived(null);
      },
    ),
  );
  child.stderr.on("data", (chunk: Buffer) => {
    if (running) return;
    const start = Math.max(0, stderr.length + chunk.length - STDERR_LIMIT);
    stderr = Buffer.concat([
      stderr.subarray(start),
      chunk.subarray(Math.max(0, chunk.length - STDERR_LIMIT)),
    ]);
  });
  for (const stream of [child.stdin, child.stdout, child.stderr])
    stream.on("error", warn);
  child.once("spawn", () => {
    spawned = true;
  });
  child.on("error", (error) => {
    if (spawned) warn(error);
    else spawnError = error.message;
  });
  child.once("exit", () => {
    exited = true;
    cancelSignals();
  });
  child.once("close", () => {
    exited = true;
    cancelSignals();
    if (requested && !rejection && spawnError === null)
      publish({ state: "stopped" });
    else if (rejection !== "version") {
      const message = spawnError ?? (running ? null : startupMessage());
      publish({ state: "failed", message });
    }
    closed.resolve();
  });

  return {
    closed: closed.promise,
    get stopping() {
      return inputEnded || exited;
    },
    stop: (escalate: boolean) => endInput(escalate, true),
    startServe() {
      if (inputEnded || exited || !child.stdin.writable) return;
      const request: HostRequest = {
        type: "start-serve",
        id: String(++requestId),
      };
      child.stdin.write(JSON.stringify(request) + "\n");
    },
  };
}
