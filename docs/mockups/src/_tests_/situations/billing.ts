import type { ProductSituation } from "../product-situation";

export const billingSituations = [
  {
    path: "settings/billing/confirming",
    family: "settings",
    screen: "billing",
    name: "confirming",
    states: ["default"],
  },
  // The same landing after the Upgrade of a settings pane's plan line: the
  // Project pane's visibility question and the Workspace pane. On a compact
  // surface the full-screen route goes back to the pane that offered Upgrade.
  {
    path: "settings/billing/confirming/project",
    family: "settings",
    screen: "billing",
    name: "project",
    parent: "settings/billing/confirming",
    states: ["default"],
  },
  {
    path: "settings/billing/confirming/workspace",
    family: "settings",
    screen: "billing",
    name: "workspace",
    parent: "settings/billing/confirming",
    states: ["default"],
  },
  {
    path: "settings/billing/delayed",
    family: "settings",
    screen: "billing",
    name: "delayed",
    states: ["default"],
  },
  // Check again's write, a state of the delayed confirmation it belongs to.
  {
    path: "settings/billing/delayed/checking",
    family: "settings",
    screen: "billing",
    name: "checking",
    parent: "settings/billing/delayed",
    states: ["default"],
    pending: true,
  },
  {
    path: "settings/billing/trial",
    family: "settings",
    screen: "billing",
    name: "trial",
    states: ["default"],
  },
  // A Team period that accepts no overage, with one line under the limit for
  // each cause: the owner's reading, the admin's, and the other causes.
  {
    path: "settings/billing/on-hold",
    family: "settings",
    screen: "billing",
    name: "on-hold",
    sibling: true,
    states: ["default"],
  },
  {
    path: "settings/billing/on-hold/admin",
    family: "settings",
    screen: "billing",
    name: "admin",
    parent: "settings/billing/on-hold",
    states: ["default"],
  },
  {
    path: "settings/billing/on-hold/no-billing-period",
    family: "settings",
    screen: "billing",
    name: "no-billing-period",
    parent: "settings/billing/on-hold",
    states: ["default"],
  },
  {
    path: "settings/billing/on-hold/price-unverified",
    family: "settings",
    screen: "billing",
    name: "price-unverified",
    parent: "settings/billing/on-hold",
    states: ["default"],
  },
  {
    path: "settings/billing/on-hold/deletion-started",
    family: "settings",
    screen: "billing",
    name: "deletion-started",
    parent: "settings/billing/on-hold",
    states: ["default"],
  },
  {
    path: "settings/billing/past-due",
    family: "settings",
    screen: "billing",
    name: "past-due",
    states: ["default"],
  },
  {
    path: "settings/billing/ending",
    family: "settings",
    screen: "billing",
    name: "ending",
    states: ["default"],
  },
  {
    path: "settings/billing/admin",
    family: "settings",
    screen: "billing",
    name: "admin",
    states: ["default"],
  },
  {
    path: "settings/billing/admin-free",
    family: "settings",
    screen: "billing",
    name: "admin-free",
    states: ["default"],
  },
  {
    path: "settings/billing/unavailable",
    family: "settings",
    screen: "billing",
    name: "unavailable",
    states: ["default"],
  },
  {
    path: "settings/billing/unpriced",
    family: "settings",
    screen: "billing",
    name: "unpriced",
    states: ["default"],
  },
  // The Billing pane asked for by its address while the session and the
  // settings scope load, as Stripe returns to it, and its durable route on a
  // wide surface until it hands over to the dialog: the same wait, with each
  // pane that the route has no address for disabled in the rail.
  {
    path: "settings/billing/scope-loading",
    family: "settings",
    screen: "billing",
    name: "scope-loading",
    states: ["default"],
    pending: true,
  },
  {
    path: "settings/billing/route-loading",
    family: "settings",
    screen: "billing",
    name: "route-loading",
    states: ["default"],
    pending: true,
  },
  // Upgrade to Team's and Manage billing's writes, which leave for Stripe.
  {
    path: "settings/billing/checkout-opening",
    family: "settings",
    screen: "billing",
    name: "checkout-opening",
    states: ["default"],
    pending: true,
  },
  {
    path: "settings/billing/portal-opening",
    family: "settings",
    screen: "billing",
    name: "portal-opening",
    states: ["default"],
    pending: true,
  },
  // The Checkout landing that each setup form's Upgrade returns to, the pane
  // confirming the plan: the dialog over that form, whose Create project the
  // free plan keeps disabled beneath it until a read reports Team, and on a
  // compact surface the full-screen route in its place, whose way back
  // returns to the form.
  {
    path: "settings/billing/repository-step",
    family: "settings",
    screen: "billing",
    name: "repository-step",
    states: ["default"],
    gated: "Create project",
  },
  {
    path: "settings/billing/cli-form",
    family: "settings",
    screen: "billing",
    name: "cli-form",
    states: ["default"],
    gated: "Create project",
  },
  // The Checkout landing that an owner's Upgrade leads to from a viewer page
  // of a private project on the free plan: a branch's Team card, a pull
  // request's, a refused build's and the Agent tab's. Each page has its own
  // landing, whose Close and compact way back return to that page.
  {
    path: "settings/billing/viewer",
    family: "settings",
    screen: "billing",
    name: "viewer",
    states: ["default"],
  },
  {
    path: "settings/billing/viewer/pull-request",
    family: "settings",
    screen: "billing",
    name: "pull-request",
    parent: "settings/billing/viewer",
    states: ["default"],
  },
  {
    path: "settings/billing/viewer/build",
    family: "settings",
    screen: "billing",
    name: "build",
    parent: "settings/billing/viewer",
    states: ["default"],
  },
  {
    path: "settings/billing/viewer/agent",
    family: "settings",
    screen: "billing",
    name: "agent",
    parent: "settings/billing/viewer",
    states: ["default"],
  },
  // The pane in the desktop app's window, whose Stripe actions open the
  // browser: Upgrade to Team on the free plan, and Manage billing on Team.
  {
    path: "settings/billing/desktop",
    family: "settings",
    screen: "billing",
    name: "desktop",
    states: ["default"],
  },
  {
    path: "settings/billing/desktop/team",
    family: "settings",
    screen: "billing",
    name: "team",
    parent: "settings/billing/desktop",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
