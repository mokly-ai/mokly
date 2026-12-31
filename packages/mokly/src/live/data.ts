import { isEntryPath } from "@mokly/viewer/data";

import type { RenderContext } from "../authoring/types.js";
import type { LiveRenderData } from "../generated/sidecar/LiveRenderData.js";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function linkTable(value: unknown): value is LiveRenderData["links"] {
  return (
    record(value) &&
    Object.entries(value).every(
      ([path, href]) =>
        isEntryPath(path) &&
        typeof href === "string" &&
        href.length > 0 &&
        !/^(?:\/|[a-z][a-z0-9+.-]*:)|[\\#\0]/iu.test(href),
    )
  );
}

type RuntimeData = Omit<LiveRenderData, "props" | "variant" | "viewport"> &
  RenderContext & {
    props: Record<string, unknown>;
    variant: string | undefined;
  };

export function liveRenderData(value: Record<string, unknown>): RuntimeData {
  const { entry, props, viewport, colorScheme, variant, linkBase, links } =
    value;
  if (
    !record(entry) ||
    !isEntryPath(entry.path) ||
    typeof entry.title !== "string" ||
    !record(props) ||
    (viewport !== "desktop" && viewport !== "mobile") ||
    (colorScheme !== "dark" && colorScheme !== "light") ||
    (variant !== undefined && typeof variant !== "string") ||
    (linkBase !== "" && !isEntryPath(linkBase)) ||
    !linkTable(links)
  )
    throw new Error("invalid live view data");
  return {
    entry: { path: entry.path, title: entry.title },
    props,
    viewport,
    colorScheme,
    variant,
    linkBase,
    links,
  };
}
