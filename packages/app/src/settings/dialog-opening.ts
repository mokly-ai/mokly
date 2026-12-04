import { useRouter } from "expo-router";
import { useEffect } from "react";

import type { Resource } from "../data/use-resource";
import { replaceAddress } from "../navigation/address";
import { settingsPath } from "../navigation/paths";

import { recordBillingReturn } from "./billing-return";
import { availablePanes, resolvePane } from "./panes";
import { paneRoute, queryWithoutSettings } from "./routes";
import { scopeSlugs } from "./scope";
import type { SettingsScope } from "./scope";

/**
 * What the dialog does with the page beneath it once its scope is read. Each
 * time the Billing pane opens over a product page, also by a switch to it
 * inside the open dialog, the tab records that page for the pane's workspace,
 * with the dialog's own keys, such as its project, beside it, so a Checkout
 * landing can return to it with the same scope. Below the breakpoint the pane
 * is a full-screen route, so the query form hands over to it rather than
 * rendering nothing. That route replaces the page, so the record is made
 * first.
 */
export function useDialogOpening({
  open,
  compact,
  requested,
  scope,
  pathname,
  search,
}: {
  open: boolean;
  compact: boolean;
  requested: string | undefined;
  scope: Resource<SettingsScope>;
  pathname: string;
  search: string;
}): void {
  const router = useRouter();
  useEffect(() => {
    if (!open || scope.status !== "ready") return;
    const { workspace, project } = scope.value;
    const pane = resolvePane(
      requested,
      availablePanes({
        workspace: Boolean(workspace),
        project: Boolean(project),
        role: workspace?.role,
      }),
    );
    if (pane === "billing" && workspace) {
      recordBillingReturn(workspace.id, pathname, search, Date.now());
    }
    if (!compact) return;
    // The pane is one that the scope gives, so it has an address; the index
    // stands in for one without, as the full-screen layer's own redirect does.
    const route =
      paneRoute(pane, scopeSlugs(scope.value)) ??
      settingsPath({ pane: "sections" });
    const rest = queryWithoutSettings(search);
    replaceAddress(router, rest.length > 0 ? `${route}?${rest}` : route);
  }, [open, compact, scope, requested, router, pathname, search]);
}
