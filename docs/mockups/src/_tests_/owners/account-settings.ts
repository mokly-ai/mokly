import { shared } from "../app-regions";
import type { Owner } from "../app-regions";

/**
 * The two panes in the You section that hold the reader's own credentials.
 * Both key panes draw their list from `key-list.tsx` and ask their questions
 * in the shared key modals, so a drawing of a modal answers to the modal's
 * module. A signed-in app's control names its client in the words of the list
 * of known clients, so the revoke drawings answer to that list too.
 */
export const accountSettingsOwners = {
  "app/settings/personal-keys": {
    region: "pane",
    files: [
      "settings/panes/personal-keys-pane.tsx",
      "settings/panes/key-list.tsx",
      ...shared,
    ],
  },
  "app/settings/personal-keys/create": {
    region: "pane",
    files: ["settings/panes/key-create.tsx"],
  },
  "app/settings/personal-keys/create/projects": {
    region: "pane",
    files: ["settings/panes/key-create.tsx"],
  },
  "app/settings/personal-keys/create/reveal": {
    region: "pane",
    files: ["settings/panes/key-create.tsx", "settings/panes/key-reveal.tsx"],
  },
  "app/settings/personal-keys/revoke": {
    region: "pane",
    files: ["settings/panes/key-revoke.tsx", "settings/panes/key-list.tsx"],
  },
  "app/settings/personal-keys/revoke/menu": {
    region: "pane",
    files: ["settings/panes/key-list.tsx"],
  },
  "app/settings/signed-in-apps": {
    region: "pane",
    files: ["settings/panes/signed-in-apps-pane.tsx", ...shared],
  },
  // The rows draw no control the comparison reads, so the mark of this app's
  // own sign-in is declared as the page's sentence.
  "app/settings/signed-in-apps/desktop": {
    region: "pane",
    files: ["settings/panes/signed-in-apps-pane.tsx"],
  },
  "app/settings/signed-in-apps/revoke": {
    region: "pane",
    files: ["settings/panes/signed-in-apps-revoke.tsx", "api/oauth_clients.ts"],
  },
  // The open menu's one row is the page's sentence, declared beside it.
  "app/settings/signed-in-apps/revoke/menu": {
    region: "pane",
    files: ["settings/panes/signed-in-apps-pane.tsx"],
  },
  "app/settings/signed-in-apps/revoke/current": {
    region: "pane",
    files: ["settings/panes/signed-in-apps-revoke.tsx", "api/oauth_clients.ts"],
  },
  // The app does not show outside apps yet. The words of an outside client
  // arrive with the module that names it.
  "app/settings/signed-in-apps/revoke/outside": {
    region: "pane",
    pending: "api/outside_clients.ts",
  },
} as const satisfies Record<string, Owner>;
