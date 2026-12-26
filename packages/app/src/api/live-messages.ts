import type {
  LiveSignal,
  Participant,
  PresenceCursor,
  PresenceFrame,
  PresenceLocation,
  PresenceMessage,
  PresenceSelection,
  PresenceUpdate,
  PresenceView,
} from "./types";

/** `Values` when it names every member of `T`, otherwise `never`. */
type Every<T, Values extends readonly T[]> = [T] extends [Values[number]]
  ? Values
  : never;

const schemeValues = [
  "light",
  "dark",
] as const satisfies readonly PresenceFrame["colorScheme"][];
const schemes: Every<PresenceFrame["colorScheme"], typeof schemeValues> =
  schemeValues;

type FrameViewport = NonNullable<PresenceFrame["viewport"]>;
const frameViewportValues = [
  "mobile",
  "desktop",
] as const satisfies readonly FrameViewport[];
const frameViewports: Every<FrameViewport, typeof frameViewportValues> =
  frameViewportValues;

const placeViewportValues = [
  "mobile",
  "desktop",
  "both",
] as const satisfies readonly PresenceLocation["viewport"][];
const placeViewports: Every<
  PresenceLocation["viewport"],
  typeof placeViewportValues
> = placeViewportValues;

const kindValues = [
  "person",
  "agent",
] as const satisfies readonly Participant["kind"][];
const kinds: Every<Participant["kind"], typeof kindValues> = kindValues;

/** A message's fields before any of its values is trusted. */
type Fields = Readonly<Record<string, unknown>>;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Nonempty text, as every identifier, name and path of presence is. */
function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isCommit(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === "string" &&
      (value.length === 40 || value.length === 64) &&
      !/[^a-f0-9]/.test(value))
  );
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isOneOf<T>(known: readonly T[], value: unknown): value is T {
  return known.some((item) => item === value);
}

function frame(value: unknown): PresenceFrame | undefined {
  if (!isFields(value)) return undefined;
  const { branch, commit, screenPath, viewport, colorScheme, stepIndex } =
    value;
  if (!isText(branch) || !isCommit(commit) || !isText(screenPath))
    return undefined;
  if (!isOneOf(schemes, colorScheme)) return undefined;
  if (viewport !== undefined && !isOneOf(frameViewports, viewport))
    return undefined;
  if (stepIndex !== undefined && !isIndex(stepIndex)) return undefined;
  return {
    branch,
    commit,
    screenPath,
    colorScheme,
    ...(viewport === undefined ? {} : { viewport }),
    ...(stepIndex === undefined ? {} : { stepIndex }),
  };
}

function location(value: unknown): PresenceLocation | undefined {
  if (!isFields(value)) return undefined;
  const { branch, commit, pullRequest, screenPath } = value;
  const { viewport, colorScheme } = value;
  if (!isText(branch) || !isCommit(commit)) return undefined;
  if (pullRequest !== null && !(isIndex(pullRequest) && pullRequest > 0))
    return undefined;
  if (screenPath !== null && !isText(screenPath)) return undefined;
  if (!isOneOf(placeViewports, viewport) || !isOneOf(schemes, colorScheme))
    return undefined;
  return {
    branch,
    commit,
    pullRequest,
    screenPath,
    viewport,
    colorScheme,
  };
}

function cursor(value: unknown): PresenceCursor | undefined {
  if (!isFields(value)) return undefined;
  const anchor = frame(value.frame);
  const { x, y, dx, dy } = value;
  if (!anchor || !isNumber(x) || !isNumber(y)) return undefined;
  if (!isNumber(dx) || !isNumber(dy)) return undefined;
  return { frame: anchor, x, y, dx, dy };
}

function view(value: unknown): PresenceView | undefined {
  if (!isFields(value)) return undefined;
  const anchor = frame(value.frame);
  const { zoom, x, y } = value;
  if (!anchor || !isNumber(zoom) || !isNumber(x) || !isNumber(y))
    return undefined;
  return { zoom, frame: anchor, x, y };
}

function selection(value: unknown): PresenceSelection | undefined {
  if (!isFields(value)) return undefined;
  const anchor = frame(value.frame);
  const { key } = value;
  if (!anchor || (key !== undefined && !isText(key))) return undefined;
  return key === undefined ? { frame: anchor } : { frame: anchor, key };
}

/**
 * A kept value: null, the parsed object, or undefined when it is neither, so
 * that the caller can tell a value the contract allows from one it breaks.
 */
function kept<T>(
  value: unknown,
  parse: (value: unknown) => T | undefined,
): T | null | undefined {
  return value === null ? null : parse(value);
}

/**
 * One participant. A kept value that breaks the contract counts as null, so
 * one unreadable field of one tab does not hide its person.
 */
function participant(value: unknown): Participant | undefined {
  if (!isFields(value)) return undefined;
  const { connection, user, kind, name } = value;
  if (!isText(connection) || !isText(user) || typeof name !== "string")
    return undefined;
  if (!isOneOf(kinds, kind)) return undefined;
  return {
    connection,
    user,
    kind,
    name,
    location: kept(value.location, location) ?? null,
    view: kept(value.view, view) ?? null,
    selection: kept(value.selection, selection) ?? null,
  };
}

/** Another socket's event, or undefined when its value breaks the contract. */
function update(
  type: string,
  connection: string,
  fields: Fields,
): PresenceUpdate | undefined {
  switch (type) {
    case "location": {
      const value = kept(fields.location, location);
      return value === undefined
        ? undefined
        : { type, connection, location: value };
    }
    case "cursor": {
      const value = kept(fields.cursor, cursor);
      return value === undefined
        ? undefined
        : { type, connection, cursor: value };
    }
    case "view": {
      const value = kept(fields.view, view);
      return value === undefined
        ? undefined
        : { type, connection, view: value };
    }
    case "selection": {
      const value = kept(fields.selection, selection);
      return value === undefined
        ? undefined
        : { type, connection, selection: value };
    }
    default:
      return undefined;
  }
}

/**
 * A presence message, narrowed from the parsed JSON of a text frame: the
 * list, a join, a leave, or another socket's event. A message of another
 * type, or one whose fields break the contract, is undefined. A list keeps
 * every readable participant.
 */
function readPresenceMessage(message: unknown): PresenceMessage | undefined {
  if (!isFields(message) || typeof message.type !== "string") return undefined;
  const { type } = message;
  if (type === "presence") {
    const entries: unknown = message.participants;
    if (!Array.isArray(entries)) return undefined;
    const list: readonly unknown[] = entries;
    return {
      type,
      participants: list.flatMap((entry) => participant(entry) ?? []),
    };
  }
  if (type === "join") {
    const joined = participant(message.participant);
    return joined && { type, participant: joined };
  }
  if (!isText(message.connection)) return undefined;
  if (type === "leave") return { type, connection: message.connection };
  return update(type, message.connection, message);
}

/** A notice or a resync signal, by its type and its fields. */
function isLiveSignal(message: unknown): message is LiveSignal {
  if (message === null || typeof message !== "object" || !("type" in message)) {
    return false;
  }
  return (
    message.type === "resync" ||
    (message.type === "notice" &&
      "kind" in message &&
      typeof message.kind === "string" &&
      "id" in message &&
      typeof message.id === "string" &&
      "sequence" in message &&
      typeof message.sequence === "number" &&
      Number.isInteger(message.sequence))
  );
}

/**
 * One text frame of a project socket, narrowed to a notice, a resync or a
 * presence message. Any other frame is undefined, and the client ignores it.
 */
export function readLiveMessage(
  data: unknown,
): LiveSignal | PresenceMessage | undefined {
  if (typeof data !== "string") return undefined;
  try {
    const message: unknown = JSON.parse(data);
    return isLiveSignal(message) ? message : readPresenceMessage(message);
  } catch {
    return undefined;
  }
}
