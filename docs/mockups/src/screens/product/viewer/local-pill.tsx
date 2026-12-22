import { resolveStatusDotColor } from "@firna/ui/status-dot";
import { useSharedUiTheme } from "@firna/ui/theme";
import { statusTones } from "@mokly-cloud/tokens/shared-ui-theme";
import type { StatusTone } from "@mokly-cloud/tokens/shared-ui-theme";
import type { LucideIcon } from "lucide-react-native";

import { localCopy, shownCheckout } from "../../../fixtures/local-mode";
import { icons } from "../icons";
import { LocalGlyph } from "../local-icons";
import { Action } from "../page-parts";

import { Pill, PillChevron, PillGlyph, PillReference } from "./pill";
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

/** What the pill says of each host state. */
const hostWords = {
  local: localCopy.local,
  starting: localCopy.states.starting,
  failed: localCopy.states.stopped,
  stopped: localCopy.states.stopped,
} as const satisfies Record<CheckoutShows, string>;

/**
 * The tone of each host state, in the pill's mark and a Local row's dot: success while the screens
 * are live, danger after the host failed, and neutral while it starts or
 * cannot start.
 */
export const hostTones = {
  local: "success",
  starting: "neutral",
  failed: "danger",
  stopped: "neutral",
} as const satisfies Record<CheckoutShows, StatusTone>;

/**
 * The shape of each host state's mark, apart from the Local mark's laptop: a
 * clock while the host starts, an alert after it failed and a dash while it
 * cannot start. Each state takes its own shape, so the pill never says a
 * state by its colour alone.
 */
const hostGlyphs = {
  starting: icons.pending,
  failed: icons.problem,
  stopped: icons.absent,
} as const satisfies Record<Exclude<CheckoutShows, "local">, LucideIcon>;

/** The size of a state mark, in px, as the pill draws it. */
const markSize = 12;

/** The glyph of one host state's mark, at the mark's size and stroke. */
function MarkGlyph({ shows, color }: { shows: CheckoutShows; color: string }) {
  if (shows === "local")
    return (
      <LocalGlyph name="local" size={markSize} strokeWidth={2} color={color} />
    );
  const Glyph = hostGlyphs[shows];
  return <Glyph size={markSize} strokeWidth={2} color={color} aria-hidden />;
}

/**
 * The mark of the host's state in the colour of its tone's status dot, with
 * the pill's heavier stroke, so it reads at its small size: the laptop of the
 * Local mark while the screens are live. It is decorative, because the pill's
 * name says the state in words.
 */
function CheckoutMark({ shows }: { shows: CheckoutShows }) {
  const theme = useSharedUiTheme();
  const color = resolveStatusDotColor(
    theme.colors,
    statusTones[hostTones[shows]],
  );
  return (
    <span className="fo-checkout-mark" aria-hidden="true">
      <MarkGlyph shows={shows} color={color} />
    </span>
  );
}

/**
 * What the full pill says after the branch: the hairline, the host state's
 * mark with its word, and the chevron.
 */
function CheckoutState({ shows }: { shows: CheckoutShows }) {
  return (
    <span className="fo-top-state">
      <span className="fo-checkout-rule" />
      <CheckoutMark shows={shows} />
      <span className="fo-checkout-word">{hostWords[shows]}</span>
      <PillChevron />
    </span>
  );
}

/** The pill's name and tooltip: the branch and what the pill says of it. */
function checkoutName(branch: string, shows: CheckoutShows): string {
  return branch + ", " + hostWords[shows];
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
            {bar.compact && <CheckoutMark shows={shows} />}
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
