import path from "node:path";

import type { ReactNode } from "react";

import type { InputOwner } from "../generated/sidecar/InputOwner.js";
import type { InstanceDraft } from "../generated/sidecar/InstanceDraft.js";
import type { InvocationSource } from "../generated/sidecar/InvocationSource.js";

import { digest, encodeProps } from "./data.js";
import type { TakenIds } from "./instance-names.js";
import type {
  AuthoringRuntime,
  HeldId,
  Owner,
  RenderSession,
  StyleCapture,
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

/** The inputs of a use that every placement of one instance shares. */
export interface PlacedInputs {
  componentPath: string;
  propsKey: string;
  source?: InvocationSource | undefined;
}

export function instancePlacement(
  session: RenderSession,
  parent: Owner,
  { componentPath, propsKey, source }: PlacedInputs,
  resolve: (taken: TakenIds) => { id: string; numbered: boolean },
) {
  const owner = inputOwner(parent);
  const scope = inputScope(owner, parent.slotKey);
  const scopeKey = JSON.stringify(scope);
  let held = session.inputIds.get(scopeKey);
  if (!held) {
    held = new Map<string, HeldId>();
    session.inputIds.set(scopeKey, held);
  }
  const record = JSON.stringify([
    componentPath,
    propsKey,
    source && [source.path, source.line, source.column],
  ]);
  const { id, numbered } = resolve({
    has(id) {
      if (parent.seen.has(id)) return true;
      const holder = held.get(id);
      // Another placement of this slot repeats its ids. So does the same use in
      // another slot, such as in the rows of one list.
      return (
        holder !== undefined &&
        !holder.sites.has(parent.site) &&
        holder.record !== record
      );
    },
  });
  parent.seen.add(id);
  let holder = held.get(id);
  if (!holder) {
    holder = { order: held.size, record, sites: new Set() };
    held.set(id, holder);
  }
  holder.sites.add(parent.site);
  return {
    regionId: session.nextRegion(),
    key: digest(["mokly-instance-v1", ...scope, id]),
    id,
    owner,
    ...(parent.slotKey ? { slotKey: parent.slotKey } : {}),
    order: holder.order,
    ...(numbered ? { numbered } : {}),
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
