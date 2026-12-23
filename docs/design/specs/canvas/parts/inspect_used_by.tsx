import { mockLink } from "@mokly/mokly";

import {
  UsageList,
  type UsageRow,
} from "../../../../../packages/ui/src/usage-list/usage-list.js";

import { COMPONENT_IDENTITIES } from "./component_identity.js";
import { CANVAS_PAGES, type CanvasDestination } from "./destinations.js";
import {
  DETAILS_INSTANCES,
  TOOLBAR_INSTANCES,
  WELCOME_INSTANCES,
} from "./instance_records.js";
import type { CanvasInstance } from "./instances.js";

/**
 * The Used by section of a screen that the Example tour shows: the use case,
 * which opens its artboard. A screen has no recorded consumer.
 */
export function TourUsedBy() {
  return (
    <UsageList
      affected={[]}
      usedBy={[
        {
          href: mockLink(CANVAS_PAGES.useCase),
          id: "Example tour",
          key: "Example tour",
          kind: "use-case",
          removed: false,
          title: "Example tour",
        },
      ]}
    />
  );
}

/** The number of an entry's instances of one component, by its records. */
export function instancesOf(
  records: Readonly<Record<string, CanvasInstance>>,
  component: string,
): number {
  return Object.values(records).filter(
    (instance) => instance.component === component,
  ).length;
}

/** A consumer that uses a component itself, and the artboard that opens it. */
export function usageConsumer(
  title: string,
  to: CanvasDestination,
  instances: number,
  kind: UsageRow["kind"] = "screen",
): UsageRow {
  return {
    href: mockLink(to),
    id: title,
    key: title,
    kind,
    removed: false,
    title,
    use: { direct: true, instances },
  };
}

/**
 * The artboards of Welcome and Details that show their first instance of a
 * component selected: a Used by link opens the owning screen with its instance
 * selected, as the component explorer contract says.
 */
const SELECTED_IN: Readonly<
  Record<string, { welcome: CanvasDestination; details: CanvasDestination }>
> = {
  [COMPONENT_IDENTITIES.action.title]: {
    welcome: CANVAS_PAGES.selection,
    details: CANVAS_PAGES.addedWelcome,
  },
  [COMPONENT_IDENTITIES.toolbar.title]: {
    welcome: CANVAS_PAGES.selectionToolbar,
    details: CANVAS_PAGES.addedToolbar,
  },
};

/**
 * The screens that render a component, each opening the artboard that shows
 * its instance selected.
 */
function screenConsumers(component: string): UsageRow[] {
  const selected = SELECTED_IN[component];
  if (selected === undefined)
    throw new Error(`No selection artboard for ${component}`);
  return [
    usageConsumer(
      "Welcome",
      selected.welcome,
      instancesOf(WELCOME_INSTANCES, component),
    ),
    usageConsumer(
      "Details",
      selected.details,
      instancesOf(DETAILS_INSTANCES, component),
    ),
  ];
}

/**
 * The entries that use the Action, each opening the artboard that shows its
 * first Action selected. Welcome and Details render an Action and a Toolbar
 * with two Actions, and the Toolbar renders its two Actions.
 */
export function actionUsedBy(): UsageRow[] {
  const action = COMPONENT_IDENTITIES.action.title;
  return [
    ...screenConsumers(action),
    usageConsumer(
      COMPONENT_IDENTITIES.toolbar.title,
      CANVAS_PAGES.componentSetPrimary,
      instancesOf(TOOLBAR_INSTANCES, action),
      "component",
    ),
  ];
}

/** The Used by section of the Action in the shipped list: its consumers. */
export function ActionUsedBy() {
  return <UsageList affected={[]} usedBy={actionUsedBy()} />;
}

/** The Used by section of the Toolbar: Welcome and Details render one each. */
export function ToolbarUsedBy() {
  return (
    <UsageList
      affected={[]}
      usedBy={screenConsumers(COMPONENT_IDENTITIES.toolbar.title)}
    />
  );
}
