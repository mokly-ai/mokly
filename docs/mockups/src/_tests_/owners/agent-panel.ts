import type { Owner } from "../app-regions";

/**
 * The application file that will draw the agents panel. Until it exists,
 * every drawing of the panel waits for it, so the label comparison skips
 * them.
 */
const panel = { region: "agent", pending: "viewer/agent-panel.tsx" } as const;

export const agentPanelOwners = {
  "product/viewer/standalone/agent": panel,
  "product/viewer/standalone/agent/working": panel,
  "product/viewer/standalone/agent/installing": panel,
  "product/viewer/standalone/agent/ready": panel,
  "product/viewer/standalone/agent/ready/closed": panel,
  "product/viewer/standalone/agent/stopped": panel,
  "product/viewer/standalone/agent/stopped/time-limit": panel,
  "product/viewer/standalone/agent/ended": panel,
  "product/viewer/standalone/agent/ended/idle": panel,
  "product/viewer/standalone/agent/ended/owner": panel,
  "product/viewer/standalone/agent/update": panel,
  "product/viewer/standalone/agent/update/running": panel,
  "product/viewer/standalone/agent/lost": panel,
  "product/viewer/standalone/agent/no-login": panel,
  "product/viewer/standalone/agent/reader": panel,
  "product/viewer/standalone/agent/reviewer": panel,
  "product/viewer/standalone/agent/publish": panel,
  "product/viewer/standalone/agent/publish/pull-request": panel,
  "product/viewer/standalone/agent/publish/moved": panel,
  "product/viewer/standalone/agent/publish/protected": panel,
  "product/viewer/standalone/agent/publish/permission": panel,
  "product/viewer/standalone/agent/publishing": panel,
  "product/viewer/standalone/agent/plan": panel,
  "product/viewer/standalone/agent/plan/reader": panel,
  "product/viewer/standalone/agent/fork": panel,
  "product/viewer/standalone/agent/running-limit": panel,
  "product/viewer/standalone/agent/credits": panel,
  "product/viewer/standalone/agent/credits/low": panel,
  "product/viewer/standalone/agent/credits/spent": panel,
  "product/viewer/standalone/agent/credits/spent/reader": panel,
  "product/viewer/standalone/agent/credits/overage": panel,
  "product/viewer/standalone/agent/credits/limit": panel,
  "product/viewer/standalone/agent/credits/limit/reader": panel,
  "product/viewer/standalone/agent/credits/trial": panel,
} as const satisfies Record<string, Owner>;
