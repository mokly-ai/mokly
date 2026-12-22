import type { ProductSituation } from "../product-situation";

/** The folder of local mode's drawings. */
const localPath = "app/viewer/local";

/**
 * One screen of local mode, with its path as a literal, which the owner
 * table's keys read. A screen with situations of its own becomes a screen
 * beside local mode's canonical drawing. Every situation of local mode is
 * owned by the Local folder, a sibling of Branch under App › Viewer.
 */
function localScreen<const Name extends string>(name: Name, pending = false) {
  return {
    path: `${localPath}/${name}` as const,
    family: "viewer",
    screen: "branch",
    name,
    folder: localPath,
    parent: localPath,
    states: ["default"],
    ...(pending ? { pending: true } : {}),
  } as const satisfies ProductSituation;
}

/** One variant of a screen of local mode, with its path as a literal. */
function localVariant<const Parent extends string, const Name extends string>(
  parent: Parent,
  name: Name,
  pending = false,
) {
  return {
    path: `${parent}/${name}` as const,
    family: "viewer",
    screen: "branch",
    name,
    folder: localPath,
    parent,
    states: ["default"],
    ...(pending ? { pending: true } : {}),
  } as const satisfies ProductSituation;
}

const switcher = localScreen("switcher");
const firstRun = localScreen("first-run");
const folder = localVariant(firstRun.path, "folder");
const host = localScreen("host", true);
const agent = localScreen("agent");
const start = localScreen("start");
const cloud = localVariant(start.path, "cloud");
const worktree = localVariant(start.path, "worktree", true);

/**
 * Local mode of the Mac app: a checkout's live screens, signed in, as the
 * folder's canonical drawing, with the app signed out, the Repositories panel
 * and the open More as its variants. Beside it stand the switcher with its
 * Local group, signed out, offline, failed and with no matched project; the
 * first run with no repository, its read of the configurations, several
 * configurations, none, and Projects while signed in, and beneath it a folder
 * in no Git repository, a folder that the app could not read, a refused add
 * and a Config path that the checkout does not track; the host's start, with its failure and the three states of the
 * checkout's CLI; the local Agent tab with a running turn, `claude` signed
 * out, an API key and `claude` missing; and the start place picker, with New
 * worktree chosen, Cloud while signed out, unpushed commits and Cloud with no
 * matched project, and beneath it Cloud disabled for a missing start right, a
 * GitHub token to renew, a plan with no agent branches and a branch not on
 * GitHub, and the new worktree's setup, which runs and which failed.
 */
export const localModeSituations = [
  {
    path: localPath,
    family: "viewer",
    screen: "branch",
    name: "local",
    folder: "app/viewer",
    states: ["default"],
  },
  localVariant(localPath, "signed-out"),
  localVariant(localPath, "repositories"),
  localVariant(localPath, "more"),
  switcher,
  localVariant(switcher.path, "signed-out"),
  localVariant(switcher.path, "offline"),
  localVariant(switcher.path, "failed"),
  localVariant(switcher.path, "no-project"),
  firstRun,
  localVariant(firstRun.path, "adding", true),
  localVariant(firstRun.path, "configurations"),
  localVariant(firstRun.path, "no-configuration"),
  localVariant(firstRun.path, "signed-in"),
  folder,
  localVariant(folder.path, "unreadable"),
  localVariant(folder.path, "add-refused"),
  localVariant(folder.path, "untracked-path"),
  host,
  localVariant(host.path, "failed"),
  localVariant(host.path, "cli-missing"),
  localVariant(host.path, "cli-old"),
  localVariant(host.path, "cli-new"),
  agent,
  localVariant(agent.path, "claude-signed-out"),
  localVariant(agent.path, "api-key"),
  localVariant(agent.path, "claude-missing"),
  start,
  localVariant(start.path, "new-worktree"),
  localVariant(start.path, "cloud-signed-out"),
  localVariant(start.path, "unpushed"),
  localVariant(start.path, "cloud-no-project"),
  cloud,
  localVariant(cloud.path, "github-again"),
  localVariant(cloud.path, "no-plan"),
  localVariant(cloud.path, "not-on-github"),
  worktree,
  localVariant(worktree.path, "failed"),
] as const satisfies readonly ProductSituation[];
