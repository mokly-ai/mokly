/**
 * Every refused write that a product page draws, as `product-refusals.spec.ts`
 * holds each one to the write-failure fragment: the cause, the way back and
 * the reference, beside the control that sent the request.
 */

import { copyRefused } from "../fixtures/api-keys";
import { localCopy } from "../fixtures/local-mode";
import {
  billing,
  causes,
  fieldRefusals,
  previewPassword,
} from "../fixtures/product-states";

/** One page that draws the registered failure fragment, and what it says. */
export interface DrawnRefusal {
  /** The screen or variant that draws it. */
  id: string;
  /**
   * The sentence the fragment announces, from the fixtures the app owns, or
   * nothing when the field owns the cause and has already said it.
   */
  cause?: string;
  /** What the way back reads, which is the first control inside the fragment. */
  back: string;
  /** Whether Mokly answered the request, so there is a reference to disclose. */
  reference: boolean;
  /** Whether this form's own address must come back retained and unmarked. */
  address?: boolean;
  /** What a control on the page that sent nothing still reads, when it has one. */
  resting?: string;
  /** The sentence this form's own field draws, when the address was refused. */
  marks?: string;
  /**
   * Sign in's Password field: the password it keeps, and the sentence it
   * draws when the password itself was refused.
   */
  password?: { kept: string; marks?: string };
}

/**
 * What a refused save says wherever Mokly answered it: the cause its shared
 * fixture owns, the way back the fragment gives it, and a reference to quote.
 * Most drawn refusals are exactly this, so each names only what it adds, and
 * one that differs states itself in full.
 */
const refusedSave = {
  cause: causes.busy,
  back: "Try again",
  reference: true,
} as const;

/**
 * Every page that draws the fragment, in one table rather than one test each.
 * A screen that starts drawing a refusal is then covered by the same
 * properties by construction, and a fragment that loses its shape fails on
 * every page that composes it instead of only where someone thought to look.
 */
export const refusals: readonly DrawnRefusal[] = [
  { ...refusedSave, id: "product/account/create-workspace/error" },
  { ...refusedSave, id: "product/account/sign-in/error", address: true },
  { ...refusedSave, id: "product/account/sign-up/error", address: true },
  // The screen's other write. Nothing about it reaches the email form, so the
  // same address property holds: retained beside it and unmarked.
  {
    ...refusedSave,
    id: "product/account/sign-in/github-refused",
    address: true,
    resting: "Continue with email",
  },
  // The reader's own text was refused, so the sentence is on the field and
  // nothing is said a second time above the control, which keeps its own
  // label: sending the same address again would be refused again. Mokly
  // answered, so the reference is still beneath it.
  {
    id: "product/account/sign-in/address-refused",
    back: "Continue with email",
    reference: true,
    marks: fieldRefusals.email,
  },
  {
    ...refusedSave,
    id: "product/account/sign-up/github-refused",
    address: true,
    resting: "Continue with email",
  },
  {
    id: "product/account/sign-up/address-refused",
    back: "Continue with email",
    reference: true,
    marks: fieldRefusals.email,
  },
  // Sign in's password section. A refused password is said on its field and
  // the control keeps its own label, as a refused address does; any other
  // refusal is said beside the control, with the password kept and unmarked.
  // Nothing about either reaches the email form.
  {
    id: "product/account/sign-in/preview-password/password-refused",
    back: "Continue as preview@mokly.ai",
    reference: true,
    address: true,
    resting: "Continue with email",
    password: { kept: previewPassword.typed, marks: fieldRefusals.password },
  },
  {
    ...refusedSave,
    id: "product/account/sign-in/preview-password/failure",
    address: true,
    resting: "Continue with email",
    password: { kept: previewPassword.typed },
  },
  // Each setup form's Upgrade, refused while Mokly was busy: the same start
  // can succeed, so the control reads the way back, and Create project, which
  // the plan keeps disabled, sent nothing and keeps its own label.
  {
    ...refusedSave,
    id: "product/account/choose-repository/private/refused",
    resting: "Create project",
  },
  {
    ...refusedSave,
    id: "product/account/choose-repository/cli/private/refused",
    resting: "Create project",
  },
  // The approval page's authorization request, beside its account link.
  { ...refusedSave, id: "product/account/oauth-authorize/error" },
  { ...refusedSave, id: "product/settings/account/error" },
  { ...refusedSave, id: "product/settings/danger/error" },
  { ...refusedSave, id: "product/settings/project/error" },
  // Save limit's write. Manage billing sent nothing, so it keeps its label.
  {
    ...refusedSave,
    id: "product/settings/billing/limit-refused",
    resting: "Manage billing",
  },
  // The Connect modal's write, refused while Mokly was busy.
  { ...refusedSave, id: "product/settings/agents/connect/error" },
  // Refused by the plan rather than by anything the reader can change, so the
  // control keeps its own label: the same request cannot be made to succeed
  // while the workspace is on the free plan, and the way on is beside it.
  {
    id: "product/settings/project/visibility/plan",
    cause: billing.copy.privateVisibility,
    back: "Make private",
    reference: true,
  },
  // Raised in the browser and never sent, so there is no reference to quote
  // and no request to send again: the control keeps its own label.
  {
    id: "product/settings/project-keys/create/copy",
    cause: copyRefused.key,
    back: "Copy key",
    reference: false,
  },
  {
    id: "product/account/oauth-code/error",
    cause: copyRefused.code,
    back: "Copy code",
    reference: false,
  },
  // A build card's Try again refused for a pull request that closed: the same
  // request would be refused again, so the control keeps its label, and Mokly
  // answered, so the reference is beneath it.
  {
    id: "product/viewer/standalone/build/refused",
    cause: causes.closedPullRequest,
    back: "Try again",
    reference: true,
  },
  // A build card's Cancel refused while Mokly was busy. The same request can
  // succeed, yet the control keeps Cancel, because Try again on a build card
  // requests a new build.
  {
    id: "product/viewer/standalone/build/refused/cancel",
    cause: causes.busy,
    back: "Cancel",
    reference: true,
  },
  // The publishing card's request refused while Mokly was busy: the same
  // request can succeed, so the control reads the way back.
  {
    ...refusedSave,
    id: "product/viewer/standalone/publish-refused",
  },
  // Refused because the project no longer builds: pressing it again would be
  // refused again, so the control keeps its own label.
  {
    id: "product/viewer/standalone/publish-refused/pull-request",
    cause: causes.buildsUnavailable,
    back: "Publish this pull request",
    reference: true,
  },
  // The desktop app could not save the added repository. The app's own bridge
  // answered, not Mokly, so there is no reference; Open adds it again.
  {
    id: "product/viewer/standalone/local/first-run/folder/add-refused",
    cause: localCopy.firstRun.addRefused,
    back: localCopy.firstRun.open,
    reference: false,
  },
  // The checkout does not track the Config path that Open sent. The field
  // says the cause, so nothing stands above Open, which keeps its own label:
  // the same path would be refused again. The app's own bridge answered, so
  // there is no reference.
  {
    id: "product/viewer/standalone/local/first-run/folder/untracked-path",
    back: localCopy.firstRun.open,
    reference: false,
  },
];
