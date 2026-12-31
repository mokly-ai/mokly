import {
  currentDocumentPath,
  isEntryPath,
  isLinkPath,
  isLogicalFragment,
} from "@mokly/viewer/data";

import { brand } from "../authoring/definition-fields.js";
import type { EntryReference } from "../authoring/types.js";
import type { LiveLinkTable } from "../generated/sidecar/LiveLinkTable.js";

import { urlPart } from "./asset-urls.js";
import { documentRelativeUrl } from "./relative-url.js";

const bindings = new WeakMap<object, string>();
const pending: Array<{
  read: () => Record<string, unknown>;
  paths: Record<string, string>;
}> = [];
const references = new Map<string, object>();
const tokens = new WeakMap<object, string>();

export function bindLinks(
  read: () => Record<string, unknown>,
  paths: Record<string, string>,
) {
  pending.push({ read, paths });
}

function pathFor(definition: object): string | undefined {
  for (const { read, paths } of pending.splice(0)) {
    const exports = read();
    for (const [name, path] of Object.entries(paths)) {
      const value = exports[name];
      if (value && typeof value === "object" && brand in value)
        bindings.set(value, path);
    }
  }
  return bindings.get(definition);
}

export function mockLink(to: EntryReference, fragment?: string): string {
  if (typeof to === "string" ? !isLinkPath(to) : !to || !(brand in to))
    throw new Error("link target must be a catalogue path or a definition");
  if (fragment !== undefined && !isLogicalFragment(fragment))
    throw new Error("link fragment must be a bare HTML id");
  let path: string;
  if (typeof to === "string") path = to;
  else {
    path = tokens.get(to) ?? `mokly-reference:[${references.size}]`;
    tokens.set(to, path);
    references.set(path, to);
  }
  return `mock:${path}${fragment ? `#${fragment}` : ""}`;
}

export interface LinkAddress {
  href: string;
  marker?: string;
}

export function liveLinkAddress(
  base: string,
  routes: LiveLinkTable["routes"],
): (value: string) => LinkAddress | undefined {
  const targets = new Map(
    Object.entries(routes).map(([path, route]) => [
      path.toLowerCase(),
      { path, route },
    ]),
  );
  return (value) => {
    if (!value.startsWith("mock:")) return;
    const [written = "", fragment] = value.slice(5).split(/#(.*)/su);
    if (fragment !== undefined && !isLogicalFragment(fragment)) return;
    const target = references.get(written);
    const path = target ? pathFor(target) : logicalPath(base, written);
    const link = path && targets.get(path.toLowerCase());
    if (!link) return;
    const href =
      documentRelativeUrl(`/${currentDocumentPath(link.route)}`) +
      (fragment === undefined ? "" : `#${urlPart(fragment)}`);
    const wire =
      link.path.length <= 256 &&
      (fragment === undefined ||
        (fragment.length <= 256 &&
          /^[A-Za-z][A-Za-z0-9_:.-]*$/u.test(fragment)));
    return {
      href,
      ...(wire
        ? { marker: link.path + (fragment === undefined ? "" : `#${fragment}`) }
        : {}),
    };
  };
}

function logicalPath(base: string, path: string): string | undefined {
  if (!isLinkPath(path)) return;
  if (!path.startsWith(".")) return path;
  const segments = base ? base.split("/") : [];
  for (const part of path.split("/")) {
    if (part === "..") {
      if (segments.pop() === undefined) return;
    } else if (part !== ".") segments.push(part);
  }
  const resolved = segments.join("/");
  return isEntryPath(resolved) ? resolved : undefined;
}
