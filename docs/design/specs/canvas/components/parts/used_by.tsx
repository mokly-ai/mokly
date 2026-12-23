import { mockLink } from "@mokly/mokly";

import {
  UsageList,
  type UsageRow,
} from "../../../../../../packages/ui/src/usage-list/usage-list.js";
import {
  PendingUsedBy,
  type PendingDetails,
} from "../../loading/parts/details.js";
import { COMPONENT_IDENTITIES } from "../../parts/component_identity.js";
import {
  actionUsedBy,
  instancesOf,
  usageConsumer,
} from "../../parts/inspect_used_by.js";
import {
  DETAILS_INSTANCES,
  WELCOME_INSTANCES,
} from "../../parts/instance_records.js";

import { EXPLORER_PAGES as E } from "./destinations.js";

/**
 * The screens that the Action branch's change affects, each opening its own
 * Side by side comparison. The contract lists affected screens, so the
 * Toolbar, a component, appears under Used by alone.
 */
function affectedScreens(): UsageRow[] {
  const action = COMPONENT_IDENTITIES.action.title;
  return [
    usageConsumer(
      "Welcome",
      E.explorerAffected,
      instancesOf(WELCOME_INSTANCES, action),
    ),
    usageConsumer(
      "Details",
      E.explorerAffectedDetails,
      instancesOf(DETAILS_INSTANCES, action),
    ),
  ];
}

/**
 * More consumers than the depicted catalogue holds, for the states of a long
 * list. No artboard shows them, so their rows are pictures. The last two use
 * the Action through another component.
 */
const SAMPLE_CONSUMERS: readonly UsageRow[] = (
  [
    ["Invoice list", "screen", 4, true],
    ["Payment method", "screen", 2, true],
    ["Empty state", "component", 1, true],
    ["Team members", "screen", 5, true],
    ["Account settings", "screen", 2, true],
    ["Sign in", "screen", 1, false],
    ["Notifications", "screen", 3, false],
  ] as const
).map(([title, kind, instances, direct]) => ({
  id: title,
  key: title,
  kind,
  removed: false,
  title,
  use: { direct, instances },
}));

/**
 * What a state of Default's Used by shows: the Action's lists, a long list
 * with its first rows or with all of them, or the family file of the Action
 * and its variants while it loads or after its load failed.
 */
export type DefaultUsedByState =
  "all" | "failed" | "loading" | "long" | "usage";

/**
 * The family file in each state that waits for it: one file holds the Action
 * and its variants, so Default's page waits for that file alone. Try again
 * loads it again, which shows it loading.
 */
export const PENDING_DETAILS = {
  loading: { status: "loading" },
  failed: { status: "failed", retry: E.explorerUsageLoading },
} as const satisfies Record<PendingDetails["status"], PendingDetails>;

/**
 * Used by for the Action's saved variant Default, which shows the Action's
 * own lists: its consumers, and the screens that its change affects. A long
 * list shows its first five rows, and Show all opens the state with every
 * row, whose Show fewer returns. Until the family file arrives, the section
 * waits without a count, and after a failed load it offers Try again.
 */
export function DefaultUsedBy({ state }: { state: DefaultUsedByState }) {
  if (state === "failed" || state === "loading")
    return <PendingUsedBy details={PENDING_DETAILS[state]} />;
  if (state === "usage")
    return <UsageList affected={affectedScreens()} usedBy={actionUsedBy()} />;
  const all = state === "all";
  return (
    <UsageList
      affected={affectedScreens()}
      initiallyExpanded={all}
      toggleHref={mockLink(all ? E.explorerUsageLong : E.explorerUsageAll)}
      usedBy={[...actionUsedBy(), ...SAMPLE_CONSUMERS]}
    />
  );
}

/**
 * Farewell, a former consumer of the Action that the removal branch removed,
 * in the affected list: it rendered one Action in each of its two Light
 * views, and its row opens its Removed state, which shows its previous
 * version.
 */
function removedConsumer(): UsageRow {
  return {
    href: mockLink(E.explorerConsumer),
    id: "Farewell",
    key: "Farewell",
    kind: "screen",
    removed: true,
    title: "Farewell",
    use: { direct: true, instances: 1 },
  };
}

/**
 * Used by for the removed Compact. A removed variant keeps its own lists:
 * the consumers of the Action, and the screens that the change affects,
 * which keep Farewell, a removed former consumer. Removing a saved variant
 * changes no current consumer's render, so Welcome and Details stay out of
 * that list.
 */
export function RemovedUsedBy() {
  return <UsageList affected={[removedConsumer()]} usedBy={actionUsedBy()} />;
}
