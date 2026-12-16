import type { Owner } from "../app-regions";

/**
 * A form with Private chosen on the free plan, read by an owner: the form's
 * own module, the Visibility choice, and the owner's Upgrade, which the plan
 * consequence draws and which writes each of its states.
 */
function upgradeOwner(form: "repository" | "cli") {
  return {
    region: "panelled",
    files: [
      form === "repository"
        ? "screens/account/choose-repository-screen.tsx"
        : "screens/account/cli-form-screen.tsx",
      "screens/account/visibility-choice.tsx",
      "components/checkout-upgrade.tsx",
    ],
  } as const satisfies Owner;
}

/**
 * The repository step and the CLI form beside it, the two forms of setup's
 * third step. Each drawing is the form's own, so the form's module answers for
 * it, beside the shared parts it draws. Every drawing with the form's fields
 * draws the Visibility choice, the part both forms share.
 */
export const repositoryStepOwners = {
  "product/account/choose-repository": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  // The select open over its sections, and the flat select of a workspace
  // with one account: the step's own drawings, so its own module answers.
  "product/account/choose-repository/open": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/one-account": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  // The paths in the select are the repository's own data. The name of the
  // read comes from the field's own module.
  "product/account/choose-repository/config-paths": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/config-path-field.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/config-paths/picked": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/config-paths/custom": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/config-paths/none": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/creating": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  // Private chosen on the free plan and the form on Team: each form's own
  // drawings. The owner's Upgrade, with its working word, its operation, its
  // way back and the notice that billing opens soon, comes from its own
  // module, which the plan consequence draws.
  "product/account/choose-repository/private": upgradeOwner("repository"),
  "product/account/choose-repository/private/opening":
    upgradeOwner("repository"),
  "product/account/choose-repository/private/refused":
    upgradeOwner("repository"),
  // The notice after a refusal for a deployment with no billing, and the
  // step in the desktop app's window, where Upgrade opens the browser.
  "product/account/choose-repository/private/opens-soon":
    upgradeOwner("repository"),
  "product/account/choose-repository/private/desktop":
    upgradeOwner("repository"),
  // The window once the plan reads Team draws no Upgrade, so the form and
  // its choice answer for it, as they do for the form on Team.
  "product/account/choose-repository/private/desktop/team": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/private/member": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/private/team": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  // The CLI form is a route of its own, `/:workspace/-/new/cli`.
  "product/account/choose-repository/cli": {
    region: "panelled",
    files: [
      "screens/account/cli-form-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/cli/workspace-loading": {
    region: "panelled",
    files: [
      "screens/account/cli-form-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/cli/private": upgradeOwner("cli"),
  "product/account/choose-repository/cli/private/opening": upgradeOwner("cli"),
  "product/account/choose-repository/cli/private/refused": upgradeOwner("cli"),
  "product/account/choose-repository/cli/private/member": {
    region: "panelled",
    files: [
      "screens/account/cli-form-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/cli/private/team": {
    region: "panelled",
    files: [
      "screens/account/cli-form-screen.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  // The project's address is drawn by the part both project forms share: the
  // slug, its preview and the suggestion's own pending and failed states.
  "product/account/choose-repository/slug-taken": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/project-address.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
  "product/account/choose-repository/suggestion-loading": {
    region: "panelled",
    files: [
      "screens/account/choose-repository-screen.tsx",
      "screens/account/project-address.tsx",
      "screens/account/visibility-choice.tsx",
    ],
  },
} as const satisfies Record<string, Owner>;
