import type { ProductSituation } from "../product-situation";

/** The folder of the drawings of the threads. */
const threadsPath = "app/viewer/threads";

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
 * alone, a thread with nothing published, a row's menu with its rename field
 * and its branches, and the New thread box with each state of its write.
 */
export const viewerThreadsSituations = [
  beside("many"),
  beside("reader"),
  { ...beside("started"), gated: "Send" },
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
    gated: ["Create thread", "Create"],
  },
  { ...variantOf("new", "failed"), sibling: true },
  variantOf("new/failed", "limit"),
  variantOf("new/failed", "spent"),
  variantOf("new/failed", "sign-in"),
] as const;
