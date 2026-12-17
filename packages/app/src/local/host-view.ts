import type {
  HostState,
  LocalCheckout,
} from "../../../desktop/src/local-bridge";
import type { StatusTone } from "../components/controls";
import { sandboxTones } from "../viewer/agent/pill-state";
import type { PillShows } from "../viewer/pill";
import { publicationTones } from "../viewer/resolution";

/**
 * What the checkout pill says of a checkout's host: `local` while its screens
 * are live, `starting` while the host or its serve starts, `failed` after the
 * host or its serve failed, and `stopped` while the checkout's CLI cannot
 * start a host.
 */
export type CheckoutShows = "local" | "starting" | "failed" | "stopped";

/**
 * What the pill says for each kind of stage: Local on the live screens, the
 * stage's own word while it starts or after it failed, and Stopped on each
 * card of the checkout's CLI.
 */
const stageShows = {
  ready: "local",
  starting: "starting",
  failed: "failed",
  "cli-missing": "stopped",
  "cli-old": "stopped",
  "cli-new": "stopped",
} as const satisfies Record<HostStage["kind"], CheckoutShows>;

/** What the pill says of a host: the word of the stage that it shows. */
export function checkoutShows(host: HostState): CheckoutShows {
  return stageShows[hostStage(host).kind];
}

/**
 * The word for each thing the pill can say of a host. The pill writes Local
 * beside its own mark while the screens are live, and a row writes Live.
 */
export const checkoutWords = {
  local: "Live",
  starting: "Starting",
  failed: "Stopped",
  stopped: "Stopped",
} as const satisfies Record<CheckoutShows, string>;

/**
 * The pill state whose mark and tone each host state takes: the Local mark
 * takes Live's tone, Starting waits as a sandbox's start does, a failed host
 * takes the failed mark, and a host that cannot start takes the none mark.
 */
export const checkoutMarks = {
  local: "live",
  starting: "starting",
  failed: "failed",
  stopped: "none",
} as const satisfies Record<CheckoutShows, PillShows>;

/** The tone of each pill state's mark. */
const markTones = { ...publicationTones, ...sandboxTones } as const;

/**
 * What a Local group row says of its checkout's host, and its dot's tone:
 * the pill's word for that host, Live, Starting or Stopped, in the tone of
 * the pill's mark. The pill says Starting for a stopped host because the
 * window it is in starts that host; no window starts the stopped host of
 * another checkout, so its row says Stopped, with the none mark's tone.
 */
export function checkoutRowState(
  host: HostState,
  shown: boolean,
): {
  word: string;
  tone: StatusTone;
} {
  const shows =
    !shown && host.state === "stopped" ? "stopped" : checkoutShows(host);
  return { word: checkoutWords[shows], tone: markTones[checkoutMarks[shows]] };
}

/**
 * What the stage shows for a host: the viewer while serve is ready, the wait
 * while the pill says Starting, the Failed card with the host's or serve's
 * message, and one card for each state of the checkout's CLI.
 */
export type HostStage =
  | { kind: "ready"; url: string }
  | { kind: "starting" }
  | { kind: "failed"; message: string | null }
  | { kind: "cli-missing" }
  | { kind: "cli-old"; floor: string; version: string }
  | { kind: "cli-new"; version: string };

/** The stage of a host, by its state and its serve's state. */
export function hostStage(host: HostState): HostStage {
  switch (host.state) {
    case "running":
      if (host.serve.state === "ready")
        return { kind: "ready", url: host.serve.url };
      if (host.serve.state === "failed")
        return { kind: "failed", message: host.serve.message };
      return { kind: "starting" };
    case "starting":
    case "stopped":
      return { kind: "starting" };
    case "failed":
      return { kind: "failed", message: host.message };
    case "cli-missing":
      return { kind: "cli-missing" };
    case "cli-old":
      return { kind: "cli-old", floor: host.floor, version: host.version };
    case "cli-new":
      return { kind: "cli-new", version: host.version };
  }
}

/**
 * What names a checkout: a branch, which reads in mono as a reference does,
 * or, for a checkout with no branch, its folder's last segment, which stands
 * in for a reference and reads in sans.
 */
export interface CheckoutName {
  name: string;
  branch: boolean;
}

/** The last segment of a folder, with no trailing separator. */
export function folderName(folder: string): string {
  const segments = folder.split(/[\\/]+/).filter((part) => part !== "");
  return segments.at(-1) ?? folder;
}

/**
 * The name of a checkout: the running host's branch when it gives one, else
 * the checkout's own branch, else its folder's last segment.
 */
export function checkoutName(checkout: LocalCheckout): CheckoutName {
  const hostBranch =
    checkout.host.state === "running" ? checkout.host.branch : null;
  const branch = hostBranch ?? checkout.branch;
  return branch === null
    ? { name: folderName(checkout.folder), branch: false }
    : { name: branch, branch: true };
}

/** A folder with the reader's home folder written as `~`. */
export function homeRelative(folder: string, homeFolder: string): string {
  const home = homeFolder.replace(/[\\/]+$/, "");
  if (home === "") return folder;
  if (folder === home) return "~";
  const rest = folder.slice(home.length);
  return folder.startsWith(home) && /^[\\/]/.test(rest) ? "~" + rest : folder;
}
