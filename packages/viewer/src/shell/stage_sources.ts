/** Source and usage projection for saved and temporary stage views. */

import {
  RENDERS_PATH,
  RENDER_ID,
  currentDocumentPath,
  encodeUrlPath,
} from "@mokly/model";
import type { CatalogueUsage } from "@mokly/model";

import type {
  ShellCatalogueUsage,
  ShellCatalogueView,
} from "../catalogue/scoped_types.js";
import type { ComponentViewRecord } from "../components/view_types.js";
import type { GeneratedComponentView } from "../components/views.js";
import { viewRoute } from "../navigation/routes.js";

export const unavailableUsage: CatalogueUsage = { status: "unavailable" };
const pendingUsage: CatalogueUsage = { status: "pending" };
const generatedUsages = new WeakMap<ComponentViewRecord, CatalogueUsage>();
const renderPrefix = `/${RENDERS_PATH}/`;

export function framePath(path: string, fragment?: string): string {
  const source = `/${encodeUrlPath(path)}`;
  return fragment ? `${source}#${encodeURIComponent(fragment)}` : source;
}

export function frameSource(
  entry: { path: string; kind: "component" | "screen" },
  view: ShellCatalogueView | undefined,
  fragment?: string,
  stepIndex?: number,
): string | undefined {
  if (!view) return;
  return framePath(
    currentDocumentPath(viewRoute(entry.path, view.viewport, view.colorScheme)),
    stepIndex === undefined || stepIndex === 0 ? fragment : undefined,
  );
}

/** A view whose entry detail is not held yet has pending usage in its frame. */
export function shellFrameUsage(
  usage: ShellCatalogueUsage | undefined,
): CatalogueUsage {
  if (!usage) return unavailableUsage;
  return usage.status === "omitted" ? pendingUsage : usage;
}

export function generatedView(
  views: readonly GeneratedComponentView[] | undefined,
  variantPath: string | undefined,
  viewport: "desktop" | "mobile",
  colorScheme: "dark" | "light",
): GeneratedComponentView | undefined {
  return views?.find(
    (view) =>
      view.viewport === viewport &&
      view.colorScheme === colorScheme &&
      (view.variantPath === undefined || view.variantPath === variantPath),
  );
}

export function generatedFrameSource(
  view: GeneratedComponentView,
  fragment?: string,
  stepIndex?: number,
): string {
  const source = view.path.startsWith("/")
    ? view.path
    : framePath(currentDocumentPath(view.path));
  return fragment && (stepIndex === undefined || stepIndex === 0)
    ? `${source}#${encodeURIComponent(fragment)}`
    : source;
}

export function generatedUsage(view: GeneratedComponentView): CatalogueUsage {
  const record = view.usage;
  if (!record) return unavailableUsage;
  const current = generatedUsages.get(record);
  if (current) return current;
  const usage: CatalogueUsage = {
    status: "ready",
    instances: [...record.instances],
    slots: [...record.slots],
    ranges: [...record.ranges],
  };
  generatedUsages.set(record, usage);
  return usage;
}

export function resolvedFrameSource(
  source: string | undefined,
  baseUrl: string | URL | undefined,
): string | undefined {
  return source && baseUrl ? new URL(source, baseUrl).href : source;
}

/** Whether a view is a live edit's temporary render. */
export function temporaryView(
  view: GeneratedComponentView | undefined,
): boolean {
  return view?.path.startsWith(renderPrefix) ?? false;
}

/** Saved workspace views get their key from the detail. Temporary documents have their own URL. */
export function stageDocumentKey(
  view: ShellCatalogueView | undefined,
  preview: GeneratedComponentView | undefined,
): string | undefined {
  const key = view?.documentKey;
  return temporaryView(preview) || key?.status !== "ready"
    ? undefined
    : key.value;
}

/** The render route gives a temporary view its map identity. */
export function stageRenderId(path: string | undefined): string | undefined {
  if (!path?.startsWith(renderPrefix)) return;
  const [id, document] = path.slice(renderPrefix.length).split("/", 2);
  if (id && document && RENDER_ID.test(id) && id !== "." && id !== "..")
    return id;
}
