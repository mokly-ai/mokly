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

/**
 * One `mokly mcp` process that a test owns, started through the npm shim
 * against a serve origin, with the browser of the picture tool.
 */
export class McpProcess {
  readonly #child: ChildProcessWithoutNullStreams;
  /** The exit status, once the process exited and its output streams ended. */
  readonly #closed: Promise<number | null>;
  readonly #waiting = new Map<number, (answer: Json) => void>();
  readonly #stderr: string[] = [];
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
      this.#child.once("close", (code: number | null) => resolve(code)),
    );
    this.#child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      this.#stderr.push(chunk);
    });
    createInterface({ input: this.#child.stdout }).on("line", (line) => {
      this.#read(line);
    });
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
    waiting(answer);
  }

  /** The error output of the process so far. */
  get stderr(): string {
    return this.#stderr.join("");
  }

  /** Send one request and wait for its answer. */
  request(method: string, params: Json): Promise<Json> {
    const id = this.#next++;
    const answered = new Promise<Json>((resolve) =>
      this.#waiting.set(id, resolve),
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
