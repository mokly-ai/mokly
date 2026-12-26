import { types } from "node:util";

type ReadArguments = {
  offset: number;
  position: unknown;
  /** The number of bytes that the read asks for, when the arguments give it. */
  requested: number | undefined;
};

/** One native vector read fills at most this many buffers of a longer list. */
const vectorLimit = process.platform === "win32" ? Infinity : 1024;
const typedArray: object = Object.getPrototypeOf(Uint8Array.prototype);

/** Accessors and proxies retain native evaluation and supply no guessed offsets. */
function fields(value: unknown): Record<string, unknown> | undefined {
  if (value === null || value === undefined) return {};
  if (typeof value !== "object" || types.isProxy(value)) return;
  if (![Object.prototype, null].includes(Object.getPrototypeOf(value))) return;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if (Object.values(descriptors).some((field) => field.get || field.set))
    return;
  return Object.fromEntries(
    Object.entries(descriptors).map(([name, field]) => [name, field.value]),
  );
}

/**
 * Normalize only observation metadata; Node still receives and validates original arguments.
 * Node reads a length as a signed 32-bit integer. A `FileHandle` read fills the buffer when
 * a length is null or missing. `readSync` takes a null offset as empty options and ignores
 * the arguments after it, and the other reads take it as offset 0.
 */
export function readArguments(
  args: unknown[],
  api: "sync" | "callback" | "handle",
): ReadArguments | undefined {
  let options: Record<string, unknown> | undefined;
  let defaultLength = true;
  if (ArrayBuffer.isView(args[0])) {
    const absent =
      args[1] === undefined || (args[1] === null && api !== "sync");
    if (typeof args[1] === "number" || (absent && args.length > 2)) {
      options = { offset: args[1], length: args[2], position: args[3] };
      defaultLength = false;
    } else options = fields(args[1]);
  } else options = fields(args[0]);
  if (!options) return;
  const offset = options.offset ?? 0;
  if (typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < 0)
    return;
  const buffer = ArrayBuffer.isView(args[0]) ? args[0] : options.buffer;
  const fills =
    (options.length === undefined && defaultLength) ||
    (api === "handle" &&
      (options.length === undefined || options.length === null));
  const size = ArrayBuffer.isView(buffer) ? plainSize(buffer) : 16384;
  const length = fills && size !== undefined ? size - offset : options.length;
  const requested =
    typeof length === "number" || typeof length === "string"
      ? Number(length) | 0
      : undefined;
  return { offset, position: options.position, requested };
}

/** The size that Node reads from a view, unless its owner replaced that property. */
function plainSize(view: ArrayBufferView): number | undefined {
  const fields = types.isDataView(view) ? DataView.prototype : typedArray;
  let holder: object | null = view;
  while (holder && holder !== fields) {
    if (Object.hasOwn(holder, "byteLength")) return;
    holder = Object.getPrototypeOf(holder);
  }
  return holder ? nativeBytes(view).length : undefined;
}

export function vectorArguments(
  position: unknown,
  buffers: Uint8Array[] | undefined,
): ReadArguments {
  return {
    offset: 0,
    position: typeof position === "number" ? position : null,
    requested: buffers
      ?.slice(0, vectorLimit)
      .reduce((total, buffer) => total + buffer.byteLength, 0),
  };
}

export function delivered(
  buffer: unknown,
  offset: number,
  count: unknown,
): Uint8Array | undefined {
  if (!ArrayBuffer.isView(buffer) || typeof count !== "number" || count < 0)
    return;
  if (offset + count > buffer.byteLength) return;
  return new Uint8Array(buffer.buffer, buffer.byteOffset + offset, count);
}

export function vectorBytes(
  buffers: Uint8Array[] | undefined,
  count: unknown,
): Uint8Array | undefined {
  if (!buffers || typeof count !== "number" || count < 0) return;
  const chunks: Uint8Array[] = [];
  let remaining = count;
  for (const buffer of buffers) {
    const chunk = buffer.subarray(0, remaining);
    chunks.push(chunk);
    remaining -= chunk.length;
    if (!remaining) break;
  }
  return remaining ? undefined : Buffer.concat(chunks);
}

/** The bytes that Node fills, without a property that the view's owner defined. */
export function nativeBytes(view: ArrayBufferView): Uint8Array {
  const fields = types.isDataView(view) ? DataView.prototype : typedArray;
  try {
    return new Uint8Array(
      Reflect.get(fields, "buffer", view),
      Reflect.get(fields, "byteOffset", view),
      Reflect.get(fields, "byteLength", view),
    );
  } catch {
    /* Node fills no byte of a view whose memory moved or shrank. */
    return new Uint8Array();
  }
}

/** Retain actual submitted buffers when callers later replace array elements. */
export function vectorInputs(value: unknown): Uint8Array[] | undefined {
  if (
    !Array.isArray(value) ||
    types.isProxy(value) ||
    Object.getPrototypeOf(value) !== Array.prototype
  )
    return;
  const result: Uint8Array[] = [];
  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, index);
    const buffer: unknown = descriptor?.value;
    if (!ArrayBuffer.isView(buffer)) return;
    result.push(nativeBytes(buffer));
  }
  return result;
}
