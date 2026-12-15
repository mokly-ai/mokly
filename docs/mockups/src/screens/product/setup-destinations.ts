/**
 * Where the setup controls lead. A destination that differs between a
 * workspace with a connected GitHub account and one without, between a
 * project that builds and one that cannot, between a public and a private
 * project, between the two forms of setup's third step, or between a browser
 * tab and the desktop app's window, takes that fact as a required argument.
 * No link can then draw one workspace while its reader stands in the other,
 * show a build that the new project can never run, show a visibility the new
 * project does not have, land from Checkout over a form the reader did not
 * leave, return from that landing to a form the reader did not leave, or show
 * a Checkout landing to a window that never leaves its form.
 */

import type { Visibility } from "../../fixtures/project-visibility";

/** What the workspace's installations add up to, as the workspace read says. */
export type Installation = "connected" | "suspended" | "absent";

/**
 * The two forms of setup's third step: the repository step, whose project
 * links a repository the App reads, and the CLI form, whose project publishes
 * with the Mokly CLI.
 */
export type SetupForm = "repository" | "cli";

/**
 * Whether the new project can build. A project linked to an installed
 * repository can, and its default branch's first build starts at once. A
 * project that publishes with the CLI has no repository link and never builds.
 */
export type Builds = "available" | "unavailable";

/**
 * The step a workspace's next project starts at: the repository step once an
 * account is connected, and the install step until then, because the
 * repository step lists what the App can read. The CLI form's way back is the
 * same step, because that step is the one that offered the form.
 */
export function setupStep(installation: Installation): string {
  return installation === "connected"
    ? "product/account/choose-repository"
    : "product/account/install-app";
}

/**
 * The CLI form as this workspace reaches it: the form of a workspace with a
 * connected account, or the untouched form of one that has none, whose strip
 * claims no installation and whose way back is the install step.
 */
export function cliForm(installation: Installation): string {
  return installation === "connected"
    ? "product/account/choose-repository/cli"
    : "product/account/choose-repository/cli/empty";
}

/**
 * Where a setup form's Upgrade leads, for an owner who chose Private on the
 * free plan. Upgrade leaves for Stripe's Checkout, which the catalogue cannot
 * draw, so it leads to what the owner sees next: the Checkout landing, where
 * the Billing pane confirms the plan in the settings dialog over that same
 * form on a wide surface, and in the full-screen Billing route on a compact
 * one.
 */
export function setupBilling(form: SetupForm): string {
  return form === "repository"
    ? "product/settings/billing/repository-step"
    : "product/settings/billing/cli-form";
}

/**
 * A setup form and where it runs: a browser tab, or the desktop app's window.
 * Both forms draw the Visibility choice through one part, so the catalogue
 * draws that choice in the window on the repository step only, and the CLI
 * form in the window does not type-check.
 */
export type SetupSurface =
  { form: SetupForm; host: "browser" } | { form: "repository"; host: "window" };

/**
 * Where a setup form's Upgrade leads. A browser tab leaves for Checkout, so
 * Upgrade leads to the Checkout landing over the same form. The desktop app's
 * window opens Checkout in the system browser and stays on the form, and it
 * reads the plan again when it gets focus, so Upgrade leads to what the owner
 * sees next there: the same form in the window once the plan reads Team, with
 * Private still chosen, no plan line and Create project enabled.
 */
export function setupUpgrade(surface: SetupSurface): string {
  return surface.host === "window"
    ? "product/account/choose-repository/private/desktop/team"
    : setupBilling(surface.form);
}

/**
 * Where that Billing pane's Close returns: the form beneath it as the owner
 * left it, Private chosen and still on the free plan while the pane confirms
 * the plan.
 */
export function setupBillingClose(form: SetupForm): string {
  return form === "repository"
    ? "product/account/choose-repository/private"
    : "product/account/choose-repository/cli/private";
}

/**
 * Each setup form's title, which its heading shows. A control that leads to a
 * form names it by this title, as the Workspace pane names the setup step
 * that its empty state opens.
 */
const setupFormTitles = {
  repository: "Choose a repository",
  cli: "Publish with the CLI",
} as const satisfies Record<SetupForm, string>;

/**
 * The compact bar's way back from that Billing pane's full-screen route: the
 * same form that Close returns to on a wide surface, named by its title, as
 * the bar names the settings index that it returns to otherwise. The Checkout
 * record of Upgrade's press holds the form, so the landing keeps this way
 * back while the pane confirms the plan.
 */
export function setupBillingBack(form: SetupForm): {
  label: string;
  to: string;
} {
  return { label: setupFormTitles[form], to: setupBillingClose(form) };
}

/**
 * The finished project of each creation: its default branch's first build
 * running, or an empty viewer for a project that publishes from the CLI.
 * Open project leads to either viewer. The finished project reads its visibility as a
 * fact, so each pair of builds and visibility has a drawing of its own, and a
 * pair without one does not type-check.
 */
const finishedProjects = {
  available: {
    public: "product/account/project-created",
    private: "product/account/project-created/private",
  },
  unavailable: {
    public: "product/account/project-created/empty",
    private: "product/account/project-created/private-cli",
  },
} as const satisfies Record<Builds, Record<Visibility, string>>;

/** The finished project a creation lands on, for the new project's facts. */
export function projectCreated(builds: Builds, visibility: Visibility): string {
  return finishedProjects[builds][visibility];
}
