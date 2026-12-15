import { CANVAS_PAGES } from "../canvas/parts/destinations.js";
import type { CatalogueNavigationProps } from "../library/chrome/catalogue-navigation.js";

type NavigationRow = CatalogueNavigationProps["rows"][number];
type NavigationRows = CatalogueNavigationProps["rows"];

/** Components depicted in the example catalogue and component explorer. */
type ComponentNavigationIdentity =
  "action" | "toolbar" | "help-hint" | "badge" | "checklist";

interface ComponentVariantNavigationDefinition {
  id: string;
  title: string;
  to?: NavigationRow["to"];
}

interface ComponentNavigationDefinition {
  id: string;
  title: string;
  variants: readonly ComponentVariantNavigationDefinition[];
}

/**
 * Action and Toolbar mirror the real example registrations. Help hint and Badge
 * are synthetic component-explorer fixtures with the saved Default state their
 * mockups depict. The catalogue lists no variants, so each variant row only
 * marks its parent's row and gives Inspect its target: a Canvas artboard that
 * shows that variant, or a depiction when no artboard shows it. The parent row
 * opens the parent's own page.
 */
export const COMPONENT_NAVIGATION = {
  action: {
    id: "example/components/action",
    title: "Action",
    variants: [
      {
        id: "example/components/action/default",
        title: "Default",
        to: CANVAS_PAGES.explorerUsage,
      },
      {
        id: "example/components/action/disabled",
        title: "Disabled",
        to: CANVAS_PAGES.componentSetDisabled,
      },
      { id: "example/components/action/secondary", title: "Secondary" },
    ],
  },
  toolbar: {
    id: "example/components/toolbar",
    title: "Toolbar",
    variants: [{ id: "example/components/toolbar/default", title: "Default" }],
  },
  "help-hint": {
    id: "help-hint",
    title: "Help hint",
    variants: [{ id: "help-hint-default", title: "Default" }],
  },
  badge: {
    id: "badge",
    title: "Badge",
    variants: [{ id: "badge-default", title: "Default" }],
  },
  checklist: {
    id: "checklist",
    title: "Checklist",
    variants: [{ id: "checklist-default", title: "Default" }],
  },
} as const satisfies Record<
  ComponentNavigationIdentity,
  ComponentNavigationDefinition
>;

/** Component-variant rows of one parent, in authored order. */
export function componentVariantRows(
  identity: ComponentNavigationIdentity,
  depth: number,
): NavigationRows {
  return COMPONENT_NAVIGATION[identity].variants.map((variant) => ({
    key: variant.id,
    depth,
    kind: "variant" as const,
    label: variant.title,
    ...("to" in variant ? { to: variant.to } : {}),
  }));
}
