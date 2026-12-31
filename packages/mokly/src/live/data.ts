import { currentDocumentPath, isEntryPath } from "@mokly/viewer/data";

import type { RenderContext } from "../authoring/types.js";
import type { LiveLinkTable } from "../generated/sidecar/LiveLinkTable.js";
import type { LiveRenderData } from "../generated/sidecar/LiveRenderData.js";

import { documentRelativeUrl } from "./relative-url.js";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function documentRoute(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const separator = value.lastIndexOf("/");
  return (
    separator > 0 &&
    isEntryPath(value.slice(0, separator)) &&
    /^index(?:\.(?:desktop|mobile))?(?:\.dark)?\.html$/u.test(
      value.slice(separator + 1),
    )
  );
}

async function readLinkTable(url: URL): Promise<LiveLinkTable["routes"]> {
  const response = await fetch(url, {
    cache: "no-cache",
    mode: "same-origin",
    redirect: "error",
  });
  if (!response.ok) throw new Error("live link table could not load");
  const value: unknown = await response.json();
  if (
    !record(value) ||
    value.version !== 1 ||
    Object.keys(value).length !== 2 ||
    !record(value.routes) ||
    !Object.entries(value.routes).every(
      ([path, route]) => isEntryPath(path) && documentRoute(route),
    )
  )
    throw new Error("invalid live link table");
  return value.routes as LiveLinkTable["routes"];
}

export type RuntimeData = Omit<
  LiveRenderData,
  "props" | "variant" | "viewport" | "linkTable"
> &
  RenderContext & {
    props: Record<string, unknown>;
    variant: string | undefined;
    routes: LiveLinkTable["routes"];
  };

export async function liveRenderData(
  value: Record<string, unknown>,
): Promise<RuntimeData> {
  const { entry, props, viewport, colorScheme, variant, linkBase, linkTable } =
    value;
  if (
    !record(entry) ||
    !isEntryPath(entry.path) ||
    typeof entry.title !== "string" ||
    !record(props) ||
    (viewport !== "desktop" && viewport !== "mobile") ||
    (colorScheme !== "dark" && colorScheme !== "light") ||
    (variant !== undefined && typeof variant !== "string") ||
    (linkBase !== "" && !isEntryPath(linkBase))
  )
    throw new Error("invalid live view data");
  const pathname = `/${currentDocumentPath(`mokly.live/links.${viewport}.${colorScheme}.json`)}`;
  if (linkTable !== documentRelativeUrl(pathname))
    throw new Error("invalid live link table URL");
  const routes = await readLinkTable(new URL(linkTable, location.href));
  return {
    entry: { path: entry.path, title: entry.title },
    props,
    viewport,
    colorScheme,
    variant,
    linkBase,
    routes,
  };
}
