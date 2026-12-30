import type { ProductSituation } from "../product-situation";

/** The folder of the drawings of the threads. */
const threadsPath = "app/viewer/threads";

/** What the box's Create thread reads on desktop and on a phone. */
const createLabels = ["Create thread", "Create"] as const;

/**
 * One screen beside the canonical drawing of the threads, in its folder,
 * with its path as a literal, which the owner table's keys read.
 */
function beside<const Name extends string>(name: Name) {
  return {
    path: `${threadsPath}/${name}` as const,
    family: "viewer",
    screen: "threads",
    name,
    sibling: true,
    states: ["default"],
  } as const satisfies ProductSituation;
}

/** One situation of another situation of the threads, its variant. */
function variantOf<const Screen extends string, const Name extends string>(
  screen: Screen,
  name: Name,
) {
  return {
    path: `${threadsPath}/${screen}/${name}` as const,
    family: "viewer",
    screen: "threads",
    name,
    parent: `${threadsPath}/${screen}` as const,
    states: ["default"],
  } as const satisfies ProductSituation;
}

/**
 * The threads over the catalogue in the viewer's left panel: a list longer
 * than its half of the panel, a reviewer's list, a thread made with a title
 * alone, a thread whose first message starts Claude, a thread with nothing
 * published, a row's menu with its rename field
 * and its branches, and the New thread box with each state of its write, of its
 * reads of the start branches and of its attachments.
 */
export const viewerThreadsSituations = [
  beside("many"),
  beside("reader"),
  { ...beside("started"), gated: "Send" },
  { ...beside("starting"), gated: "Send" },
  beside("unpublished"),
  beside("menu"),
  variantOf("menu", "rename"),
  variantOf("menu", "branch"),
  beside("new"),
  variantOf("new", "title"),
  variantOf("new", "message"),
  variantOf("new", "start-from"),
  { ...variantOf("new", "creating"), pending: true },
  {
    ...variantOf("new", "blank"),
    sibling: true,
    gated: createLabels,
  },
  { ...variantOf("new", "failed"), sibling: true },
  variantOf("new/failed", "no-start-branch"),
  variantOf("new/failed", "limit"),
  variantOf("new/failed", "spent"),
  variantOf("new/failed", "sign-in"),
  { ...variantOf("new", "paused"), sibling: true },
  variantOf("new/paused", "no-login"),
  { ...variantOf("new", "branches"), sibling: true, pending: true },
  variantOf("new/branches", "failed"),
  { ...variantOf("new", "attachments"), sibling: true },
  { ...variantOf("new/attachments", "uploading"), pending: true },
  { ...variantOf("new/attachments", "failed"), gated: createLabels },
  { ...variantOf("new/attachments", "too-large"), gated: createLabels },
  { ...variantOf("new/attachments", "no-text"), gated: createLabels },
  { ...variantOf("new/attachments", "paste"), sibling: true },
  { ...variantOf("new/attachments", "drop"), sibling: true },
  { ...variantOf("new", "context"), sibling: true },
] as const;
