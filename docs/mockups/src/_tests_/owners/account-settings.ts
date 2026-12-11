import type { Owner } from "../app-regions";

/**
 * The two panes in the You section that hold the reader's own credentials.
 * The application draws them in the milestone that builds them, so each
 * drawing names the module that will answer for it.
 */
export const accountSettingsOwners = {
  "product/settings/personal-keys": {
    region: "pane",
    pending: "settings/panes/personal-keys-pane.tsx",
  },
  "product/settings/personal-keys/create": {
    region: "pane",
    pending: "settings/panes/personal-keys-create.tsx",
  },
  "product/settings/personal-keys/create/projects": {
    region: "pane",
    pending: "settings/panes/personal-keys-create.tsx",
  },
  "product/settings/personal-keys/create/reveal": {
    region: "pane",
    pending: "settings/panes/personal-keys-create.tsx",
  },
  "product/settings/personal-keys/revoke": {
    region: "pane",
    pending: "settings/panes/personal-keys-revoke.tsx",
  },
  "product/settings/personal-keys/revoke/menu": {
    region: "pane",
    pending: "settings/panes/personal-keys-pane.tsx",
  },
  "product/settings/signed-in-apps": {
    region: "pane",
    pending: "settings/panes/signed-in-apps-pane.tsx",
  },
  "product/settings/signed-in-apps/desktop": {
    region: "pane",
    pending: "settings/panes/signed-in-apps-pane.tsx",
  },
  "product/settings/signed-in-apps/revoke": {
    region: "pane",
    pending: "settings/panes/signed-in-apps-revoke.tsx",
  },
  "product/settings/signed-in-apps/revoke/menu": {
    region: "pane",
    pending: "settings/panes/signed-in-apps-pane.tsx",
  },
  "product/settings/signed-in-apps/revoke/current": {
    region: "pane",
    pending: "settings/panes/signed-in-apps-revoke.tsx",
  },
} as const satisfies Record<string, Owner>;
