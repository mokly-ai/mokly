import type { HostLine } from "./generated/host/HostLine.js";
import type { RequestError } from "./generated/host/RequestError.js";
import type { ServeState } from "./generated/host/ServeState.js";

const LINE_LIMIT = 16 * 1024 * 1024;
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unsigned(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function textOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function serveState(line: Record<string, unknown>): ServeState | null {
  const { state, retryInSeconds, message, url } = line;
  switch (state) {
    case "starting":
      return { state };
    case "ready":
      return typeof url === "string" ? { state, url } : null;
    case "stopped":
      return unsigned(retryInSeconds) ? { state, retryInSeconds } : null;
    case "failed":
      return unsigned(retryInSeconds) && textOrNull(message)
        ? { state, retryInSeconds, message }
        : null;
    default:
      return null;
  }
}

function requestError(value: unknown): RequestError | undefined {
  if (!isRecord(value)) return;
  const { code, message } = value;
  if (
    (code === "invalid-request" || code === "unknown-request") &&
    typeof message === "string"
  )
    return { code, message };
}

/** An unreadable line is null. An unknown line type is undefined. */
export function parseHostLine(bytes: Buffer): HostLine | null | undefined {
  let value: unknown;
  try {
    value = JSON.parse(utf8.decode(bytes));
  } catch {
    return null;
  }
  if (!isRecord(value) || typeof value.type !== "string") return null;
  const { type } = value;
  switch (type) {
    case "hello":
      return unsigned(value.hostVersion) && typeof value.version === "string"
        ? { type, hostVersion: value.hostVersion, version: value.version }
        : null;
    case "serve": {
      const state = serveState(value);
      return state && { type, ...state };
    }
    case "branch":
      return textOrNull(value.branch) ? { type, branch: value.branch } : null;
    case "answer": {
      const error = value.error === null ? null : requestError(value.error);
      return typeof value.id === "string" &&
        value.result === null &&
        error !== undefined
        ? { type, id: value.id, result: null, error }
        : null;
    }
    case "goodbye":
      return { type };
  }
}

/** Frame LF lines by byte count, including when a chunk splits a UTF-8 character. */
export function hostLineReader(
  read: (bytes: Buffer) => void,
  tooLong: () => void,
) {
  let buffer = Buffer.alloc(0);
  let length = 0;
  let skipping = false;

  return (chunk: Buffer) => {
    for (let start = 0; start < chunk.length;) {
      const newline = chunk.indexOf(10, start);
      const end = newline === -1 ? chunk.length : newline;
      const piece = chunk.subarray(start, end);
      if (!skipping) {
        const size = length + piece.length;
        if (size > LINE_LIMIT) {
          length = 0;
          buffer = Buffer.alloc(0);
          skipping = true;
          tooLong();
        } else if (length === 0 && newline !== -1) {
          read(piece);
        } else {
          if (buffer.length < size) {
            const grown = Buffer.allocUnsafe(
              Math.min(LINE_LIMIT, Math.max(size, buffer.length * 2)),
            );
            buffer.copy(grown, 0, 0, length);
            buffer = grown;
          }
          piece.copy(buffer, length);
          length = size;
          if (newline !== -1) {
            read(buffer.subarray(0, length));
            length = 0;
            buffer = Buffer.alloc(0);
          }
        }
      }
      if (newline !== -1) skipping = false;
      start = end + 1;
    }
  };
}
