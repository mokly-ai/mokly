import type { ColorScheme, Viewport } from "@mokly/model";

import type {
  ShellCatalogueRoutedEntry,
  ShellCatalogueScreen,
  ShellCatalogueComponent,
} from "../catalogue/scoped_types.js";
import { viewRoute } from "../navigation/routes.js";

import type { ComponentViewRecord } from "./view_types.js";

export interface GeneratedComponentView {
  viewport: Viewport;
  colorScheme: ColorScheme;
  path: string;
  variantPath?: string;
  usage?: ComponentViewRecord;
}

/**
 * Derive the view documents of a screen or component entry. A component
 * parent renders its own props, so it has views like each of its variants.
 */
export function generatedViews(
  entry: ShellCatalogueRoutedEntry,
): GeneratedComponentView[] {
  if (entry.kind === "component") return fragmentViews(entry, entry.path);
  if (entry.kind === "screen") return fragmentViews(entry);
  return [];
}

/** Add routes and detail usage to the index's ordered view list. */
function fragmentViews(
  entry: ShellCatalogueScreen | ShellCatalogueComponent,
  variantPath?: string,
): GeneratedComponentView[] {
  return entry.views.map((view) => {
    const { viewport, colorScheme } = view;
    const usage: ComponentViewRecord | undefined =
      view.usage.status === "ready"
        ? {
            viewport,
            colorScheme,
            instances: view.usage.instances,
            slots: view.usage.slots,
            ranges: view.usage.ranges,
            styles: [],
            resources: [],
          }
        : undefined;
    return {
      viewport,
      colorScheme,
      path: viewRoute(entry.path, viewport, colorScheme),
      ...(usage ? { usage } : {}),
      ...(variantPath ? { variantPath } : {}),
    };
  });
}
