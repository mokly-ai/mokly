import { productStates } from "../product-families";
import type { ProductSituation } from "../product-situation";

import { agentLimitSituations } from "./agent-limits";

/** The folder of the agents panel's drawings. */
const agentPath = "app/viewer/branch/agent";

/**
 * One screen beside the agents panel's canonical drawing, in its folder,
 * with its path as a literal, which the owner table's keys read.
 */
function besideAgent<const Name extends string>(name: Name) {
  return {
    path: `${agentPath}/${name}` as const,
    family: "viewer",
    screen: "branch",
    name,
    parent: agentPath,
    sibling: true,
    states: ["default"],
  } as const satisfies ProductSituation;
}

/** One variant of a screen of the agents panel, with its path as a literal. */
function variantOf<const Screen extends string, const Name extends string>(
  screen: Screen,
  name: Name,
) {
  return {
    path: `${agentPath}/${screen}/${name}` as const,
    family: "viewer",
    screen: "branch",
    name,
    parent: `${agentPath}/${screen}` as const,
    states: ["default"],
  } as const satisfies ProductSituation;
}

/**
 * One screen in the folder of a screen of the agents panel, beside that
 * screen's variants, with its path as a literal.
 */
function screenIn<const Screen extends string, const Name extends string>(
  screen: Screen,
  name: Name,
) {
  return { ...variantOf(screen, name), sibling: true } as const;
}

/**
 * The agents panel, open on the Agent tab of the right panel of a ready
 * publication. Cal's agent branch after a finished turn is the folder's
 * canonical drawing, with the draft on a branch that Mokly did not make, the
 * start of the branch's sandbox and a failed turn as its states and a
 * running turn as its fourth variant. Every other situation is a screen
 * beside it: the running turn while serve's newest rebuild failed, the tab's
 * read of the branch and its failed read, a turn that started a subagent, a
 * reply in Markdown, a
 * changed file's open diff with each other answer of its read, a draft tab
 * on a spent pool and as the only tab, the composer with attachments in
 * each state of their upload, the chips of a sent message in the log, the
 * session history with a refused hide, the opened pull request with
 * each refusal of Open pull request around the branch line and the press
 * while its request runs, the phone's
 * closed sheet, a paused sandbox with the refusal at the workspace's limit,
 * a lost or removed sandbox, stopped turns, another member's session, a reviewer's
 * tab, no login, a GitHub sign-in that Mokly cannot use, also in another
 * member's session, and a turn that skipped a refused login. `agent-limits.ts` holds the plan's refusal and the credit notices.
 */
const agentSessionSituations = [
  {
    path: agentPath,
    family: "viewer",
    screen: "branch",
    name: "agent",
    states: productStates,
  },
  {
    path: `${agentPath}/working`,
    family: "viewer",
    screen: "branch",
    name: "working",
    parent: agentPath,
    states: ["default"],
  },
  // The finished branch started from main, whose short name shares its row
  // with the commits and Open pull request.
  besideAgent("from-main"),
  // The draft on a branch that is not the default branch, whose first
  // message adopts that branch, with no line over the composer.
  besideAgent("on-branch"),
  // The tab's read of the shown branch while it runs, and after it failed,
  // beside the canonical drawing, which holds four variants.
  { ...besideAgent("reading"), pending: true },
  besideAgent("unreadable"),
  // A turn that started a subagent, with the subagent's thread folded under
  // the step that started it, open, with no description, and while it runs.
  besideAgent("subagent"),
  variantOf("subagent", "open"),
  variantOf("subagent", "untitled"),
  variantOf("subagent", "running"),
  // A question that Claude answered in Markdown with no tool call, whose
  // heading, points, steps, table and code block draw as marks.
  besideAgent("reply"),
  // The canonical branch with a changed file's diff open under the turn,
  // beside it because the canonical drawing holds four variants, with the
  // read's wait, a binary file, a diff of two hunks and a text file with no
  // changed line as its variants. The runner's three answers that show no
  // lines, and the read's two refusals with its failure, are screens beside
  // it in its folder.
  besideAgent("diff"),
  { ...variantOf("diff", "reading"), pending: true },
  variantOf("diff", "binary"),
  variantOf("diff", "hunks"),
  variantOf("diff", "no-lines"),
  screenIn("diff", "not-found"),
  variantOf("diff/not-found", "unavailable"),
  variantOf("diff/not-found", "too-large"),
  screenIn("diff", "paused"),
  variantOf("diff/paused", "lost"),
  variantOf("diff/paused", "failed"),
  // A draft tab, the spent notice and the sign-in notice in the composer's
  // place before any send, and the draft as the row's only tab after Cal hid
  // every tab. The open model menu is a screen beside them in the draft's
  // folder.
  besideAgent("draft"),
  variantOf("draft", "spent"),
  variantOf("draft", "sign-in"),
  variantOf("draft", "hidden"),
  screenIn("draft", "model"),
  // The composer with the files that the canonical drawing's clip picked,
  // while one uploads, after its upload failed, beside a file above the
  // size limit and over a blank field, each of which holds Send, and the
  // files of a long paste and of a dragged file, beside them in their
  // folder. Then the chips of a sent message in the log, as a reviewer
  // reads them, with the screenshot's thumbnail that could not load and
  // with a message that a Stop dropped. The larger view of the screenshot
  // is a dialog over the tab, in `agentDialogSituations`.
  besideAgent("attachments"),
  { ...variantOf("attachments", "uploading"), pending: true },
  { ...variantOf("attachments", "failed"), gated: "Send" },
  { ...variantOf("attachments", "too-large"), gated: "Send" },
  { ...variantOf("attachments", "no-text"), gated: "Send" },
  screenIn("attachments", "paste"),
  screenIn("attachments", "drop"),
  besideAgent("attached"),
  variantOf("attached", "reader"),
  variantOf("attached", "unloaded"),
  variantOf("attached", "dropped"),
  // The context of a message: the chip of a selected element over Cal's
  // message, of a component's instance, of the screen alone, beside files,
  // and after Remove. Then the sent message with its chip while Claude
  // works.
  besideAgent("context"),
  variantOf("context", "instance"),
  variantOf("context", "screen"),
  variantOf("context", "files"),
  variantOf("context", "removed"),
  screenIn("context", "sent"),
  // The session history, the home of hidden tabs, a hide that Mokly refused
  // around the tab row, and the history that the clock opens for Cal and for
  // Sam, a reviewer, after each hid every tab.
  besideAgent("history"),
  variantOf("history", "refused"),
  variantOf("history", "all-hidden"),
  variantOf("history", "reviewer"),
  // The branch line links the pull request that Open pull request opened
  // or found. Its variants draw each refusal after which Open pull request
  // keeps its label, and the screens beside them in its folder the refusal
  // after which it reads Try again and the press while its request runs.
  besideAgent("pull-request"),
  variantOf("pull-request", "sign-in"),
  variantOf("pull-request", "no-commits"),
  variantOf("pull-request", "start-branch-missing"),
  variantOf("pull-request", "no-access"),
  screenIn("pull-request", "failed"),
  screenIn("pull-request", "opening"),
  // On a phone, the canonical branch with the tab's sheet closed, where the
  // dock names the Agent tab.
  besideAgent("closed"),
  // A paused sandbox, and the message to it that the workspace's limit
  // refuses while its two running sandboxes both run turns.
  besideAgent("paused"),
  variantOf("paused", "limit"),
  // A lost sandbox, and a paused sandbox that Mokly removed 14 days after
  // its pause, after GitHub reported its branch merged, and after GitHub
  // reported its branch deleted.
  besideAgent("lost"),
  variantOf("lost", "idle"),
  variantOf("lost", "branch-merged"),
  variantOf("lost", "branch-deleted"),
  besideAgent("stopped"),
  // Mokly stops a turn at the 2-hour limit, when the session minutes run
  // out and when the Mokly credits run out, and the log says why.
  variantOf("stopped", "time-limit"),
  variantOf("stopped", "minutes"),
  variantOf("stopped", "credits"),
  besideAgent("reader"),
  // A reviewer reads an agent branch, a branch that Mokly did not make, and
  // the agent branch after hiding every tab.
  besideAgent("reviewer"),
  variantOf("reviewer", "no-sessions"),
  variantOf("reviewer", "hidden"),
  besideAgent("no-login"),
  // A GitHub token that Mokly cannot use, in Cal's own session, in Alex's,
  // which Cal reads but does not run, and on the default branch, which
  // Mokly did not make.
  besideAgent("sign-in"),
  variantOf("sign-in", "reader"),
  variantOf("sign-in", "default-branch"),
  // A turn that skipped the starter's refused login, and one that skipped
  // the workspace's refused login and ran on Mokly credits.
  besideAgent("refused"),
  variantOf("refused", "workspace"),
  // The operator paused agent messages: the line over the composer, and Send
  // off whatever the field holds.
  { ...besideAgent("messages-paused"), gated: "Send" },
] as const satisfies readonly ProductSituation[];

/**
 * Every situation of the agents panel open on its tab: a branch's sessions,
 * then its limits.
 */
export const agentPanelSituations = [
  ...agentSessionSituations,
  ...agentLimitSituations,
] as const;

/**
 * The bar's way into the agents panel, which shows no Agent tab: the New
 * branch dialog that its + opens over the viewer, at rest, with its Start
 * from list open, on a spent pool with the spent notice in place of its
 * field, and with the sign-in notice there; the dialog with attachments, in
 * the states of the Agent tab's composer, where Create waits as Send does;
 * the screens in its folder of its reads, of Create while its write runs
 * and of a start that the limit of two refuses; and the viewer of a
 * member with no connected GitHub account, whose bar has no + and whose
 * right panel has no Agent tab.
 */
export const agentBarSituations = [
  besideAgent("new-branch"),
  variantOf("new-branch", "start-from"),
  variantOf("new-branch", "spent"),
  variantOf("new-branch", "sign-in"),
  // The dialog's read of the start branches, the
  // read of a search in its Start from list, and that list's failed read,
  // after which Create waits disabled for a known start branch.
  { ...screenIn("new-branch", "reading"), pending: true },
  { ...variantOf("new-branch/reading", "search"), pending: true },
  { ...variantOf("new-branch/reading", "failed"), pending: true },
  // Create while its write runs, and the start that the limit of two
  // refuses, by the Write failure rule around the field and the foot.
  { ...screenIn("new-branch", "creating"), pending: true },
  screenIn("new-branch", "limit"),
  screenIn("new-branch", "attachments"),
  { ...variantOf("new-branch/attachments", "uploading"), pending: true },
  { ...variantOf("new-branch/attachments", "failed"), gated: "Create" },
  { ...variantOf("new-branch/attachments", "too-large"), gated: "Create" },
  { ...variantOf("new-branch/attachments", "no-text"), gated: "Create" },
  screenIn("new-branch/attachments", "paste"),
  screenIn("new-branch/attachments", "drop"),
  screenIn("new-branch", "context"),
  besideAgent("no-github"),
] as const satisfies readonly ProductSituation[];

/**
 * A dialog over the Agent tab, which takes the page's main landmark while the
 * tab stays beneath it: the larger view of a sent screenshot.
 */
export const agentDialogSituations = [
  variantOf("attached", "preview"),
] as const satisfies readonly ProductSituation[];

/**
 * The cloud's own stage on an agent branch, which shows no right panel: the
 * refusal card in place of the live screens that their session host refused.
 */
export const agentStageSituations = [
  besideAgent("live-refused"),
] as const satisfies readonly ProductSituation[];
