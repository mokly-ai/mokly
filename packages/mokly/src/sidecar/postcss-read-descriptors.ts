import fs from "node:fs";
import promises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";

import {
  delivered,
  readArguments,
  vectorArguments,
  vectorBytes,
  vectorInputs,
} from "./postcss-read-arguments.js";
import { mutateDescriptor, observeHandle } from "./postcss-read-handles.js";
import { openedFile } from "./postcss-read-options.js";
import {
  begin,
  finish,
  invalidate,
  markSyncReader,
  opened,
} from "./postcss-read-position.js";

let installed = false;

/** Whether an `open` with these flags cannot write. */
export function readOnly(flags: unknown): boolean {
  if (typeof flags === "number") {
    const { O_WRONLY, O_RDWR, O_CREAT, O_TRUNC, O_APPEND } = fs.constants;
    return (flags & (O_WRONLY | O_RDWR | O_CREAT | O_TRUNC | O_APPEND)) === 0;
  }
  return flags == null || flags === "r" || flags === "rs" || flags === "sr";
}

/** Node's callback metadata preserves named results through util.promisify. */
function preserveSymbols(original: object, wrapped: object): void {
  for (const symbol of Object.getOwnPropertySymbols(original)) {
    const descriptor = Object.getOwnPropertyDescriptor(original, symbol);
    if (descriptor) Object.defineProperty(wrapped, symbol, descriptor);
  }
}

/**
 * Track descriptors opened by path, `promises.open` handles included, and
 * record each scalar or vector read, sync or callback, as a byte range. A
 * write, or a read whose arguments cannot be followed, makes the cursor
 * unknown; a close forgets the descriptor. `onReadOpen` gets each open for
 * reading, and `onWriteOpen` each other open, before Node can truncate the file.
 */
export function observeDescriptors(
  onReadOpen?: (fd: number, file: string) => void,
  onWriteOpen?: (file: string) => void,
): void {
  if (installed) return;
  installed = true;
  function track(fd: number, file: string, flags: unknown): void {
    opened(fd, file);
    if (onReadOpen && readOnly(flags)) onReadOpen(fd, file);
  }
  function opening(name: unknown, flags: unknown): void {
    const file = onWriteOpen && !readOnly(flags) ? openedFile(name) : undefined;
    if (file) onWriteOpen?.(file);
  }
  const openSync = fs.openSync;
  fs.openSync = (...args) => {
    opening(args[0], args[1]);
    const fd = openSync(...args);
    const file = openedFile(args[0]);
    if (file) track(fd, file, args[1]);
    return fd;
  };
  const open = fs.open;
  Object.defineProperty(fs, "open", {
    value: function (...args: unknown[]) {
      const done = args.at(-1);
      if (typeof done !== "function") return Reflect.apply(open, fs, args);
      if (args.length > 2) opening(args[0], args[1]);
      return Reflect.apply(open, fs, [
        ...args.slice(0, -1),
        function (this: unknown, ...values: unknown[]) {
          const file = openedFile(args[0]);
          if (!values[0] && typeof values[1] === "number" && file)
            track(values[1], file, args.length === 2 ? undefined : args[1]);
          return Reflect.apply(done, this, values);
        },
      ]);
    },
  });
  const promiseOpen = promises.open;
  promises.open = async (...args) => {
    opening(args[0], args[1]);
    const handle = await promiseOpen(...args);
    const file = openedFile(args[0]);
    if (file) {
      track(handle.fd, file, args[1]);
      observeHandle(handle);
    }
    return handle;
  };
  for (const name of ["readSync", "readvSync"] as const) {
    const original = fs[name];
    Object.defineProperty(fs, name, {
      value: function (fd: number, ...args: unknown[]) {
        const vectors =
          name === "readvSync" ? vectorInputs(args[0]) : undefined;
        const meta =
          name === "readvSync"
            ? vectorArguments(args[1], vectors)
            : readArguments(args, "sync");
        if (!meta) {
          invalidate(fd);
          return Reflect.apply(original, fs, [fd, ...args]);
        }
        const ticket = begin(fd, meta.position);
        try {
          const count: number = Reflect.apply(original, fs, [fd, ...args]);
          const bytes =
            name === "readvSync"
              ? vectorBytes(vectors, count)
              : delivered(args[0], meta.offset, count);
          finish(ticket, bytes, meta.requested);
          return count;
        } catch (error) {
          finish(ticket);
          throw error;
        }
      },
    });
    preserveSymbols(original, fs[name]);
  }
  for (const name of ["read", "readv"] as const) {
    const original = fs[name];
    Object.defineProperty(fs, name, {
      value: function (fd: number, ...args: unknown[]) {
        const done = args.at(-1);
        const inputs = args.slice(0, -1);
        const vectors = name === "readv" ? vectorInputs(args[0]) : undefined;
        const meta =
          name === "readv"
            ? vectorArguments(inputs[1], vectors)
            : readArguments(inputs, "callback");
        if (!meta || typeof done !== "function") {
          invalidate(fd);
          return Reflect.apply(original, fs, [fd, ...args]);
        }
        const ticket = begin(fd, meta.position);
        try {
          return Reflect.apply(original, fs, [
            fd,
            ...inputs,
            function (this: unknown, ...values: unknown[]) {
              const bytes = values[0]
                ? undefined
                : name === "readv"
                  ? vectorBytes(vectors, values[1])
                  : delivered(values[2], meta.offset, values[1]);
              finish(ticket, bytes, meta.requested);
              return Reflect.apply(done, this, values);
            },
          ]);
        } catch (error) {
          finish(ticket);
          throw error;
        }
      },
    });
    preserveSymbols(original, fs[name]);
  }
  for (const name of [
    "write",
    "writeSync",
    "writev",
    "writevSync",
    "writeFile",
    "writeFileSync",
    "appendFile",
    "appendFileSync",
    "close",
    "closeSync",
  ] as const) {
    const original = fs[name];
    Object.defineProperty(fs, name, {
      value: function (...args: unknown[]) {
        mutateDescriptor(args[0], name.startsWith("close"));
        return Reflect.apply(original, fs, args);
      },
    });
    preserveSymbols(original, fs[name]);
  }
  for (const name of ["writeFile", "appendFile"] as const) {
    const original = promises[name];
    Object.defineProperty(promises, name, {
      value: function (...args: unknown[]) {
        mutateDescriptor(args[0]);
        return Reflect.apply(original, promises, args);
      },
    });
  }
  markSyncReader(fs.openSync);
  markSyncReader(fs.readSync);
  syncBuiltinESMExports();
}
