import { productStates } from "../product-families";
import type { ProductSituation } from "../product-situation";

import { agentLimitSituations } from "./agent-limits";

/**
 * The agents panel, open on the Agent tab of the right panel of a ready
 * publication. The panel after a turn is the folder's canonical drawing,
 * with no session, the start and a failed turn as its states and a running
 * turn as its fourth variant. Every other situation of a session is a
 * screen beside it: the install, a ready session, a stopped turn, an ended
 * session, an update onto a moved branch, a lost session, no login, another
 * member's session, a reviewer's panel, and Publish with its results and its
 * write. `agent-limits.ts` holds the refused starts and the credit notices.
 */
const agentSessionSituations = [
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
  // Mokly stops a turn at the 2-hour limit, and the log says so.
  {
    path: "product/viewer/standalone/agent/stopped/time-limit",
    family: "viewer",
    screen: "standalone",
    name: "time-limit",
    parent: "product/viewer/standalone/agent/stopped",
    states: ["default"],
  },
  // A session ends by its starter, by an owner, or unused, and keeps its
  // change for Publish.
  {
    path: "product/viewer/standalone/agent/ended",
    family: "viewer",
    screen: "standalone",
    name: "ended",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/ended/idle",
    family: "viewer",
    screen: "standalone",
    name: "idle",
    parent: "product/viewer/standalone/agent/ended",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/ended/owner",
    family: "viewer",
    screen: "standalone",
    name: "owner",
    parent: "product/viewer/standalone/agent/ended",
    states: ["default"],
  },
  // Update session runs as a turn that resolves the overlap.
  {
    path: "product/viewer/standalone/agent/update",
    family: "viewer",
    screen: "standalone",
    name: "update",
    parent: "product/viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/agent/update/running",
    family: "viewer",
    screen: "standalone",
    name: "running",
    parent: "product/viewer/standalone/agent/update",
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
] as const satisfies readonly ProductSituation[];

/** Every situation of the agents panel: a session's life, then its limits. */
export const agentPanelSituations = [
  ...agentSessionSituations,
  ...agentLimitSituations,
] as const;
