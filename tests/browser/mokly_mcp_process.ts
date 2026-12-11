import assert from "node:assert/strict";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";

import { repositoryRoot } from "../helpers/fixture.js";

/** One part of the content of a tool result. */
export type ToolContent =
  | { readonly type: "text"; readonly text: string }
  | {
      readonly type: "image";
      readonly data: string;
      readonly mimeType: string;
    };

/** The result of one tool call. */
export interface ToolResult {
  readonly content: readonly ToolContent[];
  readonly isError: boolean;
}

type Json = Record<string, unknown>;

const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function toolContent(value: unknown): ToolContent {
  if (
    isJson(value) &&
    value["type"] === "text" &&
    typeof value["text"] === "string"
  )
    return { type: "text", text: value["text"] };
  if (
    isJson(value) &&
    value["type"] === "image" &&
    typeof value["data"] === "string" &&
    typeof value["mimeType"] === "string"
  )
    return { type: "image", data: value["data"], mimeType: value["mimeType"] };
  throw new Error(`Not a tool content: ${JSON.stringify(value)}`);
}

/** A request that waits for its answer. */
interface Waiting {
  readonly method: string;
  readonly answer: (answer: Json) => void;
  readonly fail: (error: Error) => void;
}

/** How the process ended: its exit status, or the signal that ended it. */
interface Ended {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
}

/**
 * One `mokly mcp` process that a test owns, started through the npm shim
 * against a serve origin, with the browser of the picture tool. When the
 * process closes, each request that waits fails with the exit and the error
 * output, and each later request fails at once.
 */
export class McpProcess {
  readonly #child: ChildProcessWithoutNullStreams;
  /** The exit status, once the process exited and its output streams ended. */
  readonly #closed: Promise<number | null>;
  readonly #waiting = new Map<number, Waiting>();
  readonly #stderr: string[] = [];
  /** How the process ended, once it closed. */
  #ended: Ended | undefined;
  /** Each standard output line that is not a JSON-RPC answer. */
  readonly noise: string[] = [];
  #next = 1;

  constructor(origin: string, browser: string) {
    this.#child = spawn(
      process.execPath,
      ["packages/mokly/bin/mokly.mjs", "mcp"],
      {
        cwd: repositoryRoot,
        env: {
          ...process.env,
          MOKLY_SERVE_ORIGIN: origin,
          MOKLY_BROWSER: browser,
        },
        stdio: "pipe",
      },
    );
    this.#closed = new Promise((resolve) =>
      this.#child.once(
        "close",
        (code: number | null, signal: NodeJS.Signals | null) => {
          this.#end({ code, signal });
          resolve(code);
        },
      ),
    );
    // A write after the exit fails, such as with EPIPE. The process then
    // ends, if it still runs, and its close fails each waiting request.
    this.#child.stdin.on("error", () => {
      this.kill();
    });
    this.#child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      this.#stderr.push(chunk);
    });
    createInterface({ input: this.#child.stdout }).on("line", (line) => {
      this.#read(line);
    });
  }

  /** Fail each waiting request with the exit and the error output. */
  #end(ended: Ended): void {
    this.#ended = ended;
    for (const { method, fail } of this.#waiting.values())
      fail(this.#unanswered(method, ended));
    this.#waiting.clear();
  }

  /** The failure of a request that the ended process did not answer. */
  #unanswered(method: string, { code, signal }: Ended): Error {
    const cause =
      signal === null
        ? `exited with status ${String(code)}`
        : `ended at signal ${signal}`;
    const output =
      this.stderr === ""
        ? "no error output"
        : `this error output:\n${this.stderr}`;
    return new Error(
      `mokly mcp ${cause} before it answered ${method}, with ${output}`,
    );
  }

  #read(line: string): void {
    let answer: unknown;
    try {
      answer = JSON.parse(line);
    } catch {
      answer = undefined;
    }
    const id = isJson(answer) ? answer["id"] : undefined;
    const waiting = typeof id === "number" ? this.#waiting.get(id) : undefined;
    if (!isJson(answer) || typeof id !== "number" || !waiting) {
      this.noise.push(line);
      return;
    }
    this.#waiting.delete(id);
    waiting.answer(answer);
  }

  /** The error output of the process so far. */
  get stderr(): string {
    return this.#stderr.join("");
  }

  /**
   * Send one request and wait for its answer. The request fails when the
   * process closes before it answers, and at once after the close.
   */
  request(method: string, params: Json): Promise<Json> {
    if (this.#ended)
      return Promise.reject(this.#unanswered(method, this.#ended));
    const id = this.#next++;
    const answered = new Promise<Json>((answer, fail) =>
      this.#waiting.set(id, { method, answer, fail }),
    );
    this.#child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
    );
    return answered;
  }

  /** Initialize the server, and give the result of its answer. */
  async initialize(): Promise<unknown> {
    const answer = await this.request("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "mokly_mcp.spec", version: "1" },
    });
    return answer["result"];
  }

  /** Call one tool and give its result. */
  async call(name: string, args: Json): Promise<ToolResult> {
    const answer = await this.request("tools/call", { name, arguments: args });
    const result = answer["result"];
    assert(
      isJson(result) && Array.isArray(result["content"]),
      `Expected a tool result: ${JSON.stringify(answer)}`,
    );
    return {
      content: result["content"].map(toolContent),
      isError: result["isError"] === true,
    };
  }

  /**
   * End standard input and give the exit status of the process, after its
   * output streams ended, so that `stderr` then holds each line.
   */
  async close(): Promise<number | null> {
    this.#child.stdin.end();
    return this.#closed;
  }

  /** Kill a process that still runs, such as after a failed step. */
  kill(): void {
    if (this.#child.exitCode === null && this.#child.signalCode === null)
      this.#child.kill("SIGKILL");
  }
}

/** The width and the height of a PNG, from its IHDR chunk. */
export function pngSize(base64: string): { width: number; height: number } {
  const png = Buffer.from(base64, "base64");
  if (png.subarray(12, 16).toString("ascii") !== "IHDR")
    throw new Error("The picture is not a PNG with an IHDR chunk");
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}
