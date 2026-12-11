/** The operator record fixtures and helpers that the record tests share. */
import type {
  OperatorUserDetail,
  OperatorWorkspaceDetail,
} from "../../api/types";
import { answers, failures } from "../resource-doubles";

import { reader } from "./session-doubles";

export const samId = "01994f10-0000-7000-8000-00000000d001";
export const teamId = "01994f10-0000-7000-8000-00000000d002";
export const fieldnotesId = "01994f10-0000-7000-8000-00000000d003";

export const sam: OperatorUserDetail = {
  id: samId,
  email: "sam@example.com",
  githubLogin: "samokafor",
  createdAt: "2026-09-02T12:00:00Z",
  lastActiveOn: null,
  activeSessions: 1,
  workspaces: [
    {
      workspace: {
        id: fieldnotesId,
        name: "Fieldnotes",
        slug: "fieldnotes",
        plan: "free",
      },
      role: "owner",
    },
  ],
  grants: [
    {
      id: "01994f10-0000-7000-8000-00000000d004",
      projectId: "01994f10-0000-7000-8000-00000000d005",
      projectName: "Mokly Cloud",
      workspace: {
        id: teamId,
        name: "Mokly Team",
        slug: "mokly-team",
        plan: "team",
      },
      role: "reviewer",
    },
  ],
};

export const team: OperatorWorkspaceDetail = {
  id: teamId,
  name: "Mokly Team",
  slug: "mokly-team",
  plan: "team",
  createdAt: "2026-03-02T12:00:00Z",
  stripeCustomerId: "cus_team",
  subscription: {
    status: "active",
    trialEnd: null,
    currentPeriodEnd: "2026-10-15T12:00:00Z",
    cancelAtPeriodEnd: false,
    paymentFailedAt: null,
  },
  editorSeats: 4,
  collaboratorSeats: 1,
  members: [{ userId: samId, email: "sam@example.com", role: "admin" }],
  githubAccounts: [
    {
      id: "01994f10-0000-7000-8000-00000000d006",
      account: "mokly-ai",
      accountKind: "organization",
      state: "suspended",
    },
  ],
  projects: [
    {
      id: "01994f10-0000-7000-8000-00000000d007",
      name: "Mokly Cloud",
      repository: "mokly-ai/mokly-cloud",
      visibility: "private",
      lastPublishedAt: "2026-09-15T12:00:00Z",
    },
  ],
  builds: [
    {
      id: "01994f10-0000-7000-8000-00000000d008",
      projectId: "01994f10-0000-7000-8000-00000000d007",
      branch: "main",
      pullRequest: 42,
      headSha: "72d6047a0000000000000000000000000000beef",
      state: "timed-out",
      createdAt: "2026-09-15T16:30:00Z",
    },
  ],
  publications: [
    {
      id: "01994f10-0000-7000-8000-00000000d009",
      projectId: "01994f10-0000-7000-8000-00000000d007",
      branch: null,
      pullRequest: null,
      headSha: null,
      state: "uploading",
      createdAt: "2026-09-15T16:04:00Z",
    },
  ],
};

export async function screens() {
  const { OperatorUserScreen } = await import("../../operator/user");
  const { OperatorWorkspaceScreen } = await import("../../operator/workspace");
  return { OperatorUserScreen, OperatorWorkspaceScreen };
}

export function reset() {
  answers.clear();
  failures.clear();
  reader.operator = true;
}
