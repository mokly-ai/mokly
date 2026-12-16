import { useSharedUiTheme } from "@firna/ui/theme";
import { stateMarkColor } from "@mokly-cloud/tokens/shared-ui-theme";

import { localCopy, shownCheckout } from "../../../fixtures/local-mode";
import { LocalGlyph } from "../local-icons";
import { Action } from "../page-parts";

import {
  Pill,
  PillChevron,
  PillGlyph,
  PillMarkSlot,
  PillReference,
  PillState,
  pillName,
} from "./pill";
import type { PillMeta } from "./pill";
import { compactLabel } from "./published-bar";
import type { SlotBar } from "./published-bar";

// status: "ahead" (local mode)

/**
 * What the checkout pill says of the checkout's hidden `mokly` host: `local`
 * while its screens are live, `starting` while it starts, `failed` after it
 * failed, and `stopped` while it cannot start, as when the checkout has no
 * Mokly CLI or one whose version the app does not know.
 */
export type CheckoutShows = "local" | "starting" | "failed" | "stopped";

/** The publication state whose mark and words each host state takes. */
const hostMeta = {
  starting: { state: "starting", detail: localCopy.states.starting },
  failed: { state: "failed", detail: localCopy.states.stopped },
  stopped: { state: "none", detail: localCopy.states.stopped },
} as const satisfies Record<Exclude<CheckoutShows, "local">, PillMeta>;

/** The size of a state mark, in px, as the pill draws it. */
const markSize = 12;

/**
 * The Local mark: the laptop in the tone of a ready mark, with the pill's
 * heavier stroke, so it reads at its small size. It is decorative, because
 * the pill's name says Local in words.
 */
function LocalMark() {
  const theme = useSharedUiTheme();
  return (
    <span className="fo-state-mark" aria-hidden="true">
      <LocalGlyph
        name="local"
        size={markSize}
        strokeWidth={2}
        color={stateMarkColor(theme, "success")}
      />
    </span>
  );
}

/**
 * What the full pill says after the branch: the hairline, the Local mark
 * with its word and the chevron while the screens are live, or the host's
 * state in the pill's own form.
 */
function CheckoutState({ shows }: { shows: CheckoutShows }) {
  if (shows !== "local") return <PillState meta={hostMeta[shows]} />;
  return (
    <span className="fo-top-state">
      <span className="fo-canvas-pill-rule" />
      <LocalMark />
      <span className="fo-top-state-detail">{localCopy.local}</span>
      <PillChevron />
    </span>
  );
}

/** The compact pill's mark: the Local mark, or the host state's mark. */
function CompactMark({ shows }: { shows: CheckoutShows }) {
  if (shows !== "local") return <PillMarkSlot state={hostMeta[shows].state} />;
  return (
    <span className="fo-canvas-pill-mark">
      <LocalMark />
    </span>
  );
}

/** The pill's name and tooltip: the branch and what the pill says of it. */
function checkoutName(branch: string, shows: CheckoutShows): string {
  return shows === "local"
    ? branch + ", " + localCopy.local
    : pillName(branch, hostMeta[shows]);
}

/**
 * The checkout pill of one bar composition: the publication pill's frame and
 * parts around the checkout's branch, with no short SHA, because the stage
 * shows the checkout's own files and no publication. The whole pill is one
 * quiet Button that opens the switcher. `to` is that drawing, which a
 * published slot leaves out, as the publication pill does.
 */
export function CheckoutPill({
  bar,
  shows,
  branch = shownCheckout.branch,
  to,
}: {
  bar: SlotBar;
  shows: CheckoutShows;
  branch?: string;
  to?: string;
}) {
  const name = checkoutName(branch, shows);
  return (
    <Pill part={bar.part} title={name}>
      <Action
        instance={bar.compact ? "local-checkout-compact" : "local-checkout"}
        label={name}
        tone="quiet"
        size="sm"
        block
        {...(to === undefined ? {} : { to })}
        content={
          <span className="fo-canvas-pill-content">
            {bar.compact && <CompactMark shows={shows} />}
            <PillGlyph kind="branch" />
            <PillReference
              reference={bar.compact ? compactLabel(branch) : branch}
              kind="branch"
            />
            {bar.compact ? <PillChevron /> : <CheckoutState shows={shows} />}
          </span>
        }
      />
    </Pill>
  );
}
