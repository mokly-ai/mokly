import { productStates } from "../product-families";
import type { ProductSituation } from "../product-situation";

/**
 * The agents panel, open on the Agent tab of the right panel of a ready
 * publication. The panel after a turn is the folder's canonical drawing,
 * with no session, the start and a failed turn as its states and a running
 * turn as its fourth variant. Every other situation of a session is a
 * screen beside it: the install, a ready session, a stopped turn, a lost
 * session, no login, another member's session, a reviewer's panel, Publish
 * with its results and its write, the refused starts, and the credit
 * notices. The spent Free minutes are a screen of the credits folder, with
 * the notice of a member who is not an owner as their variant.
 */
export const agentPanelSituations = [
  {
    path: "product/viewer/standalone/agent",
    family: "viewer",
    screen: "standalone",
    name: "agent",
    states: productStates,
  },
  {
    path: "product/viewer/standalone/agent/working",
    family: "viewer",
    screen: "standalone",
    name: "working",
    parent: "product/viewer/standalone/agent",
    states: ["default"],
  },
  // The composer waits while the session installs, as it does while the
  // session starts.
  {
    path: "product/viewer/standalone/agent/installing",
    family: "viewer",
    screen: "standalone",
    name: "installing",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "product/viewer/standalone/agent/ready",
    family: "viewer",
    screen: "standalone",
    name: "ready",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  // On a phone, the ready session with the tab's sheet closed, where the
  // dock names the Agent tab.
  {
    path: "product/viewer/standalone/agent/ready/closed",
    family: "viewer",
    screen: "standalone",
    name: "closed",
    parent: "product/viewer/standalone/agent/ready",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/stopped",
    family: "viewer",
    screen: "standalone",
    name: "stopped",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/lost",
    family: "viewer",
    screen: "standalone",
    name: "lost",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/no-login",
    family: "viewer",
    screen: "standalone",
    name: "no-login",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/reader",
    family: "viewer",
    screen: "standalone",
    name: "reader",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/reviewer",
    family: "viewer",
    screen: "standalone",
    name: "reviewer",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/publish",
    family: "viewer",
    screen: "standalone",
    name: "publish",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/publish/pull-request",
    family: "viewer",
    screen: "standalone",
    name: "pull-request",
    parent: "product/viewer/standalone/agent/publish",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/publish/moved",
    family: "viewer",
    screen: "standalone",
    name: "moved",
    parent: "product/viewer/standalone/agent/publish",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/publish/protected",
    family: "viewer",
    screen: "standalone",
    name: "protected",
    parent: "product/viewer/standalone/agent/publish",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/publish/permission",
    family: "viewer",
    screen: "standalone",
    name: "permission",
    parent: "product/viewer/standalone/agent/publish",
    states: ["default"],
  },
  // Publish's write holds its control busy until GitHub answers.
  {
    path: "product/viewer/standalone/agent/publishing",
    family: "viewer",
    screen: "standalone",
    name: "publishing",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "product/viewer/standalone/agent/plan",
    family: "viewer",
    screen: "standalone",
    name: "plan",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/plan/reader",
    family: "viewer",
    screen: "standalone",
    name: "reader",
    parent: "product/viewer/standalone/agent/plan",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/fork",
    family: "viewer",
    screen: "standalone",
    name: "fork",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/credits",
    family: "viewer",
    screen: "standalone",
    name: "credits",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/credits/low",
    family: "viewer",
    screen: "standalone",
    name: "low",
    parent: "product/viewer/standalone/agent/credits",
    states: ["default"],
  },
  // The Free notice is the owner's, and the member who is not an owner reads
  // it beside: a screen in the credits folder with its reader variant.
  {
    path: "product/viewer/standalone/agent/credits/spent",
    family: "viewer",
    screen: "standalone",
    name: "spent",
    parent: "product/viewer/standalone/agent/credits",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/credits/spent/reader",
    family: "viewer",
    screen: "standalone",
    name: "reader",
    parent: "product/viewer/standalone/agent/credits/spent",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/credits/overage",
    family: "viewer",
    screen: "standalone",
    name: "overage",
    parent: "product/viewer/standalone/agent/credits",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/credits/limit",
    family: "viewer",
    screen: "standalone",
    name: "limit",
    parent: "product/viewer/standalone/agent/credits",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/credits/trial",
    family: "viewer",
    screen: "standalone",
    name: "trial",
    parent: "product/viewer/standalone/agent/credits",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
