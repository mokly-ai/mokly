import type { Owner } from "../app-regions";

/**
 * The live screens of a view sandbox, which the package draws: the cloud adds
 * nothing to the stage, not even a tag, so the slot bar's controls are what
 * the comparison reads.
 */
const liveBar: Owner = {
  region: "bar",
  files: [
    "viewer/chrome.tsx",
    "screens/viewer/slots.tsx",
    "screens/viewer/more-menu.tsx",
  ],
};

export const buildOwners = {
  // A build's titles and action labels come from `build-copy.ts`. The build
  // address's read, unknown and unreadable states also use the switcher and
  // retry labels that `stage.tsx` writes.
  "product/viewer/standalone/build": {
    region: "stage",
    files: ["viewer/build-copy.ts", "viewer/stage.tsx"],
  },
  "product/viewer/standalone/build/published": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  "product/viewer/standalone/build/failed": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  "product/viewer/standalone/build/failed/timed-out": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  "product/viewer/standalone/build/failed/infrastructure": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  // A plan refusal takes the Team card's title, and the owner's way on is the
  // one Upgrade of every plan line.
  "product/viewer/standalone/build/failed/plan": {
    region: "stage",
    files: ["viewer/build-copy.ts", "components/checkout-upgrade.tsx"],
  },
  "product/viewer/standalone/build/failed/version": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  "product/viewer/standalone/build/superseded": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  "product/viewer/standalone/build/superseded/cancelled": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  "product/viewer/standalone/build/unreadable": {
    region: "stage",
    files: ["viewer/build-copy.ts", "viewer/stage.tsx"],
  },
  // A branch with nothing ready whose build installs with Bun: the running
  // card's title and Cancel, as the running build's drawing draws them.
  "product/viewer/standalone/build/bun": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  // A Try again the API refused keeps the card's title and its own label;
  // the refusal above it is a fixture cause read from `api/form-error.ts`.
  "product/viewer/standalone/build/refused": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  // A Cancel the API refused keeps the card's title and Cancel, both written
  // in `build-copy.ts`. The refusal above it is a fixture cause read from
  // `api/form-error.ts`.
  "product/viewer/standalone/build/refused/cancel": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  // Cancel and Try again while their requests run: the card's title, each
  // control's working word and the operation screen readers hear are all
  // written in `build-copy.ts`.
  "product/viewer/standalone/build/cancel-busy": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  "product/viewer/standalone/build/try-again-busy": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  // A body that depends on its reader offers no action, so the title chosen
  // in `build-copy.ts` is all a label can compare; the plan refusal's line
  // for everyone but an owner, and the line of a queued build a reviewer
  // cannot cancel, are held to the product as declared sentences.
  "product/viewer/standalone/build/reader": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  "product/viewer/standalone/build/reader/plan": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  // While the workspace read runs, `build-card.tsx` draws the owner's action
  // as a placeholder and names that read for screen readers.
  "product/viewer/standalone/build/reader/plan-loading": {
    region: "stage",
    files: ["viewer/build-copy.ts", "viewer/build-card.tsx"],
  },
  "product/viewer/standalone/build/reader/queued": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  "product/viewer/standalone/build/reader/running": {
    region: "stage",
    files: ["viewer/build-copy.ts"],
  },
  // A reference with nothing ready shows its view sandbox: the start's steps
  // and each refusal or failure, which the view sandbox's stage draws. Its
  // live screens add nothing to the stage, so the bar is their subject.
  "product/viewer/standalone/live": liveBar,
  "product/viewer/standalone/live/reader": liveBar,
  "product/viewer/standalone/live/commit": liveBar,
  "product/viewer/standalone/live/starting": {
    region: "stage",
    files: ["viewer/view-sandbox-copy.ts"],
  },
  "product/viewer/standalone/live/minutes": {
    region: "stage",
    files: ["viewer/view-sandbox-copy.ts", "viewer/agent/copy.ts"],
  },
  "product/viewer/standalone/live/repository": {
    region: "stage",
    files: ["viewer/view-sandbox-copy.ts"],
  },
  "product/viewer/standalone/live/failed": {
    region: "stage",
    files: ["viewer/view-sandbox-copy.ts"],
  },
  "product/viewer/pull-request/live": liveBar,
  "product/viewer/pull-request/live/starting": {
    region: "stage",
    files: ["viewer/view-sandbox-copy.ts"],
  },
} as const satisfies Record<string, Owner>;
