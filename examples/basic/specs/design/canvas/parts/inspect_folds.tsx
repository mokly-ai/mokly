import { mockLink } from "@mokly/mokly";

import {
  UsageList,
  type UsageRow,
} from "../../../../../../packages/ui/src/usage-list/usage-list.js";

import { COMPONENT_IDENTITIES } from "./component_identity.js";
import { CANVAS_PAGES, type CanvasDestination } from "./destinations.js";
import {
  DETAILS_INSTANCES,
  TOOLBAR_INSTANCES,
  WELCOME_INSTANCES,
} from "./instance_records.js";
import type { CanvasInstance } from "./instances.js";

/**
 * The Usage section of a screen in the shipped list: a screen has no
 * recorded consumer, as its Usage tab says today.
 */
export function ScreenUsage() {
  return <UsageList affected={[]} usedBy={[]} />;
}

/** The views of a consumer that renders in both viewports and schemes. */
const CONSUMER_VIEWS = 4;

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
): UsageRow {
  return {
    direct: true,
    href: mockLink(to),
    id: title,
    instances,
    key: title,
    removed: false,
    title,
    views: CONSUMER_VIEWS,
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
    ),
  ];
}

/** The Usage section of the Action in the shipped list: its consumers. */
export function ActionUsage() {
  return <UsageList affected={[]} usedBy={actionUsedBy()} />;
}

/** The Usage section of the Toolbar: Welcome and Details render one each. */
export function ToolbarUsage() {
  return (
    <UsageList
      affected={[]}
      usedBy={screenConsumers(COMPONENT_IDENTITIES.toolbar.title)}
    />
  );
}
