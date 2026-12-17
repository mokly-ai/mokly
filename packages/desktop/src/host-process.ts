import type { Readable, Writable } from "node:stream";

import type { HostLine } from "./generated/host/HostLine.js";
import type { HostRequest } from "./generated/host/HostRequest.js";
import type { RequestErrorCode } from "./generated/host/RequestErrorCode.js";
import { CLI_VERSION_FLOOR } from "./host-cli.js";
import { hostLineReader, parseHostLine } from "./host-lines.js";
import {
  scheduleHostStop,
  type Schedule,
  type SignalGroup,
  type StopMode,
} from "./host-stop.js";
import type { HostState } from "./local-bridge.js";

export const HOST_PROTOCOL_VERSION = 1;
const STDERR_LIMIT = 64 * 1024;
const REQUEST_ERROR_DIAGNOSTICS: Record<RequestErrorCode, string> = {
  "invalid-request": "HOST_INVALID_REQUEST",
  "unknown-request": "HOST_UNKNOWN_REQUEST",
};

export interface HostChild {
  pid?: number | undefined;
  stdin: Writable;
  stdout: Readable;
  stderr: Readable;
  once(event: "exit" | "close", listener: () => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
}

interface HostProcessDependencies {
  schedule: Schedule;
  signalGroup: SignalGroup;
  warn(error: unknown): void;
  publish(state: HostState): void;
  onInactive(): void;
}

type Running = Extract<HostState, { state: "running" }>;

/** Follow one child's streams. The close event follows the last output byte. */
export function followHost(
  child: HostChild,
  dependencies: HostProcessDependencies,
) {
  const { schedule, signalGroup, warn, publish, onInactive } = dependencies;
  const closed = Promise.withResolvers<void>();
  let stderr = Buffer.alloc(0);
  let running: Running | undefined;
  let rejection: "invalid" | "version" | undefined;
  let spawnError: string | null = null;
  let streamsClosed = false;
  let stopMode: StopMode | undefined;
  let requested = false;
  let cancelSignals: (() => void) | undefined;
  let requestId = 0;

  const active = () =>
    child.pid !== undefined && !streamsClosed && stopMode === undefined;

  function startupMessage() {
    let start = 0;
    while ((stderr[start] & 0xc0) === 0x80) start++;
    return stderr.toString("utf8", start).trim() || null;
  }

  function stop(mode: StopMode, expected: boolean) {
    if (streamsClosed || stopMode === mode || stopMode === "quit") return;
    const firstStop = stopMode === undefined;
    stopMode = mode;
    cancelSignals?.();
    const pid = child.pid;
    if (pid !== undefined) {
      cancelSignals = scheduleHostStop(mode, schedule, (signal) => {
        try {
          signalGroup(pid, signal);
        } catch (error) {
          warn(error);
        }
      });
    }
    if (firstStop) {
      requested = expected;
      onInactive();
      child.stdin.end();
    }
  }

  function hello(line: HostLine | null | undefined) {
    if (line?.type !== "hello") {
      rejection = "invalid";
      stop("idle", false);
      publish({ state: "failed", message: startupMessage() });
    } else if (line.hostVersion !== HOST_PROTOCOL_VERSION) {
      rejection = "version";
      stop("idle", false);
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
  child.on("error", (error) => {
    if (child.pid !== undefined) warn(error);
    else spawnError = error.message;
  });
  child.once("exit", () => {
    stop("idle", false);
  });
  child.once("close", () => {
    streamsClosed = true;
    cancelSignals?.();
    onInactive();
    if (requested && spawnError === null) publish({ state: "stopped" });
    else if (rejection !== "version") {
      const message = spawnError ?? (running ? null : startupMessage());
      publish({ state: "failed", message });
    }
    closed.resolve();
  });

  return {
    closed: closed.promise,
    get active() {
      return active();
    },
    stop: (mode: StopMode) => stop(mode, true),
    startServe() {
      if (!active() || !child.stdin.writable) return;
      const request: HostRequest = {
        type: "start-serve",
        id: String(++requestId),
      };
      child.stdin.write(JSON.stringify(request) + "\n");
    },
  };
}
