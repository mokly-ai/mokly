import { createElement } from "react";

import type { ApiKey, OAuthLogin } from "../api/types";

import type { Place } from "./write-failure-places";

const projectKey: ApiKey = {
  id: "01994f10-0000-7000-8000-0000000000a1",
  owner: { kind: "project", projectId: "01994f10-0000-7000-8000-000000000066" },
  name: "GitHub Actions",
  prefix: "mkc_26003f1a",
  scopes: ["publish"],
  projectIds: null,
  expiresAt: null,
  createdAt: "2026-09-01T12:00:00Z",
  lastUsedAt: null,
  revokedAt: null,
};

const login: OAuthLogin = {
  id: "01994f10-0000-7000-8000-0000000000b1",
  clientId: "mokly-cli",
  scopes: ["projects:read", "publications:read", "publish"],
  deviceLabel: "cal-macbook",
  lastUsedAt: null,
  current: false,
};

/** The retry controls of the API key and signed-in app settings. */
export const credentialPlaces: readonly Place[] = [
  {
    // The name is empty, so the control also refuses a press; the fragment
    // around it does not depend on that.
    name: "Project API keys: Create key",
    screen: async () => {
      const { KeyCreateModal } = await import("../settings/panes/key-create");
      const { projectKey: kind } = await import("../settings/panes/key-kinds");
      return createElement(KeyCreateModal, {
        kind,
        create: () => Promise.reject(new Error("not sent")),
        onClose: () => undefined,
        onCreated: () => undefined,
      });
    },
    controls: { "create-key": "Try again" },
  },
  {
    name: "Project API keys: Revoke key",
    screen: async () => {
      const { KeyRevokeModal } = await import("../settings/panes/key-revoke");
      return createElement(KeyRevokeModal, {
        apiKey: projectKey,
        revoke: () => Promise.resolve(),
        onClose: () => undefined,
        onRevoked: () => undefined,
      });
    },
    controls: { "confirm-revoke": "Try again" },
  },
  {
    name: "Signed-in apps: Revoke Mokly CLI",
    screen: async () => {
      const { RevokeLogin } =
        await import("../settings/panes/signed-in-apps-revoke");
      return createElement(RevokeLogin, {
        login,
        name: "Mokly CLI on cal-macbook",
        onClose: () => undefined,
        onRevoked: () => undefined,
      });
    },
    controls: { "confirm-revoke": "Try again" },
  },
];
