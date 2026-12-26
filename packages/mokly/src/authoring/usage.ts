import path from "node:path";

import type { ReactNode } from "react";

import type { InputOwner } from "../generated/sidecar/InputOwner.js";
import type { InstanceDraft } from "../generated/sidecar/InstanceDraft.js";
import type { InvocationSource } from "../generated/sidecar/InvocationSource.js";

import { digest, encodeProps } from "./data.js";
import { firstFreeId, type InstanceId } from "./instance-names.js";
import type {
  AuthoringRuntime,
  HeldId,
  InputIds,
  Owner,
  RenderSession,
  StyleCapture,
  UseInputs,
} from "./runtime.js";

export function inputOwner(owner: Owner): InputOwner {
  return owner.kind === "entry"
    ? { kind: "entry" }
    : { kind: "instance", instanceKey: owner.instanceKey! };
}

export function inputScope(owner: InputOwner, slotKey: string | undefined) {
  return [
    owner.kind,
    owner.kind === "entry" ? null : owner.instanceKey,
    slotKey ?? null,
  ];
}

export function useRecord(
  componentPath: string,
  propsKey: string,
  source: InvocationSource | undefined,
): string {
  const site = source && [source.path, source.line, source.column];
  return JSON.stringify([componentPath, propsKey, site]);
}

function oneInstance(held: HeldId, use: UseInputs): boolean {
  return (
    held.record === use.record &&
    [...use.sources].every(
      ([name, source]) =>
        !held.sources.has(name) || held.sources.get(name) === source,
    )
  );
}

/**
 * The id of a use in its input scope. `local` is its id in its own slot, which
 * each placement of the slot repeats, and `base` is that id without its number.
 * `read` can read authored values, so it runs only when another slot of the
 * scope holds an id that the use can take.
 */
function scopeId(
  { held, sites }: InputIds,
  site: string | undefined,
  local: string,
  base: string,
  read: () => UseInputs,
): string {
  let ids = sites.get(site);
  if (!ids) sites.set(site, (ids = new Map<string, string>()));
  const placed = ids.get(local);
  if (placed !== undefined) return placed;
  let inputs: UseInputs | undefined;
  const taken = {
    has(id: string) {
      const use = held.get(id);
      return (
        use !== undefined &&
        (use.sites.has(site) || !oneInstance(use, (inputs ??= read())))
      );
    },
  };
  const id = taken.has(local) ? firstFreeId(base, taken) : local;
  ids.set(local, id);
  const use = held.get(id);
  if (use) use.sites.add(site);
  else
    held.set(id, {
      order: held.size,
      sites: new Set([site]),
      sources: new Map(),
    });
  return id;
}

/** Place a use, whose caller remembers its draft before React renders another use. */
export function instancePlacement(
  session: RenderSession,
  parent: Owner,
  local: InstanceId,
  read: () => UseInputs,
) {
  parent.seen.add(local.id);
  const owner = inputOwner(parent);
  const scope = inputScope(owner, parent.slotKey);
  const scopeKey = JSON.stringify(scope);
  let ids = session.inputIds.get(scopeKey);
  if (!ids) {
    ids = { held: new Map(), sites: new Map() };
    session.inputIds.set(scopeKey, ids);
  }
  const base = local.numbered ? local.id.replace(/-\d+$/u, "") : local.id;
  const id = scopeId(ids, parent.site, local.id, base, read);
  const use = ids.held.get(id)!;
  const firstSlot = session.slots.length;
  return {
    placement: {
      regionId: session.nextRegion(),
      key: digest(["mokly-instance-v1", ...scope, id]),
      id,
      owner,
      ...(parent.slotKey ? { slotKey: parent.slotKey } : {}),
      order: use.order,
      ...(id === base ? {} : { numbered: true }),
    },
    /** `propsKey` names the props of the use before a temporary edit. */
    remember(draft: InstanceDraft, propsKey: string) {
      use.record ??= useRecord(draft.componentPath, propsKey, draft.source);
      for (const { name, sourceSlotKey } of session.slots.slice(firstSlot))
        if (!use.sources.has(name)) use.sources.set(name, sourceSlotKey);
    },
  };
}

export function instanceProps(props: Record<string, unknown>) {
  const encoded = encodeProps(props);
  return { props: encoded.props, propsKey: encoded.key };
}

export function renderInstance(
  runtime: AuthoringRuntime,
  session: RenderSession,
  draft: InstanceDraft,
  output: ReactNode,
  capture: StyleCapture | null,
): ReactNode {
  return instanceRegion(runtime, session, draft, capture)(output);
}

/** Keep one placement when React retries the same component body. */
export function instanceRegion(
  runtime: AuthoringRuntime,
  session: RenderSession,
  draft: InstanceDraft,
  capture: StyleCapture | null,
): (output: ReactNode) => ReactNode {
  session.instances.push(draft);
  const { key, regionId, componentPath, propsKey } = draft;
  const React = runtime.react;
  const owner: Owner = { kind: "instance", instanceKey: key, seen: new Set() };
  const [start, end] = session.boundaries(
    `mokly-instance:start id="${regionId}" path="${componentPath}" instance="${key}" props="${propsKey}"`,
    `mokly-instance:end id="${regionId}"`,
  );
  return (output) =>
    React.createElement(
      React.Fragment,
      null,
      start,
      React.createElement(
        runtime.contexts.owner.Provider,
        { value: owner },
        capture?.wrap(componentPath, output) ?? output,
      ),
      end,
    );
}

/**
 * The source path of each file name of one render, or null for a file of a
 * dependency or under `node_modules`. A render resolves each file name once.
 */
export type SourcePaths = Map<string, string | null>;

/** Invocation metadata is secondary and must never expose an absolute path. */
export function invocationSource(
  value: unknown,
  root: string,
  dependencies: readonly string[] = [],
  paths: SourcePaths = new Map(),
): InvocationSource | undefined {
  if (value === undefined) return;
  if (!value || typeof value !== "object")
    throw new Error("invalid invocation source");
  const { fileName, lineNumber, columnNumber } = value as Record<
    string,
    unknown
  >;
  if (
    typeof fileName !== "string" ||
    !Number.isSafeInteger(lineNumber) ||
    !Number.isSafeInteger(columnNumber) ||
    Number(lineNumber) < 1 ||
    Number(columnNumber) < 1
  )
    throw new Error("invalid invocation source");
  let relative = paths.get(fileName);
  if (relative === undefined) {
    relative = sourcePath(fileName, root, dependencies);
    paths.set(fileName, relative);
  }
  if (relative === null) return;
  return {
    path: relative,
    line: Number(lineNumber),
    column: Number(columnNumber),
  };
}

/**
 * The source path of a file name, or null for a file of a dependency or under
 * `node_modules`. A path outside the source root throws on each call.
 */
function sourcePath(
  fileName: string,
  root: string,
  dependencies: readonly string[],
): string | null {
  const absolute = path.resolve(root, fileName);
  if (
    dependencies.some((directory) => {
      const relative = path.relative(directory, absolute);
      return (
        relative !== ".." &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative)
      );
    })
  )
    return null;
  const relative = path.relative(root, absolute).split(path.sep).join("/");
  if (
    !relative ||
    relative
      .split("/")
      .some((segment) => !segment || segment === "." || segment === "..") ||
    relative.includes("\\") ||
    relative.includes(":") ||
    relative.includes("\0")
  )
    throw new Error("invocation source is outside sourceRoot");
  if (relative.split("/").includes("node_modules")) return null;
  return relative;
}
