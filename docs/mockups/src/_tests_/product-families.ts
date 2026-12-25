/**
 * The product mockup inventory: every screen family, the states each screen
 * owns and the situations beyond them. `product-inventory.ts` derives the
 * catalogue structure these declarations require.
 */

/** The Milestone 11D contract, independent of entry discovery. */
export const productFamilies = {
  viewer: [
    "branch",
    "pull-request",
    "menus/projects",
    "menus/switcher",
    "menus/history",
    "menus/share",
    "menus/command-palette",
    "threads",
  ],
  account: [
    "sign-up",
    "sign-in",
    "magic-link",
    "oauth-authorize",
    "oauth-code",
    "create-workspace",
    "install-app",
    "choose-repository",
    "project-created",
    "invitation-accept",
  ],
  recovery: ["not-found"],
  settings: [
    "sections",
    "account",
    "personal-keys",
    "signed-in-apps",
    "agents",
    "workspace",
    "github",
    "members",
    "workspace-agents",
    "billing",
    "project",
    "project-keys",
    "access",
    "danger",
  ],
} as const;

/** The canonical drawing and the three state variants every screen owns. */
export const productStates = ["default", "empty", "loading", "error"] as const;

/**
 * The entry path of one screen of the inventory. Every family sits in the
 * App folder, and the one Recovery screen sits at its top.
 */
export function screenPath(
  family: keyof typeof productFamilies,
  screen: string,
): string {
  return family === "recovery"
    ? "app/" + screen
    : "app/" + family + "/" + screen;
}

/** Whether an entry path lies in one of the product families. */
export function isProductPath(path: string): boolean {
  return (
    /^app\/(account|settings|viewer)\//.test(path) ||
    path === "app/not-found" ||
    path.startsWith("app/not-found/")
  );
}
