import type { IconName } from "../icons";

/** The settings sections and panes, shared by the dialog rail and the index. */
export const panes = [
  {
    id: "account",
    title: "Account",
    section: "You",
    icon: "account",
    summary: "Your name, email and GitHub connection",
  },
  {
    id: "personal-keys",
    title: "Personal API keys",
    section: "You",
    icon: "tokens",
    summary: "Keys that act as you",
  },
  {
    id: "signed-in-apps",
    title: "Signed-in apps",
    section: "You",
    icon: "private",
    summary: "The CLI and apps you allowed",
  },
  {
    id: "agents",
    title: "Agents",
    section: "You",
    icon: "tokens",
    summary: "Your login for Claude",
  },
  {
    id: "workspace",
    title: "Workspace",
    section: "Workspace",
    icon: "workspace",
    summary: "Name, address and projects",
  },
  {
    id: "github",
    title: "GitHub accounts",
    section: "Workspace",
    icon: "github",
    summary: "Connected accounts and repository access",
  },
  {
    id: "members",
    title: "Members",
    section: "Workspace",
    icon: "members",
    summary: "People, roles and invitations",
  },
  {
    id: "workspace-agents",
    title: "Agents",
    section: "Workspace",
    icon: "tokens",
    summary: "Logins for every member’s sessions",
  },
  {
    id: "billing",
    title: "Billing",
    section: "Workspace",
    icon: "billing",
    summary: "Plan, seats and payment",
  },
  {
    id: "project",
    title: "Project",
    section: "Project",
    icon: "project",
    summary: "Name, repository and visibility",
  },
  {
    id: "project-keys",
    title: "Project API keys",
    section: "Project",
    icon: "tokens",
    summary: "Keys that act for this project",
  },
  {
    id: "access",
    title: "Access",
    section: "Project",
    icon: "access",
    summary: "Who can open this project",
  },
  {
    id: "danger",
    title: "Delete project",
    section: "Project",
    icon: "danger",
    summary: "Remove this project and its publications",
  },
] as const satisfies readonly {
  id: string;
  title: string;
  section: string;
  icon: IconName;
  summary: string;
}[];

export type PaneId = (typeof panes)[number]["id"];

/** The panes that need a project, which some pages do not name. */
export const projectPanes: readonly PaneId[] = panes
  .filter((pane) => pane.section === "Project")
  .map((pane) => pane.id);

/** The panes that need a workspace, which a guest of one project has not. */
export const workspacePanes: readonly PaneId[] = panes
  .filter((pane) => pane.section === "Workspace")
  .map((pane) => pane.id);

/**
 * The panes that a member or a reviewer does not see: Billing, which only
 * owners and admins read. The rail of a drawing that such a reader reads
 * leaves them out.
 */
export const memberHiddenPanes: readonly PaneId[] = ["billing"];

/** The mobile index is a route of the same registry, not a pane of its own. */
export type SurfaceId = PaneId | "sections";

export const sections = ["You", "Workspace", "Project"] as const;

export function paneScreenPath(id: SurfaceId) {
  return "app/settings/" + id;
}
