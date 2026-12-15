import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { RuleEvidence } from "../../packages/model/dist/index.js";
import type {
  ComparedEntry,
  ReviewView,
  ViewResourceEvidence,
} from "../../packages/viewer/dist/review/types.js";
import { viewEvidenceReasons } from "../../packages/viewer/dist/review/view_evidence.js";
import type { WorkspaceData } from "../../packages/viewer/dist/shell/workspace_data.js";
import { WorkspaceEvidence } from "../../packages/viewer/dist/shell/workspace_evidence.js";

export const RULES = "static/rule.css";

export function savedViews(
  path: string,
  status: "Changed" | "Unmodified",
): WorkspaceData["variants"] {
  return [
    { value: { path }, removed: false, comparisonEligible: true, status },
  ] as unknown as WorkspaceData["variants"];
}

/** The entry detail's evidence of one view, as the shell presents it. */
export function evidence(
  viewport: "mobile" | "desktop",
  colorScheme: "light" | "dark",
  rules: readonly RuleEvidence[],
): ViewResourceEvidence {
  return {
    viewport,
    colorScheme,
    ...viewEvidenceReasons({ rules: [...rules], resources: [] }),
  };
}

export function view(
  viewport: "mobile" | "desktop",
  colorScheme: "light" | "dark",
  rules: readonly RuleEvidence[],
): ReviewView {
  return {
    viewport,
    colorScheme,
    state: "changed",
    ignoredIds: [],
    rules: [...rules],
  };
}

export function screenWorkspace(
  resourceEvidence: readonly ViewResourceEvidence[],
): WorkspaceData {
  return {
    base: "main",
    status: "Changed",
    entry: { path: "home", kind: "screen", title: "Home", views: [] },
    resourceEvidence,
    components: [],
    comparisonEligible: true,
    comparisons: true,
    inputChanges: [],
    relatedComponents: [],
    usedBy: [],
    affected: [],
    removed: false,
    variants: [],
    views: [],
  } as unknown as WorkspaceData;
}

/**
 * A component workspace whose shown saved view keeps these rule records in
 * its entry detail, the evidence a route shows before any comparison loads.
 */
export function componentWorkspace(
  status: "Changed" | "Unmodified",
  rules: readonly RuleEvidence[],
  id = "action",
): WorkspaceData {
  return {
    base: "main",
    status,
    entry: { path: id, kind: "component", title: id, views: [] },
    component: { path: id, title: id, kind: "component" },
    reasons: [{ kind: "dependency", path: RULES }],
    resourceEvidence: [evidence("mobile", "light", rules)],
    components: [],
    comparisonEligible: true,
    comparisons: true,
    inputChanges: [],
    relatedComponents: [],
    usedBy: [],
    affected: [],
    removed: false,
    variants: [],
    views: [],
  } as unknown as WorkspaceData;
}

/** The screen `home`'s compared views, changed by the stylesheet they keep. */
export function screenEntry(views: ReviewView[]): ComparedEntry {
  return {
    path: "home",
    basePath: "home",
    reasons: [{ kind: "dependency", path: RULES }],
    views,
  };
}

export function render(
  data: WorkspaceData,
  variantPath?: string,
  compared = false,
): string {
  return renderToStaticMarkup(
    createElement(WorkspaceEvidence, {
      compared,
      data,
      ...(variantPath ? { variantPath } : {}),
    }),
  );
}
